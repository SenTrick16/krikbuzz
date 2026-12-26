import { useEffect, useRef, useState } from 'react';
import { Bot, Mic, MicOff, Send, X } from 'lucide-react';
import { useSpeechAsk } from '../hooks/useSpeechAsk.js';

const QUICK_QUESTIONS = [
  'Who is the top scorer?',
  'Who has the most wickets?',
  'How many sixes so far?',
  'Who is the current bowler?',
  'What is the last wicket?',
  'What is the weather in Bengaluru?',
];

export function AskDrawerDialog({ open, onClose, onAsk }) {
  const dialogRef = useRef(null);
  const pressedOutsideRef = useRef(false);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const runAsk = async (qText) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setLoading(true);
    setError('');
    try {
      const data = await onAsk(trimmed);
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const speech = useSpeechAsk({
    onTranscript: (spoken) => {
      runAsk(spoken);
    },
  });

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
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

  return (
    <dialog
      ref={dialogRef}
      className="hud-dialog hud-dialog--wide"
      aria-labelledby="ask-dialog-title"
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
        <h1 id="ask-dialog-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Bot size={20} color="#10B981" aria-hidden="true" />
          Ask the Match AI
        </h1>
        <button
          type="button"
          className="btn"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close Ask the Match dialog"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <p className="muted" style={{ marginTop: 0 }}>
        Grounded strictly in live PostgreSQL ball-by-ball stats. Questions outside recorded match data are refused without guessing.
      </p>

      <div className="prompt-chips" style={{ marginBottom: 12 }}>
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="prompt-chip"
            onClick={() => runAsk(q)}
          >
            {q}
          </button>
        ))}
      </div>

      <form
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          runAsk(question);
        }}
      >
        <label htmlFor="ask-match-input" className="visually-hidden">
          Ask a factual question about this match
        </label>
        <input
          id="ask-match-input"
          className="hud-input"
          type="text"
          autoFocus
          placeholder="Ask: top scorer, wickets, sixes, or player stats..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        {speech.supported && (
          <button
            type="button"
            className={`btn ${speech.listening ? 'btn--amber' : ''}`}
            onClick={speech.toggleListening}
            aria-label={speech.listening ? 'Stop voice input' : 'Ask by voice'}
            aria-pressed={speech.listening}
          >
            {speech.listening ? (
              <MicOff size={16} aria-hidden="true" />
            ) : (
              <Mic size={16} aria-hidden="true" />
            )}
          </button>
        )}
        <button type="submit" className="btn btn--emerald" disabled={loading}>
          <Send size={15} aria-hidden="true" />
          <span>{loading ? 'Checking...' : 'Ask'}</span>
        </button>
      </form>

      {speech.speechError && (
        <div className="banner banner--error" style={{ marginTop: 10 }}>
          <span>{speech.speechError}</span>
        </div>
      )}

      {error && (
        <div className="banner banner--error" style={{ marginTop: 10 }} role="alert">
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="ask-answer" aria-live="polite">
          <div className="panel__head" style={{ marginBottom: 4 }}>
            <span className="metric-chip__label">Verified Answer</span>
            <span className="seq-tag mono">{result.source}</span>
          </div>
          <p style={{ margin: 0 }}>{result.answer}</p>
        </div>
      )}
    </dialog>
  );
}
