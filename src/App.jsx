import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import Login from './Login';
import Sidebar from './Sidebar';

// සියලුම පේජ් නිවැරදිව ඉම්පෝර්ට් කර ඇත
import Dashboard from './Dashboard';
import Products from './Products';
import Purchases from './Purchases';
import Stock from './Stock';
import Billing from './Billing';
import BillPay from './BillPay'; 
import Reports from './Reports'; 
import Settings from './Settings';
import AddProduct from './AddProduct';
import Expenses from './Expenses';
import SupplierCredits from './SupplierCredits';
import ChequeManager from './ChequeManager';
import Employees from './Employees';
import Attendance from './Attendance';
import Leaves from './Leaves';
import Customers from './Customers';
import CreditBook from './CreditBook';
import Services from './Services';
import AddService from './AddService';
import BarcodeManager from './BarcodeManager';
import JobCardManager from './JobCardManager'; // අලුතින් හැදූ JobCardManager පේජ් එක

import './App.css';

function AppContent() {
  const { user } = useAuth();

  if (!user) {
    return <Login />;
  }

  return (
    <div className="app-container">
      <Sidebar />
      <div className="main-content">
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/pos" element={<Billing />} />
          <Route path="/products" element={<Products />} />
          <Route path="/purchases" element={<Purchases />} />
          <Route path="/stock" element={<Stock />} />
          <Route path="/bills" element={<Billing />} />
          <Route path="/bill-pay" element={<BillPay />} />
          <Route path="/reports" element={<Reports />} /> 
          <Route path="/settings" element={<Settings />} />
          <Route path="/add-product" element={<AddProduct />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/supplier-credits" element={<SupplierCredits />} />
          <Route path="/cheques" element={<ChequeManager />} />
          <Route path="/employees" element={<Employees />} />
          <Route path="/attendance" element={<Attendance />} />
          <Route path="/leaves" element={<Leaves />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/credit-book" element={<CreditBook />} />
          <Route path="/service" element={<Services />} />
          <Route path="/add-service" element={<AddService />} />
          <Route path="/barcode" element={<BarcodeManager />} />
          <Route
            path="/job-cards"
            element={<JobCardManager productsCollection="products" />}
          />
          
          <Route path="*" element={<Navigate to="/dashboard" />} />
        </Routes>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <AppContent />
      </Router>
    </AuthProvider>
  );
}