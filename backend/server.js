const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const cors = require('cors'); 

const app = express();


app.use(cors({
    origin: 'http://localhost:5173',  // адрес вашего фронтенда
    credentials: true
}));



app.use(express.json());

const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'chat_db',
    password: '1234',
    port: 5432,
});

const SECRET_KEY = 'your_secret_key_change_it';

// РЕГИСТРАЦИЯ
app.post('/api/register', async (req, res) => {
    const { email, password } = req.body;
    
    if (!email || !password) {
        return res.status(400).json({ error: 'Email и пароль обязательны' });
    }
    
    try {
        // Хешируем пароль
        const hashedPassword = await bcrypt.hash(password, 10);
        
        // Сохраняем в БД
        const result = await pool.query(
            'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
            [email, hashedPassword]
        );
        
        const user = result.rows[0];
        
        // Создаем JWT токен
        const token = jwt.sign({ userId: user.id, email: user.email }, SECRET_KEY);
        
        res.json({ token, user: { id: user.id, email: user.email } });
    } catch (err) {
        if (err.code === '23505') { // unique violation
            res.status(400).json({ error: 'Пользователь с таким email уже существует' });
        } else {
            res.status(500).json({ error: 'Ошибка сервера' });
        }
    }
});

// ЛОГИН
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    
    try {
        const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        
        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'Неверный email или пароль' });
        }
        
        const user = result.rows[0];
        const validPassword = await bcrypt.compare(password, user.password_hash);
        
        if (!validPassword) {
            return res.status(401).json({ error: 'Неверный email или пароль' });
        }
        
        const token = jwt.sign({ userId: user.id, email: user.email }, SECRET_KEY);
        res.json({ token, user: { id: user.id, email: user.email } });
    } catch (err) {
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

// Middleware для проверки токена (для защищенных роутов)
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Нет доступа' });
    }
    
    jwt.verify(token, SECRET_KEY, (err, user) => {
        if (err) return res.status(403).json({ error: 'Неверный токен' });
        req.user = user;
        next();
    });
};

// Пример защищенного роута (получить профиль)
app.get('/api/profile', authenticateToken, async (req, res) => {
    res.json({ user: req.user });
});








// ============ ДОБАВИТЬ ПОСЛЕ СУЩЕСТВУЮЩИХ ЭНДПОИНТОВ ============

// 1. ПОЛУЧИТЬ СПИСОК ВСЕХ ПОЛЬЗОВАТЕЛЕЙ (кроме себя)
app.get('/api/users', authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT id, email, created_at FROM users WHERE id != $1 ORDER BY email',
            [req.user.userId]
        );
        
        res.json({ users: result.rows });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка получения списка пользователей' });
    }
});

// 2. ПОЛУЧИТЬ СООБЩЕНИЯ С КОНКРЕТНЫМ ПОЛЬЗОВАТЕЛЕМ
app.get('/api/messages/:userId', authenticateToken, async (req, res) => {
    const otherUserId = parseInt(req.params.userId);
    const currentUserId = req.user.userId;
    
    try {
        const result = await pool.query(
            `SELECT * FROM messages 
             WHERE (sender_id = $1 AND receiver_id = $2) 
                OR (sender_id = $2 AND receiver_id = $1)
             ORDER BY created_at ASC`,
            [currentUserId, otherUserId]
        );
        
        res.json({ messages: result.rows });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка получения сообщений' });
    }
});

// 3. ОТПРАВИТЬ СООБЩЕНИЕ
app.post('/api/messages', authenticateToken, async (req, res) => {
    const { receiver_id, message } = req.body;
    const sender_id = req.user.userId;
    
    if (!receiver_id || !message) {
        return res.status(400).json({ error: 'Получатель и сообщение обязательны' });
    }
    
    if (message.length > 1000) {
        return res.status(400).json({ error: 'Сообщение слишком длинное' });
    }
    
    try {
        // Проверяем, существует ли получатель
        const userCheck = await pool.query('SELECT id FROM users WHERE id = $1', [receiver_id]);
        if (userCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Получатель не найден' });
        }
        
        const result = await pool.query(
            'INSERT INTO messages (sender_id, receiver_id, message) VALUES ($1, $2, $3) RETURNING id, created_at',
            [sender_id, receiver_id, message]
        );
        
        res.json({ 
            success: true, 
            message_id: result.rows[0].id,
            created_at: result.rows[0].created_at
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка отправки сообщения' });
    }
});

// 4. ПОЛУЧИТЬ ПОСЛЕДНИЕ СООБЩЕНИЯ (для отображения в списке чатов)
app.get('/api/chats/preview', authenticateToken, async (req, res) => {
    const currentUserId = req.user.userId;
    
    try {
        const result = await pool.query(
            `SELECT DISTINCT ON (u.id) 
                u.id as user_id, 
                u.email,
                m.message as last_message,
                m.created_at as last_message_time,
                CASE 
                    WHEN m.sender_id = $1 THEN 'sent'
                    ELSE 'received'
                END as message_type
             FROM users u
             LEFT JOIN messages m ON (m.sender_id = u.id AND m.receiver_id = $1) 
                                  OR (m.receiver_id = u.id AND m.sender_id = $1)
             WHERE u.id != $1
             ORDER BY u.id, m.created_at DESC`,
            [currentUserId]
        );
        
        res.json({ chats: result.rows });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка получения чатов' });
    }
});

// 5. ОТМЕТИТЬ СООБЩЕНИЯ КАК ПРОЧИТАННЫЕ (опционально)
app.put('/api/messages/read/:userId', authenticateToken, async (req, res) => {
    const senderId = parseInt(req.params.userId);
    const currentUserId = req.user.userId;
    
    try {
        await pool.query(
            `UPDATE messages 
             SET is_read = true 
             WHERE sender_id = $1 AND receiver_id = $2 AND is_read = false`,
            [senderId, currentUserId]
        );
        
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка обновления статуса' });
    }
});














app.listen(5000, () => console.log('Server running on port 5000'));