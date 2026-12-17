import { FormEvent, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LoaderCircle, Radio } from 'lucide-react';
import { api, loginSchema, token as currentToken } from './api';
import { StillLoading } from './AsyncState';

declare const __HAS_LOGIN_BACKGROUND__: boolean;

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const { token } = await api('/auth/login', loginSchema, { email, password });
      sessionStorage.setItem('token', token);
      if (!currentToken()) throw new Error('The server returned an invalid or expired session.');
      const from = location.state?.from;
      const target = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && !from.includes('\\') ? from : '/';
      navigate(target, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally { setBusy(false); }
  }

  return <div className="login-page" style={__HAS_LOGIN_BACKGROUND__ ? {
    backgroundImage: "linear-gradient(#142b2bc7, #142b2bc7), url('/login-bg.jpg')",
    backgroundSize: 'cover', backgroundPosition: 'center',
  } : undefined}>
    <div className="login-welcome"><h1>Welcome to the<br />Crowd Management System</h1></div>
    <div className="login-card">
      <div className="login-brand"><Radio size={29} aria-hidden="true" /> kloudspot</div>
      <form className="login" onSubmit={submit} aria-busy={busy}>
        <div className="login-field"><label htmlFor="login-id">Email or login ID</label>
          <input id="login-id" type="text" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div className="login-field"><label htmlFor="password">Password</label><span className="password-input">
          <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
          <button type="button" className="icon-button" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>{show ? <EyeOff size={19} /> : <Eye size={19} />}</button>
        </span></div>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button className="primary login-submit" disabled={busy}>{busy && <LoaderCircle className="spinner" size={18} aria-hidden="true" />}{busy ? 'Logging in…' : 'Log In *'}</button>
        <StillLoading active={busy} />
      </form>
      <div className="sr-only" role="status">{busy ? 'Signing in…' : ''}</div>
    </div>
  </div>;
}
