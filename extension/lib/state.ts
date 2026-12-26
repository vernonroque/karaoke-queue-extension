/** What this Mac remembers. The party and its queue live in Supabase. */
export const partyIdItem = storage.defineItem<string | null>('local:partyId', { fallback: null });

/**
 * The only tab the extension may change. Kept in session storage, which Chrome
 * clears on restart, because tab IDs don't survive one.
 */
export const stageTabItem = storage.defineItem<number | null>('session:stageTab', { fallback: null });

export type Message =
  | { type: 'start'; tabId: number }
  | { type: 'skip' }
  | { type: 'replay' }
  | { type: 'end-party' }
  /** Sent by the waiting page when a song arrives. */
  | { type: 'song-ready' }
  | { type: 'song-ended'; videoId: string };

export type Reply = { ok: true } | { ok: false; error: string };

export async function send(message: Message): Promise<Reply> {
  return browser.runtime.sendMessage(message);
}
