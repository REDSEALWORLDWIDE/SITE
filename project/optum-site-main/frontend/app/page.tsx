'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { logIn, useMe } from './api';

const AuthCard: React.FC = () => {
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const { me } = useMe();
  const router = useRouter();

  useEffect(() => {
    if (me) router.replace('/home');
  }, [me, router]);

  const submit = async (signUp: boolean): Promise<void> => {
    if (busy) return;
    if (!username.trim() || !password) {
      setMessage('Enter a username and a password.');
      return;
    }
    setBusy(true);
    setMessage('');
    const { ok, data } = await logIn(username, password, signUp);
    setBusy(false);
    if (!ok) setMessage((data as any).error ?? 'Something went wrong.');
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <img src="/Logo.svg" alt="Logo" className="auth-logo" />

        <form onSubmit={(e) => { e.preventDefault(); submit(false); }}>
          <div className="auth-input-group">
            <label htmlFor="username" className="auth-label">
              Username
            </label>
            <input
              id="username"
              name="username"
              type="text"
              className="auth-input"
              placeholder="diddy"
              autoComplete="username"
              maxLength={20}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>

          <div className="auth-input-group">
            <label htmlFor="password" className="auth-label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="auth-input"
              placeholder="••••••••"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {message && <p className="auth-hint" role="alert">{message}</p>}

          <div className="auth-button-row">
            <button
              type="button"
              className="auth-btn auth-btn-signup"
              onClick={() => submit(true)}
              disabled={busy}
            >
              Sign up
            </button>
            <button type="submit" className="auth-btn auth-btn-login" disabled={busy}>
              Log in
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AuthCard;
