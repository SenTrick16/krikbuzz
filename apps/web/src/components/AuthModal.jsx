import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export function AuthModal({ open, onClose, onLogin, onSignup }) {
  const dialogRef = useRef(null);
  const pressedOutsideRef = useRef(false);
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setError('');
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const isOutside = (e, dlg) => {
    const r = dlg.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  const handleClose = () => {
    const dlg = dialogRef.current;
    if (dlg) dlg.returnValue = '';
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (mode === 'login') {
        await onLogin({ email, password });
      } else {
        await onSignup({ name, email, password });
      }
      dialogRef.current?.close();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="hud-dialog"
      aria-labelledby="auth-dialog-title"
      closedby="any"
      onClose={handleClose}
      onPointerDown={(e) => {
        if (!('closedBy' in HTMLDialogElement.prototype) && dialogRef.current) {
          pressedOutsideRef.current = isOutside(e, dialogRef.current);
        }
      }}
      onPointerUp={(e) => {
        if (
          !('closedBy' in HTMLDialogElement.prototype) &&
          dialogRef.current &&
          pressedOutsideRef.current &&
          isOutside(e, dialogRef.current)
        ) {
          dialogRef.current.close();
        }
      }}
    >
      <div className="dialog-head">
        <h1 id="auth-dialog-title">
          {mode === 'login' ? 'Sign In to Krikbuzz HUD' : 'Create Fan Account'}
        </h1>
        <button
          type="button"
          className="btn"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close sign in dialog"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="hud-tabs" role="tablist" aria-label="Account mode" style={{ marginBottom: 14 }}>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className="hud-tab"
          onClick={() => {
            setMode('login');
            setError('');
          }}
        >
          Sign In
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signup'}
          className="hud-tab"
          onClick={() => {
            setMode('signup');
            setError('');
          }}
        >
          Sign Up (Fan)
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        {mode === 'signup' && (
          <div className="field-group">
            <label htmlFor="auth-name" className="field-label">
              Display Name
            </label>
            <input
              id="auth-name"
              className="hud-input"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        )}

        <div className="field-group">
          <label htmlFor="auth-email" className="field-label">
            Email Address
          </label>
          <input
            id="auth-email"
            className="hud-input"
            type="email"
            autoComplete="email"
            autoFocus
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="auth-password" className="field-label">
            Password
          </label>
          <input
            id="auth-password"
            className="hud-input"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            minLength={6}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && (
          <div className="banner banner--error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <button type="submit" className="btn btn--emerald" disabled={submitting}>
          {submitting
            ? 'Authenticating...'
            : mode === 'login'
              ? 'Sign In'
              : 'Create Fan Account'}
        </button>

        {mode === 'login' && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setEmail('admin@krikbuzz.live');
              setPassword('AdminPassword123!');
            }}
          >
            Fill Demo Admin Credentials
          </button>
        )}
      </form>
    </dialog>
  );
}
