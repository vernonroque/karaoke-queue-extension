import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { useParty, useStage } from '../../lib/hooks';
import { JoinCode } from '../../lib/JoinCode';
import { send } from '../../lib/state';
import './style.css';

/** Fills the stage between songs, and starts the next one as soon as it's added. */
function Waiting() {
  const { partyId } = useStage();
  const { party } = useParty(partyId);
  const songReady = !!party?.active && (!!party.current || party.queue.length > 0);

  useEffect(() => {
    if (!songReady) return;
    const start = () => void send({ type: 'song-ready' }).catch(() => {});
    start();
    // This page is replaced once the song starts, so the retry only matters on a bad connection.
    const retry = setInterval(start, 3000);
    return () => clearInterval(retry);
  }, [songReady]);

  if (!partyId || (party !== undefined && !party?.active)) {
    return (
      <main>
        <h1>That's a wrap!</h1>
        <p>This party has ended.</p>
      </main>
    );
  }
  return (
    <main>
      <h1>Who's next?</h1>
      <p>Scan to add a song from your phone.</p>
      {party && <JoinCode code={party.code} />}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Waiting />);
