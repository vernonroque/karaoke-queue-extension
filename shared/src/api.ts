import type { SupabaseClient } from '@supabase/supabase-js';
import { toParty, type Party, type PartyRow, type SearchResult } from './queue';

/** Live updates normally arrive at once; this catches any missed while a phone slept. */
const REFRESH_MS = 20_000;

export type PartyApi = ReturnType<typeof createPartyApi>;

/** Every call either succeeds or throws an Error whose message can be shown to people. */
export function createPartyApi(client: SupabaseClient) {
  let signingIn: Promise<string> | null = null;

  /** Signs in anonymously when needed, and returns the user ID. */
  function signIn(): Promise<string> {
    signingIn ??= (async () => {
      const { data } = await client.auth.getSession();
      if (data.session) return data.session.user.id;
      const { data: created, error } = await client.auth.signInAnonymously();
      if (error || !created.user) throw friendly(error);
      return created.user.id;
    })().finally(() => (signingIn = null));
    return signingIn;
  }

  async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    await signIn();
    const { data, error } = await client.rpc(name, args);
    if (error) throw error.code === 'P0001' ? new Error(error.message) : friendly(error);
    return data as T;
  }

  async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
    await signIn();
    const { data, error } = await client.functions.invoke(name, { body });
    if (error) throw friendly(error);
    if (data.error) throw new Error(data.error);
    return data as T;
  }

  /** Null when the party is gone or this user isn't part of it. */
  async function getParty(partyId: string): Promise<Party | null> {
    await signIn();
    const { data, error } = await client
      .from('parties')
      .select('id, code, host_id, ended_at, expires_at, fair_turns, queue_entries(id, singer, video_id, title, added_by, position, round, status)')
      .eq('id', partyId)
      .neq('queue_entries.status', 'done')
      .maybeSingle();
    if (error) throw friendly(error);
    return data && toParty(data as PartyRow);
  }

  /** Calls back with the party now and after every change. Returns a stop function. */
  function watchParty(
    partyId: string,
    onParty: (party: Party | null) => void,
    onConnected: (connected: boolean) => void = () => {},
  ): () => void {
    let stopped = false;
    let latest = 0;

    async function refresh() {
      const request = ++latest;
      try {
        const party = await getParty(partyId);
        // A slow reply must not overwrite a newer one.
        if (stopped || request !== latest) return;
        onConnected(true);
        onParty(party);
      } catch {
        if (!stopped && request === latest) onConnected(false);
      }
    }

    const channel = client.channel(`party:${partyId}:${Math.random()}`).on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'parties', filter: `id=eq.${partyId}` },
      refresh,
    );
    void refresh();
    void signIn()
      .then(() => {
        if (!stopped) channel.subscribe((status) => status === 'SUBSCRIBED' && void refresh());
      })
      .catch(() => {});
    const timer = setInterval(refresh, REFRESH_MS);
    globalThis.addEventListener?.('online', refresh);

    return () => {
      stopped = true;
      clearInterval(timer);
      globalThis.removeEventListener?.('online', refresh);
      void client.removeChannel(channel);
    };
  }

  return {
    signIn,
    getParty,
    watchParty,
    createParty: () => rpc<string>('create_party'),
    joinParty: (code: string, name: string) =>
      rpc<string>('join_party', { p_code: code, p_name: name }),
    removeEntry: (entryId: string) => rpc<void>('remove_entry', { p_entry_id: entryId }),
    /** Host only. Moves a waiting song one place; does nothing at either end of the queue. */
    moveEntry: (entryId: string, up: boolean) =>
      rpc<void>('move_entry', { p_entry_id: entryId, p_up: up }),
    /** Pass the entry believed to be on stage, or null. Safe to repeat. */
    advance: (partyId: string, finished: string | null) =>
      rpc<void>('advance_party', { p_party_id: partyId, p_finished: finished }),
    setFairTurns: (partyId: string, on: boolean) =>
      rpc<void>('set_fair_turns', { p_party_id: partyId, p_on: on }),
    endParty: (partyId: string) => rpc<void>('end_party', { p_party_id: partyId }),
    addSong: (song: { partyId: string; link: string; title?: string; singer?: string }) =>
      invoke<{ entryId: string }>('add-song', song),
    search: async (partyId: string, query: string) =>
      (await invoke<{ results: SearchResult[] }>('search-songs', { partyId, query })).results,
  };
}

function friendly(cause: unknown): Error {
  console.error(cause);
  return new Error("Couldn't reach the party. Check the internet and try again.", { cause });
}
