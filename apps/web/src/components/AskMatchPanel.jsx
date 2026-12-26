import { useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useSpeechAsk } from '../hooks/useSpeechAsk.js';

const QUICK_PROMPTS = [
  'Who is the top scorer?',
  'Who has the most wickets?',
  'How many sixes so far?',
  'Who is bowling now?',
  'What is the weather?',
];

export function AskMatchPanel({ onAsk, inputRef }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');

  const submitQuestion = async (qText) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setLoading(true);
    setError('');
    try {
      const res = await onAsk(trimmed);
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          question: trimmed,
          answer: res.answer,
          source: res.source,
        },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const speech = useSpeechAsk({
    onTranscript: (spoken) => {
      submitQuestion(spoken);
    },
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
        Answers strictly from recorded ball-by-ball stats. Questions outside match data are refused.
      </p>

      <div className="prompt-row">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            className="prompt-link"
            onClick={() => submitQuestion(q)}
          >
            {q}
          </button>
        ))}
      </div>

      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(question);
        }}
      >
        <label htmlFor="ask-match-input" className="visually-hidden">
          Ask a factual question about the match
        </label>
        <input
          ref={inputRef}
          id="ask-match-input"
          className="field"
          type="text"
          placeholder="Ask: top scorer, sixes, bowler..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        {speech.supported && (
          <button
            type="button"
            className={`btn ${speech.listening ? 'btn--active' : ''}`}
            onClick={speech.toggleListening}
            aria-label={speech.listening ? 'Stop voice input' : 'Ask by voice'}
            aria-pressed={speech.listening}
          >
            {speech.listening ? (
              <MicOff size={15} aria-hidden="true" />
            ) : (
              <Mic size={15} aria-hidden="true" />
            )}
          </button>
        )}
        <button type="submit" className="btn btn--turf" disabled={loading}>
          {loading ? '...' : 'Ask'}
        </button>
      </form>

      {(error || speech.speechError) && (
        <div className="notice notice--error" style={{ marginTop: 0 }} role="alert">
          <span>{error || speech.speechError}</span>
        </div>
      )}

      <ul className="stream-box" aria-live="polite">
        {history.length === 0 ? (
          <li className="muted">Ask any stat question above or tap a quick prompt.</li>
        ) : (
          history.map((item) => (
            <li key={item.id} className="stream-msg">
              <div className="stream-msg__meta">
                <strong>Q: {item.question}</strong>
                <span className="mono">{item.source}</span>
              </div>
              <span>{item.answer}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
