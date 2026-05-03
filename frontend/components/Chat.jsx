import { useState, useEffect, useRef } from 'react';
import { useTheme } from './ThemeContext';
import '../styles/Chat.css';



function Chat({ user, onLogout }) {
    const { theme } = useTheme();
    const [users, setUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [messages, setMessages] = useState([]);
    const [inputMessage, setInputMessage] = useState('');
    const [loading, setLoading] = useState(false);
    const messagesEndRef = useRef(null);

    const token = localStorage.getItem('token');

    // Получение списка пользователей
    useEffect(() => {
        fetchUsers();
        const interval = setInterval(fetchUsers, 10000);
        return () => clearInterval(interval);
    }, []);

    // Получение сообщений при выборе пользователя
    useEffect(() => {
        if (selectedUser) {
            fetchMessages();
            const interval = setInterval(fetchMessages, 3000);
            return () => clearInterval(interval);
        }
    }, [selectedUser]);

    // Скролл к новым сообщениям
    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const fetchUsers = async () => {
        try {
            const response = await fetch('http://localhost:5000/api/users', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            const data = await response.json();
            if (response.ok) {
                setUsers(data.users);
            }
        } catch (error) {
            console.error('Ошибка загрузки пользователей:', error);
        }
    };

    const fetchMessages = async () => {
        if (!selectedUser) return;
        
        try {
            const response = await fetch(`http://localhost:5000/api/messages/${selectedUser.id}`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            const data = await response.json();
            if (response.ok) {
                setMessages(data.messages);
            }
        } catch (error) {
            console.error('Ошибка загрузки сообщений:', error);
        }
    };

    const sendMessage = async (e) => {
        e.preventDefault();
        if (!inputMessage.trim() || !selectedUser) return;

        setLoading(true);
        try {
            const response = await fetch('http://localhost:5000/api/messages', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    receiver_id: selectedUser.id,
                    message: inputMessage
                })
            });

            if (response.ok) {
                setInputMessage('');
                fetchMessages(); // Обновляем сообщения
            } else {
                const error = await response.json();
                console.error('Ошибка:', error.error);
            }
        } catch (error) {
            console.error('Ошибка отправки:', error);
        } finally {
            setLoading(false);
        }
    };

    const formatTime = (timestamp) => {
        if (!timestamp) return '';
        const date = new Date(timestamp);
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    return (
        <div className={`chat-container ${theme}`}>
            {/* Боковая панель с пользователями */}
            <div className="users-sidebar">
                <div className="sidebar-header">
                    <div className="user-info">
                        <div className="user-avatar">
                            {user.email[0].toUpperCase()}
                        </div>
                        <div className="user-details">
                            <span className="user-name">{user.email}</span>
                            <span className="user-status online">Онлайн</span>
                        </div>
                    </div>
                    <button onClick={onLogout} className="logout-btn">
                        Выйти
                    </button>
                </div>

                <div className="users-list">
                    <h3>Контакты ({users.length})</h3>
                    {users.length === 0 ? (
                        <div className="no-users">
                            <p>Нет других пользователей</p>
                            <small>Зарегистрируйте еще одного пользователя для чата</small>
                        </div>
                    ) : (
                        users.map(u => (
                            <div
                                key={u.id}
                                className={`user-item ${selectedUser?.id === u.id ? 'active' : ''}`}
                                onClick={() => setSelectedUser(u)}
                            >
                                <div className="user-avatar small">
                                    {u.email[0].toUpperCase()}
                                </div>
                                <div className="user-info">
                                    <span className="user-name">{u.email}</span>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Область чата */}
            <div className="chat-area">
                {!selectedUser ? (
                    <div className="no-chat-selected">
                        <div className="no-chat-icon">💬</div>
                        <h3>Выберите чат для начала общения</h3>
                        <p>Нажмите на пользователя слева</p>
                    </div>
                ) : (
                    <>
                        <div className="chat-header">
                            <div className="user-avatar small">
                                {selectedUser.email[0].toUpperCase()}
                            </div>
                            <div className="chat-user-info">
                                <span className="user-name">{selectedUser.email}</span>
                            </div>
                        </div>

                        <div className="messages-area">
                            {messages.length === 0 ? (
                                <div className="no-messages">
                                    <p>Нет сообщений</p>
                                    <small>Напишите первое сообщение!</small>
                                </div>
                            ) : (
                                messages.map((msg, index) => (
                                    <div
                                        key={index}
                                        className={`message ${msg.sender_id === user.id ? 'sent' : 'received'}`}
                                    >
                                        <div className="message-bubble">
                                            <p className="message-text">{msg.message}</p>
                                            <span className="message-time">
                                                {formatTime(msg.created_at)}
                                            </span>
                                        </div>
                                    </div>
                                ))
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        <form className="message-input-form" onSubmit={sendMessage}>
                            <input
                                type="text"
                                value={inputMessage}
                                onChange={(e) => setInputMessage(e.target.value)}
                                placeholder="Введите сообщение..."
                                className="message-input"
                                disabled={loading}
                            />
                            <button 
                                type="submit" 
                                className="send-button"
                                disabled={loading || !inputMessage.trim()}
                            >
                                {loading ? '...' : '📤'}
                            </button>
                        </form>
                    </>
                )}
            </div>
        </div>
    );
}

export default Chat;