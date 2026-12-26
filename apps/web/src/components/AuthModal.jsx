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
      className="modal"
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
      <div className="modal__head">
        <h1 id="auth-dialog-title">
          {mode === 'login' ? 'Sign in' : 'Create fan account'}
        </h1>
        <button
          type="button"
          className="btn"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close sign in dialog"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      <div
        className="tabbar"
        role="tablist"
        aria-label="Account mode"
        style={{ marginBottom: 14 }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className="tab"
          onClick={() => {
            setMode('login');
            setError('');
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signup'}
          className="tab"
          onClick={() => {
            setMode('signup');
            setError('');
          }}
        >
          Sign up
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        {mode === 'signup' && (
          <div>
            <label htmlFor="auth-name" className="field-label">
              Name
            </label>
            <input
              id="auth-name"
              className="field"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        )}

        <div>
          <label htmlFor="auth-email" className="field-label">
            Email
          </label>
          <input
            id="auth-email"
            className="field"
            type="email"
            autoComplete="email"
            autoFocus
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="field-label">
            Password
          </label>
          <input
            id="auth-password"
            className="field"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            minLength={6}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && (
          <div className="notice notice--error" style={{ marginTop: 0 }} role="alert">
            <span>{error}</span>
          </div>
        )}

        <button type="submit" className="btn btn--turf" disabled={submitting}>
          {submitting
            ? 'Please wait...'
            : mode === 'login'
              ? 'Sign in'
              : 'Create fan account'}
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
            Fill admin test login
          </button>
        )}
      </form>
    </dialog>
  );
}
