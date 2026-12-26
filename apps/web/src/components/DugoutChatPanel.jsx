import { useState } from 'react';

export function DugoutChatPanel({ user, messages, onSendChat, onOpenAuth }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setError('');
    try {
      await onSendChat(trimmed);
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
        Live stadium chat · 5 messages per 10 seconds · AI moderated.
      </p>

      <ul className="stream-box" aria-live="polite">
        {messages.length === 0 ? (
          <li className="muted">No messages yet. Start the discussion.</li>
        ) : (
          messages.map((msg) => (
            <li key={msg.id} className="stream-msg">
              <div className="stream-msg__meta">
                <strong>{msg.userName}</strong>
                <span className="mono">
                  {new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
              <span>{msg.text}</span>
            </li>
          ))
        )}
      </ul>

      {error && (
        <div className="notice notice--error" style={{ marginTop: 0 }} role="alert">
          <span>{error}</span>
        </div>
      )}

      <form className="inline-form" onSubmit={handleSubmit}>
        <label htmlFor="dugout-chat-input" className="visually-hidden">
          Send a chat message
        </label>
        <input
          id="dugout-chat-input"
          className="field"
          type="text"
          maxLength={300}
          placeholder={user ? 'Say something about the match...' : 'Sign in to chat...'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!user || sending}
        />
        <button type="submit" className="btn btn--turf" disabled={sending}>
          {user ? 'Send' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
