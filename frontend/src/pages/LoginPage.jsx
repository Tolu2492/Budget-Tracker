import React, {useState} from 'react';
import {useAuth} from '../state/Auth.jsx';
import {useNavigate} from 'react-router-dom';

// Return the icon used for each login-page feature.
function FeatureIcon({type}) {
  if (type === 'chart') {
    return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 19V9"/><path d="M10 19V5"/><path d="M16 19v-7"/><path d="M22 19V3"/></svg>;
  }

  if (type === 'shield') {
    return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>;
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/></svg>;
}

// Display the sign in and account registration page.
export default function LoginPage() {
  const {login, register} = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  // Submit either the login or registration form.
  async function submit(e) {
    e.preventDefault();
    setErr(null);
    setBusy(true);

    try {
      // Sign in when the page is in login mode.
      if (mode === 'login') {
        await login(email, password);
      }
      else {
        // Create a new account when the page is in registration mode.
        await register(email, password);
      }

      // Redirect successful users to the dashboard.
      nav('/dashboard');
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  const isLogin = mode === 'login';

  // Set the default text used by the login form.
  let title = 'Welcome back';
  let subtitle = 'Sign in to view your financial overview.';
  let submitText = 'Sign in';
  let switchText = 'Create account';

  // Replace the form text when creating a new account.
  if (!isLogin) {
    title = 'Create your account';
    subtitle = 'Start organizing your monthly spending in one place.';
    submitText = 'Create account';
    switchText = 'Sign in';
  }

  // Show a waiting message while authentication is in progress.
  if (busy) {
    submitText = 'Please wait…';
  }

  let passwordAutoComplete = 'new-password';
  let switchPrompt = 'Already have an account?';

  // Use login specific autocomplete and switch text when signing in.
  if (isLogin) {
    passwordAutoComplete = 'current-password';
    switchPrompt = 'New to Ledgerly?';
  }

  let errorContent = null;
  if (err) {
    errorContent = <div className="alert error">{err}</div>;
  }

  // Render the authentication page.
  return (
    <div className="login-layout">
      <section className="login-showcase">
        <div className="login-showcase-inner">
          <div className="login-brand">
            <div className="brand-mark light" aria-hidden="true">
              <span className="brand-bar brand-bar-one" />
              <span className="brand-bar brand-bar-two" />
              <span className="brand-bar brand-bar-three" />
            </div>

            <span>Ledgerly</span>
          </div>

          <div className="showcase-copy">
            <span className="eyebrow light">PERSONAL FINANCE, SIMPLIFIED</span>
            <h1>Know where your money goes.</h1>
            <p>Track spending, set monthly budgets, and review financial trends from a single clean dashboard.</p>
          </div>

          <div className="showcase-preview">
            <div className="preview-topline">
              <span>Monthly overview</span>
              <span className="preview-chip">On track</span>
            </div>

            <div className="preview-amount">$2,847.60</div>
            <div className="preview-caption">of $4,200 monthly budget</div>

            <div className="preview-bars" aria-hidden="true">
              <span style={{height: '38%'}} />
              <span style={{height: '55%'}} />
              <span style={{height: '46%'}} />
              <span style={{height: '68%'}} />
              <span style={{height: '58%'}} />
              <span style={{height: '80%'}} />
              <span style={{height: '64%'}} />
            </div>
          </div>

          <div className="showcase-features">
            <div className="showcase-feature">
              <FeatureIcon type="chart" />
              <span>Spending insights</span>
            </div>

            <div className="showcase-feature">
              <FeatureIcon type="shield" />
              <span>Secure bank connection flow</span>
            </div>

            <div className="showcase-feature">
              <FeatureIcon type="filter" />
              <span>Category budgeting</span>
            </div>
          </div>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-card-header">
            <span className="eyebrow">SECURE WORKSPACE</span>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>

          <form onSubmit={submit} className="auth-form">
            <label className="field-label">
              Email address

              <input
                className="form-input"
                value={email}
                onChange={function (e) {
                  setEmail(e.target.value);
                }}
                placeholder="you@example.com"
                type="email"
                autoComplete="email"
              />
            </label>

            <label className="field-label">
              Password

              <input
                className="form-input"
                value={password}
                onChange={function (e) {
                  setPassword(e.target.value);
                }}
                placeholder="Minimum 8 characters"
                type="password"
                autoComplete={passwordAutoComplete}
              />
            </label>

            {errorContent}

            <button className="button primary full" disabled={busy}>
              {submitText}
            </button>
          </form>

          <div className="auth-switch">
            <span>{switchPrompt}</span>

            <button
              type="button"
              className="text-button"
              onClick={function () {
                // Switch between login and registration modes.
                if (isLogin) {
                  setMode('register');
                }
                else {
                  setMode('login');
                }
                setErr(null);
              }}
            >
              {switchText}
            </button>
          </div>

          <div className="security-note">
            <FeatureIcon type="shield" />
            <span>Secure sign-in and protected bank connections help keep your financial activity private.</span>
          </div>
        </div>
      </section>
    </div>
  );
}