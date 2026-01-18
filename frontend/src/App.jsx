
import React from 'react';
import {Routes, Route, Navigate, Link} from 'react-router-dom';
import {AuthProvider, useAuth} from './state/Auth.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import BudgetsPage from './pages/BudgetsPage.jsx';
import TransactionsPage from './pages/TransactionsPage.jsx';

//app shell with header and nav
function Shell({children}) {
  const {user, logout} = useAuth();
  return (
    <div className="container">
      <div className="header">
        <div>
          <div style={{fontSize:18, fontWeight:700}}>Budget Tracker</div>
        </div>
        <div className="nav">
          {user && (
            <>
              <span className="pill">{user.email}</span>
              <Link className="pill" to="/dashboard">Dashboard</Link>
              <Link className="pill" to="/budgets">Budgets</Link>
              <Link className="pill" to="/transactions">Transactions</Link>
              <button className="primary" onClick={logout}>Logout</button>
            </>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
//route wrapper to req auth
function RequireAuth({children}) {
  const {user, loading} = useAuth();
  if (loading) return <div className="card">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}
//main app component with routes
export default function App() {
  return (
    <AuthProvider>
      <Shell>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<RequireAuth><Navigate to="/dashboard" replace /></RequireAuth>} />
          <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
          <Route path="/budgets" element={<RequireAuth><BudgetsPage /></RequireAuth>} />
          <Route path="/transactions" element={<RequireAuth><TransactionsPage /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
    </AuthProvider>
  );
}
