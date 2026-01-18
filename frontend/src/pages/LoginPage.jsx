
import React, {useState} from 'react';
import {useAuth} from '../state/Auth.jsx';
import {useNavigate} from 'react-router-dom';

//Login and Registration page
export default function LoginPage() {
  const {login, register} = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  //handle form submit
  async function submit(e){
    e.preventDefault();
    setErr(null);
    setBusy(true);
    //call login or register API
    try{
      if(mode==='login') await login(email, password);
      else await register(email, password);
      nav('/dashboard');
    }
    catch(e) {
      setErr(e.message);
    }
    finally {
      setBusy(false);
    }
  }
  //determine text based on mode
  let titleText = '';
  let switchButtonText = '';
  let submitButtonText = '';
  //set texts based on mode
  if (mode === 'login') {
    titleText = 'Login';
    switchButtonText = 'Register';
    submitButtonText = 'Login';
  } 
  else {
    titleText = 'Register';
    switchButtonText = 'Login';
    submitButtonText = 'Register';
  }
  //display error if any
  let errorEl = null;
  if (err) {
    errorEl = (
      <div className="card" style={{borderColor: '#5c2c33', background: '#2a1416'}}>
        {err}
      </div>
    );
  }
  let submitLabel = submitButtonText;
  if (busy) {
    submitLabel = 'Working...';
  }

  return (
    <div style={{minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
      <div className="card" style={{maxWidth: 520, width: '100%'}}>
        <div style={{display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between'}}>
          <div>
            <div style={{fontSize: 18, fontWeight: 700}}>{titleText}</div>
            <small className="muted">
              Uses secure httpOnly cookie sessions + CSRF token
            </small>
          </div>

          <button
            className="primary"
            onClick={() => {
              if (mode === 'login') {
                setMode('register');
              } 
              else {
                setMode('login');
              }
            }}
          >
            {switchButtonText}
          </button>
        </div>

        <form onSubmit={submit} style={{marginTop: 14, display: 'grid', gap: 10}}>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
          />

          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 8)"
            type="password"
          />
          {errorEl}
          <button className="primary" disabled={busy}>
            {submitLabel}
          </button>
        </form>
      </div>
    </div>
  );
}
