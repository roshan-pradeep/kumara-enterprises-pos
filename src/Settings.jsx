import React, { useState } from 'react';
import { db } from './firebase';
import { collection, addDoc } from 'firebase/firestore';
import { useAuth } from './AuthContext';

export default function Settings() {
  const { toggleTheme, isDarkMode } = useAuth();
  const [newUserId, setNewUserId] = useState('');
  const [newUserPass, setNewUserPass] = useState('');

  // ඩේටාබේස් එකට නව User කෙනෙක් එකතු කිරීමේ פונקציה එක
  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!newUserId.trim() || !newUserPass.trim()) {
      alert("කරුණාකර User ID එක සහ Password එක ඇතුළත් කරන්න!");
      return;
    }

    try {
      await addDoc(collection(db, "users"), {
        id: newUserId.trim(),
        password: newUserPass.trim(),
        role: 'user'
      });
      alert("නව User කෙනෙක් සාර්ථකව Save විය!");
      setNewUserId('');
      setNewUserPass('');
    } catch (error) {
      console.error("Error saving user:", error);
      alert("User කෙනෙක් Save කිරීමේදී දෝෂයක් ඇති විය.");
    }
  };

  return (
    // Theme එකට අනුව background සහ text color එක ස්වයංක්‍රීයව වෙනස් වීමට style එකක් එකතු කර ඇත
    <div className="settings-page" style={{ background: isDarkMode ? '#1e1e1e' : '#f4f4f4', color: isDarkMode ? '#fff' : '#000', minHeight: '100vh', padding: '20px' }}>
      <h1>Settings</h1>
      
      {/* Theme Setting Section */}
      <div className="settings-section" style={{ background: isDarkMode ? '#2c2c2c' : '#fff', padding: '20px', borderRadius: '8px', marginBottom: '20px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
        <h3>Theme Mode</h3>
        <p>বর্তমান තීම් එක: <strong>{isDarkMode ? 'Dark Mode' : 'Light Mode'}</strong></p>
        <button 
          type="button" 
          onClick={toggleTheme}
          style={{ padding: '10px 15px', background: isDarkMode ? '#ffb300' : '#333', color: isDarkMode ? '#000' : '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
        >
          Switch to {isDarkMode ? 'Light Mode' : 'Dark Mode'}
        </button>
      </div>

      {/* Add New User Setting Section */}
      <div className="settings-section" style={{ background: isDarkMode ? '#2c2c2c' : '#fff', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
        <h3>Add Cashier / User</h3>
        <form onSubmit={handleSaveUser}>
          <div style={{ marginBottom: '10px' }}>
            <input 
              type="text" 
              placeholder="User ID..." 
              value={newUserId} 
              onChange={(e) => setNewUserId(e.target.value)} 
              style={{ width: '100%', padding: '10px', background: isDarkMode ? '#333' : '#fff', color: isDarkMode ? '#fff' : '#000', border: '1px solid #ccc', borderRadius: '4px', boxSizing: 'border-box' }}
            />
          </div>
          <div style={{ marginBottom: '10px' }}>
            <input 
              type="password" 
              placeholder="Password..." 
              value={newUserPass} 
              onChange={(e) => setNewUserPass(e.target.value)} 
              style={{ width: '100%', padding: '10px', background: isDarkMode ? '#333' : '#fff', color: isDarkMode ? '#fff' : '#000', border: '1px solid #ccc', borderRadius: '4px', boxSizing: 'border-box' }}
            />
          </div>
          <button 
            type="submit"
            style={{ padding: '10px 20px', background: '#e53935', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
          >
            Save User
          </button>
        </form>
      </div>
    </div>
  );
}