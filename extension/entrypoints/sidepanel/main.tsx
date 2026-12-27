import { useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { getApi } from '../../lib/api';
import { useParty, useStage } from '../../lib/hooks';
import { JoinCode } from '../../lib/JoinCode';
import { send, type Message } from '../../lib/state';
import './style.css';

function App() {
  const stage = useStage();
  const { party, connected } = useParty(stage.partyId);
  const [singer, setSinger] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  /** Runs one action at a time and shows its error, if any. */
  async function run(action: () => Promise<unknown>) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const tell = (message: Message) =>
    run(async () => {
      const reply = await send(message);
      if (!reply.ok) throw new Error(reply.error);
    });

  async function start() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) return setError('Open a tab to use as the stage first.');
    await tell({ type: 'start', tabId: tab.id });
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (!party) return;
    void run(async () => {
      await getApi().addSong({ partyId: party.id, link, singer });
      setSinger('');
      setLink('');
    });
  }

  if (!stage.partyId || (party !== undefined && !party?.active)) {
    return (
      <main>
        <h1>Karaoke Queue</h1>
        <p>Open YouTube, then start a party. You'll get a QR code your guests can scan to add songs.</p>
        <button className="primary" disabled={busy} onClick={start}>Start in this tab</button>
        {error && <p className="error" role="alert">{error}</p>}
      </main>
    );
  }

  return (
    <main>
      <h1>Karaoke Queue</h1>
      {!connected && <p className="error" role="status">Reconnecting…</p>}

      {party?.current ? (
        <section className="now">
          <strong>{party.current.singer}</strong>
          <span className="title">{party.current.title}</span>
        </section>
      ) : (
        <p>{party ? 'Waiting for the next song.' : 'Loading…'}</p>
      )}

      <div className="row">
        {stage.tabId !== null ? (
          <>
            <button className="primary" disabled={busy} onClick={() => tell({ type: 'skip' })}>Next singer</button>
            {party?.current && (
              <button disabled={busy} onClick={() => tell({ type: 'replay' })}>Restart song</button>
            )}
          </>
        ) : (
          <button className="primary" disabled={busy} onClick={start}>Resume in this tab</button>
        )}
        <button disabled={busy} onClick={() => tell({ type: 'end-party' })}>End party</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {party && <JoinCode code={party.code} />}

      <h2>Up next</h2>
      {party && (
        <label className="check">
          <input
            type="checkbox"
            checked={party.fairTurns}
            disabled={busy}
            onChange={(e) => {
              const on = e.target.checked;
              void run(() => getApi().setFairTurns(party.id, on));
            }}
          />
          Take turns: one song each per round
        </label>
      )}
      {party?.queue.length === 0 && <p className="title">No songs in the queue.</p>}
      <ol>
        {party?.queue.map((entry, index) => (
          <li key={entry.id}>
            <span>
              {entry.singer}
              <br />
              <span className="title">{entry.title}</span>
            </span>
            <span className="actions">
              {/* Never truly disabled, so repeated clicks count and keyboard focus stays put. Moving past an end does nothing. */}
              <button
                aria-disabled={index === 0}
                aria-label={`Move ${entry.singer}'s song up`}
                onClick={() => run(() => getApi().moveEntry(entry.id, true))}
              >
                ↑
              </button>
              <button
                aria-disabled={index === party.queue.length - 1}
                aria-label={`Move ${entry.singer}'s song down`}
                onClick={() => run(() => getApi().moveEntry(entry.id, false))}
              >
                ↓
              </button>
              <button
                disabled={busy}
                aria-label={`Remove ${entry.singer}'s song`}
                onClick={() => run(() => getApi().removeEntry(entry.id))}
              >
                Remove
              </button>
            </span>
          </li>
        ))}
      </ol>

      <h2>Add a song for someone</h2>
      <form onSubmit={add}>
        <label>
          Singer
          <input value={singer} onChange={(e) => setSinger(e.target.value)} maxLength={40} required />
        </label>
        <label>
          YouTube link
          <input value={link} onChange={(e) => setLink(e.target.value)} required />
        </label>
        <button className="primary" disabled={busy || !party}>Add to queue</button>
      </form>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
