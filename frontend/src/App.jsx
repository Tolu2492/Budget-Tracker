import React from 'react';
import {Routes, Route, Navigate, NavLink} from 'react-router-dom';
import {AuthProvider, useAuth} from './state/Auth.jsx';
import {ActivityMonthProvider} from './state/ActivityMonth.jsx';
import SidebarBankConnection from './components/SidebarBankConnection.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import BudgetsPage from './pages/BudgetsPage.jsx';
import TransactionsPage from './pages/TransactionsPage.jsx';
import CategoriesPage from './pages/CategoriesPage.jsx';

// Return an SVG icon based on the requested icon name.
function Icon({name, size = 20}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  };

  if (name === 'dashboard') {
    return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>;
  }

  if (name === 'budget') {
    return <svg {...common}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M4 7h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4"/><circle cx="15.5" cy="12" r="1"/></svg>;
  }

  if (name === 'transactions') {
    return <svg {...common}><path d="M7 7h11l-3-3"/><path d="m18 7-3 3"/><path d="M17 17H6l3 3"/><path d="m6 17 3-3"/></svg>;
  }

  if (name === 'categories') {
    return <svg {...common}><path d="M4 7h10"/><path d="M4 12h16"/><path d="M4 17h8"/><circle cx="18" cy="7" r="2"/><circle cx="15" cy="17" r="2"/></svg>;
  }

  if (name === 'logout') {
    return <svg {...common}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>;
  }

  if (name === 'shield') {
    return <svg {...common}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>;
  }

  if (name === 'chevron') {
    return <svg {...common}><path d="m9 18 6-6-6-6"/></svg>;
  }

  return null;
}

// Display brand mark and application name.
function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark" aria-hidden="true">
        <span className="brand-bar brand-bar-one" />
        <span className="brand-bar brand-bar-two" />
        <span className="brand-bar brand-bar-three" />
      </div>

      <div>
        <div className="brand-name">Ledgerly</div>
        <div className="brand-subtitle">Budget Tracker</div>
      </div>
    </div>
  );
}

// Wrap authenticated pages in the desktop and mobile application layout.
function Shell({children}) {
  const {user, logout} = useAuth();

  // Display authentication pages without the main application shell.
  if (!user) {
    return <div className="auth-app">{children}</div>;
  }
  const navItems = [
    {to: '/dashboard', label: 'Overview', icon: 'dashboard'},
    {to: '/budgets', label: 'Budgets', icon: 'budget'},
    {to: '/transactions', label: 'Transactions', icon: 'transactions'},
    {to: '/categories', label: 'Categories', icon: 'categories'},
  ];

  // Render the authenticated application layout.
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <Brand />

          <nav className="sidebar-nav" aria-label="Primary navigation">
            <div className="nav-section-label">Workspace</div>

            {navItems.map(function (item) {
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={function ({isActive}) {
                    let className = 'nav-item';
                    if (isActive) {
                      className += ' active';
                    }
                    return className;
                  }}
                >
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                  <span className="nav-chevron">
                    <Icon name="chevron" size={15} />
                  </span>
                </NavLink>
              );
            })}
          </nav>
        </div>
        <div className="sidebar-footer">
          <SidebarBankConnection icon={<Icon name="shield" size={18} />} />
          <div className="user-panel">
            <div className="user-avatar">
              {user.email.slice(0, 1).toUpperCase()}
            </div>
            <div className="user-meta">
              <div className="user-email">{user.email}</div>
              <div className="user-role">Personal workspace</div>
            </div>
            <button
              className="icon-button"
              onClick={logout}
              title="Log out"
              aria-label="Log out"
            >
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <div className="mobile-brand-row">
          <Brand />
          <button
            className="icon-button"
            onClick={logout}
            title="Log out"
            aria-label="Log out"
          >
            <Icon name="logout" size={18} />
          </button>
        </div>

        <div className="mobile-nav">
          {navItems.map(function (item) {
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={function ({isActive}) {
                  // Apply the active style to the current mobile route.
                  let className = 'mobile-nav-item';
                  if (isActive) {
                    className += ' active';
                  }
                  return className;
                }}
              >
                <Icon name={item.icon} size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
        <div className="page-container">
          {children}
        </div>
      </main>
    </div>
  );
}

// Prevent protected routes from loading without an authenticated user.
function RequireAuth({children}) {
  const {user, loading} = useAuth();
  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-mark" />
        <div>Loading your workspace…</div>
      </div>
    );
  }
  // Redirect unauthenticated users to the login page.
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

// Configure the application providers, layout, and routes.
export default function App() {
  return (
    <AuthProvider>
      <ActivityMonthProvider>
        <Shell>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <RequireAuth>
                  <Navigate to="/dashboard" replace />
                </RequireAuth>
              }
            />
            <Route
              path="/dashboard"
              element={
                <RequireAuth>
                  <DashboardPage />
                </RequireAuth>
              }
            />
            <Route
              path="/budgets"
              element={
                <RequireAuth>
                  <BudgetsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/transactions"
              element={
                <RequireAuth>
                  <TransactionsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/categories"
              element={
                <RequireAuth>
                  <CategoriesPage />
                </RequireAuth>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Shell>
      </ActivityMonthProvider>
    </AuthProvider>
  );
}