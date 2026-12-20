import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import './Sidebar.css';

export default function Sidebar() {
  const { user, logout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Global keyboard shortcuts (Ctrl + Function keys / Ctrl+J) for sidebar navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'F1') {
          e.preventDefault();
          navigate('/dashboard');
        } 
        else if (e.key === 'F2') {
          e.preventDefault();
          navigate('/bills'); // POS system route eka
        } 
        else if (e.key === 'F3') {
          e.preventDefault();
          navigate('/products');
        } 
        else if (e.key === 'F6') {
          e.preventDefault();
          navigate('/purchases');
        } 
        else if (e.key === 'F7') {
          e.preventDefault();
          navigate('/stock');
        } 
        else if (e.key === 'F9') {
          e.preventDefault();
          navigate('/bill-pay');
        }
        else if (e.key === 'F10') {
          e.preventDefault();
          navigate('/customers'); // 🌟 Customers / Loyalty Page route eka [Ctrl+F10]
        }
        else if (e.key.toLowerCase() === 'j') {
          e.preventDefault();
          navigate('/job-cards'); // 🔧 Job Card Manager route eka [Ctrl+J]
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    // Component eka unmount weddi event listener eka ain karai
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [navigate]);

  // ෆෝන් එකේදී මෙනු ලින්ක් එකක් ක්ලික් කළ ගමන් මෙනුව වැසීමට
  const handleLinkClick = () => {
    if (window.innerWidth <= 768) {
      setIsOpen(false);
    }
  };

  const isBarcodeActive = location.pathname === '/barcode';
  const isJobCardActive = location.pathname === '/job-cards';

  return (
    <>
      {/* ෆෝන් එකේ පමණක් පෙන්වන උඩින් ඇති 'MENU' බටන් එක */}
      <button className="mobile-menu-btn" onClick={() => setIsOpen(!isOpen)}>
        ☰ MENU
      </button>

      {/* සයිඩ්බාර් මෙනුව (isOpen ස්ටේට් එක මත පදනම්ව ෆෝන් එකේ මාරු වේ) */}
      <div className={`sidebar ${isOpen ? 'open' : ''}`}>
        <h2 className="sidebar-title">POS MENU</h2>
        
        {/* ප්‍රධාන මෙනු ලින්ක්ස් ටික (Shortcuts label ekka) */}
        <ul className="sidebar-nav">
          {/* ඩෑෂ්බෝඩ් එක [Ctrl+F1] */}
          <li><Link to="/dashboard" className="nav-link btn-dashboard" onClick={handleLinkClick}>DASHBOARD <span style={{ float: 'right', fontSize: '11px', opacity: 0.7 }}>[Ctrl+F1]</span></Link></li>
          
          {/* POS System එක [Ctrl+F2] */}
          <li><Link to="/bills" className="nav-link btn-pos" onClick={handleLinkClick}>POS SYSTEM <span style={{ float: 'right', fontSize: '11px', opacity: 0.7 }}>[Ctrl+F2]</span></Link></li>
          
          {/* නිෂ්පාදන කළමනාකරණය [Ctrl+F3] */}
          <li><Link to="/products" className="nav-link btn-products" onClick={handleLinkClick}>PRODUCTS <span style={{ float: 'right', fontSize: '11px', opacity: 0.7 }}>[Ctrl+F3]</span></Link></li>
          
          {/* භාණ්ඩ මිලදී ගැනීම් [Ctrl+F6] */}
          <li><Link to="/purchases" className="nav-link btn-purchases" onClick={handleLinkClick}>PURCHASES <span style={{ float: 'right', fontSize: '11px', opacity: 0.7 }}>[Ctrl+F6]</span></Link></li>
          
          {/* තොග (Stock) කළමනාකරණය [Ctrl+F7] */}
          <li><Link to="/stock" className="nav-link btn-stock" onClick={handleLinkClick}>STOCK <span style={{ float: 'right', fontSize: '11px', opacity: 0.7 }}>[Ctrl+F7]</span></Link></li>

          {/* Service කළමනාකරණය */}
          <li>
            <Link
              to="/service"
              className="nav-link btn-service"
              onClick={handleLinkClick}
              style={{
                backgroundColor: '#1e16d8',
                color: '#ffffff',
                fontWeight: 'bold',
                textAlign: 'center',
              }}
            >
              SERVICE
            </Link>
          </li>

          {/* Job Card Manager [Ctrl+J] */}
          <li>
            <Link
              to="/job-cards"
              className="nav-link btn-jobcard"
              onClick={handleLinkClick}
              style={{
                backgroundColor: isJobCardActive ? '#0d9488' : '#0f766e',
                color: '#ffffff',
                fontWeight: 'bold',
                textAlign: 'center',
              }}
            >
              JOB CARD <span style={{ float: 'right', fontSize: '11px', opacity: 0.85 }}>[Ctrl+J]</span>
            </Link>
          </li>

          {/* Barcode Generator / Manager */}
          <li>
            <Link
              to="/barcode"
              className="nav-link btn-barcode"
              onClick={handleLinkClick}
              style={{
                backgroundColor: isBarcodeActive ? '#b91c1c' : '#991b1b',
                color: '#ffffff',
                fontWeight: 'bold',
                textAlign: 'center',
              }}
            >
              BARCODE
            </Link>
          </li>
          
          {/* බිල්පත් ගෙවීම් [Ctrl+F9] */}
          {/*<li><Link to="/bill-pay" className="nav-link btn-billpay" onClick={handleLinkClick}>Bill Pay <span style={{ float: 'right', fontSize: '11px', opacity: 0.7 }}>[Ctrl+F9]</span></Link></li>*/}

          {/* 🌟 කස්ටමර්ස් සහ ලෝයල්ටි කළමනාකරණය [Ctrl+F10] */}
          <li><Link to="/customers" className="nav-link btn-customers" onClick={handleLinkClick}>CUSTOMERS <span style={{ float: 'right', fontSize: '11px', opacity: 0.7 }}>[Ctrl+F10]</span></Link></li>
          
          {/* Credit Book කළමනාකරණය */}
           <li><Link to="/credit-book" className="nav-link btn-credits" onClick={handleLinkClick}>CREDIT BOOK</Link></li>

          {/* වියදම් කළමනාකරණය */}
          <li><Link to="/expenses" className="nav-link btn-expenses" onClick={handleLinkClick}>EXPENSES (වියදම්)</Link></li>
           
          {/* සපයන්නන්ගේ ණය කළමනාකරණය */}
          <li><Link to="/supplier-credits" className="nav-link btn-credits" onClick={handleLinkClick}>SUPPLIER CREDITS</Link></li>

          {/* චෙක්පත් කළමනාකරණය */}
          <li><Link to="/cheques" className="nav-link btn-cheques" onClick={handleLinkClick}>CHEQUES (චෙක්පත්)</Link></li>

          {/* HR: සේවක තොරතුරු කළමනාකරණය */}
          <li><Link to="/employees" className="nav-link btn-employees-page" onClick={handleLinkClick}>EMPLOYEES (සේවක)</Link></li>

          {/* HR: පැමිණීම සටහන් කිරීම */}
          <li><Link to="/attendance" className="nav-link btn-attendance" onClick={handleLinkClick}>ATTENDANCE (පැමිණීම)</Link></li>

          {/* HR: නිවාඩු කළමනාකරණය */}
          <li><Link to="/leaves" className="nav-link btn-leaves" onClick={handleLinkClick}>LEAVES (නිවාඩු)</Link></li>
          

          {/* පරිශීලකයා (User) 'admin' ලෙස ලොග් වී ඇත්නම් පමණක් Settings ලින්ක් එක පෙන්වයි */}
          {user?.role === 'admin' && (
            <li><Link to="/settings" className="nav-link btn-settings" onClick={handleLinkClick}>⚙️ SETTINGS</Link></li>
          )}
        </ul>

        {/* පහළින් Logout බොත්තම සහ දැනට ලොග් වී සිටින Cashier ගේ නම පෙන්වීම */}
        <div>
          <button onClick={logout} className="sidebar-logout-btn">
            LOGOUT
          </button>
          <div className="cashier-info">
            Cashier: <span>{user?.id}</span>
          </div>
        </div>
      </div>
    </>
  );
}