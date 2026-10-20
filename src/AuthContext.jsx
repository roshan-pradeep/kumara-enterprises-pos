import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('pos_user');
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const [isDarkMode, setIsDarkMode] = useState(true);

  useEffect(() => {
    if (user) {
      localStorage.setItem('pos_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('pos_user');
    }
  }, [user]);

  const login = (userData) => {
    setUser(userData);
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('pos_user');
  };

  const toggleTheme = () => {
    setIsDarkMode(!isDarkMode);
  };

  // මෙහිදී ලොග් වූ කෙනාගේ නම (ID එක හෝ Name එක) ස්වයංක්‍රීයව ලබා ගැනීමට cashier variable එක සාදා ඇත.
  // user object එකේ නම ගබඩා වන යතුර (key) 'id', 'name' හෝ 'username' විය හැක. අවශ්‍ය පරිදි එය වෙනස් කරගත හැක.
  const cashier = user ? (user.id || user.name || user.username || "Guest") : "Guest";

  return (
    <AuthContext.Provider value={{ user, login, logout, isDarkMode, toggleTheme, cashier }}>
      <div className={isDarkMode ? 'dark-theme' : 'light-theme'}>
        {children}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}