import { useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';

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
    <section className="panel" aria-labelledby="chat-heading">
      <div className="panel__head">
        <h2 id="chat-heading" className="panel__title">
          <MessageSquare size={17} color="#38BDF8" aria-hidden="true" />
          Dugout Fan Chat
        </h2>
        <span className="panel__sub">AI moderated • 5 msgs / 10s</span>
      </div>

      <ul className="chat-list" aria-live="polite">
        {messages.length === 0 ? (
          <li className="muted">No fan chatter yet — start the stadium roar!</li>
        ) : (
          messages.map((msg) => (
            <li key={msg.id} className="chat-item">
              <div className="chat-item__head">
                <span className="chat-item__author">{msg.userName}</span>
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
        <div className="banner banner--error" role="alert">
          <span>{error}</span>
        </div>
      )}

      <form className="chat-form" onSubmit={handleSubmit}>
        <label htmlFor="dugout-chat-input" className="visually-hidden">
          Send a fan chat message
        </label>
        <input
          id="dugout-chat-input"
          className="hud-input"
          type="text"
          maxLength={300}
          placeholder={
            user
              ? 'Cheer on the chase (respectful banter only)...'
              : 'Sign in to join Dugout Chat...'
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!user || sending}
        />
        <button
          type="submit"
          className="btn btn--emerald"
          disabled={sending}
          aria-label={user ? 'Send chat message' : 'Sign in to chat'}
        >
          <Send size={16} aria-hidden="true" />
          <span>{user ? 'Send' : 'Sign In'}</span>
        </button>
      </form>
    </section>
  );
}
