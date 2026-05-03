import { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import AuthForm from '../components/AuthForm';
import { ThemeProvider } from '../components/ThemeContext';
import Chat from '../components/Chat';

function App() {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    
    useEffect(() => {
        // Проверяем, есть ли токен при загрузке
        const token = localStorage.getItem('token');
        const savedUser = localStorage.getItem('user');
        
        if (token && savedUser) {
            setUser(JSON.parse(savedUser));
        }
        setLoading(false);
    }, []);
    
    const handleLogin = (userData) => {
        setUser(userData);
    };
    
    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
    };
    
    const ProtectedRoute = ({ children }) => {
        return user ? children : <Navigate to="/login" />;
    };
    
    if (loading) return <div>Загрузка...</div>;
    
    return (
        <ThemeProvider>
            <Router>
                <Routes>
                    <Route path="/login" element={
                        !user ? <AuthForm onLogin={handleLogin} /> : <Navigate to="/chat" />
                    } />
                    
                    <Route path="/chat" element={
                        <ProtectedRoute>
                            <Chat user={user} onLogout={handleLogout} />
                        </ProtectedRoute>
                    } />
                    <Route path="/" element={<Navigate to={user ? "/chat" : "/login"} />} />
                </Routes>
            </Router>
        </ThemeProvider>
    );
}

export default App;