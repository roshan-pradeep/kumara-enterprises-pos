import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './App.css';

// React ඇප් එකේ මුල් (Root) HTML මූලද්‍රව්‍යයට අපේ ප්‍රධාන App කම්පොනන්ට් එක සම්බන්ධ කිරීම
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* මෙහි කිසිදු Router එකක් නොමැති අතර, App කම්පොනන්ට් එක පමණක් ඍජුව ධාවනය වේ */}
    <App />
  </React.StrictMode>
);

// 🌟 Offline support සඳහා Service Worker register කිරීම
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        console.log('Service Worker registered:', reg.scope);
      })
      .catch((err) => {
        console.error('Service Worker registration failed:', err);
      });
  });
}