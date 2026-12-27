import { createClient } from '@supabase/supabase-js';
import { createPartyApi, type Party, type SearchResult } from '@karaoke/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const api = createPartyApi(createClient(__SUPABASE_URL__, __SUPABASE_PUBLISHABLE_KEY__));

const linkCode = (new URLSearchParams(location.search).get('party') ?? '').toUpperCase();
const SAVED = 'karaoke-party';

interface Joined {
  partyId: string;
  code: string;
  userId: string;
}

/** Remembers the guest across refreshes, unless they scanned a different party's code. */
function savedParty(): Joined | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as Joined | null;
    return saved && (!linkCode || saved.code === linkCode) ? saved : null;
  } catch {
    return null;
  }
}

/** Tracks one action's progress and error message. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function App() {
  const [joined, setJoined] = useState(savedParty);
  const [notice, setNotice] = useState('');

  function leave(message: string) {
    localStorage.removeItem(SAVED);
    setNotice(message);
    setJoined(null);
  }

  if (joined) return <Room joined={joined} onGone={() => leave('That party has ended.')} />;
  return (
    <Join
      notice={notice}
      onJoined={(next) => {
        localStorage.setItem(SAVED, JSON.stringify(next));
        setJoined(next);
      }}
    />
  );
}

function Join({ notice, onJoined }: { notice: string; onJoined: (joined: Joined) => void }) {
  const [code, setCode] = useState(linkCode);
  const [name, setName] = useState('');
  const { busy, error, run } = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const userId = await api.signIn();
      const partyId = await api.joinParty(code, name);
      onJoined({ partyId, code: code.trim().toUpperCase(), userId });
    });
  }

  return (
    <main>
      <h1>Join the karaoke queue</h1>
      {notice && <p role="status">{notice}</p>}
      <form onSubmit={submit}>
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="given-name" required />
        </label>
        <label>
          Room code
          <input className="code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} autoCapitalize="characters" autoComplete="off" required />
        </label>
        <button className="primary" disabled={busy}>{busy ? 'Joining…' : 'Join'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="muted">Your name and songs are deleted within about a day.</p>
    </main>
  );
}

function Room({ joined, onGone }: { joined: Joined; onGone: () => void }) {
  const [party, setParty] = useState<Party>();
  const [connected, setConnected] = useState(true);
  const { busy, error, run } = useAction();

  useEffect(
    () =>
      api.watchParty(
        joined.partyId,
        (next) => (next?.active ? setParty(next) : onGone()),
        setConnected,
      ),
    [joined.partyId],
  );

  return (
    <main>
      {!connected && <p className="error" role="status">Reconnecting…</p>}
      <section className="now">
        <span className="muted">Singing now</span>
        <strong>{party?.current?.singer ?? (party ? 'Nobody yet' : 'Loading…')}</strong>
        {party?.current && <span>{party.current.title}</span>}
      </section>

      <AddSong partyId={joined.partyId} />

      <h2>Up next</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {party?.queue.length === 0 && <p className="muted">The queue is empty. Add the first song!</p>}
      {party?.fairTurns && party.queue.length > 0 && (
        <p className="muted">Everyone gets a turn before anyone sings again.</p>
      )}
      <ol className="list">
        {party?.queue.map((entry, index) => (
          <li key={entry.id}>
            <span className="number">{index + 1}</span>
            <span className="grow">
              <strong>{entry.addedBy === joined.userId ? `${entry.singer} (you)` : entry.singer}</strong>
              <span className="muted">{entry.title}</span>
            </span>
            {entry.addedBy === joined.userId && (
              <button disabled={busy} onClick={() => run(() => api.removeEntry(entry.id))}>Remove</button>
            )}
          </li>
        ))}
      </ol>
    </main>
  );
}

function AddSong({ partyId }: { partyId: string }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [link, setLink] = useState('');
  const [pasting, setPasting] = useState(false);
  const [added, setAdded] = useState('');
  const { busy, error, run } = useAction();

  function search(event: FormEvent) {
    event.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur(); // Hides the phone's keyboard.
    setAdded('');
    void run(async () => {
      setResults(null);
      try {
        setResults(await api.search(partyId, query));
      } catch (e) {
        setPasting(true);
        throw e;
      }
    });
  }

  function add(song: { link: string; title?: string }) {
    setAdded('');
    void run(async () => {
      await api.addSong({ partyId, ...song });
      setAdded(song.title ? `Added: ${song.title}` : 'Your song was added.');
      setResults(null);
      setQuery('');
      setLink('');
    });
  }

  return (
    <section>
      <h2>Add a song</h2>
      <form className="inline" role="search" onSubmit={search}>
        <input type="search" aria-label="Song or artist" placeholder="Song or artist" value={query} onChange={(e) => setQuery(e.target.value)} enterKeyHint="search" required />
        <button className="primary" disabled={busy}>Search</button>
      </form>
      <div role="status">
        {busy && <p className="muted">One moment…</p>}
        {added && <p className="success">{added}</p>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {results && (
        <>
          <p className="muted">
            {results.length ? 'Results from YouTube. Tap one to add it.' : 'No videos found. Try different words.'}
          </p>
          <ul className="list results">
            {results.map((song) => (
              <li key={song.videoId}>
                <button
                  disabled={busy}
                  onClick={() => add({ link: `https://www.youtube.com/watch?v=${song.videoId}`, title: song.title })}
                >
                  {song.thumbnail && <img src={song.thumbnail} alt="" width={120} height={68} loading="lazy" />}
                  <span className="grow">
                    <strong>{song.title}</strong>
                    <span className="muted">{song.channel}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <details open={pasting} onToggle={(e) => setPasting(e.currentTarget.open)}>
        <summary>Paste a YouTube link instead</summary>
        <form className="inline" onSubmit={(e) => { e.preventDefault(); add({ link }); }}>
          <input aria-label="YouTube link" placeholder="https://youtu.be/…" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} required />
          <button disabled={busy}>Add</button>
        </form>
      </details>
    </section>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
