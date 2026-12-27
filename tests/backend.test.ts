// Runs against the local Supabase: npm run test:backend
import { execFileSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPartyApi } from '../shared/src/api';
import type { Party } from '../shared/src/queue';

const status = JSON.parse(
  execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }),
);
const url: string = status.API_URL;
const anonKey: string = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
const admin = createClient(url, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

function person() {
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  return { client, ...createPartyApi(client) };
}
const zoo = 'https://youtu.be/jNQXAC9IVRw?si=abc';

async function party() {
  const host = person();
  const id = await host.createParty();
  const { code } = (await host.getParty(id))!;
  const guest = async (name: string) => {
    const p = person();
    await p.joinParty(code.toLowerCase(), name);
    return p;
  };
  return { host, id, code, guest };
}

describe('queue', () => {
  it('two guests add at once, each song appears once, and songs play in order', async () => {
    const { host, id, guest } = await party();
    const [ana, ben] = await Promise.all([guest('Ana'), guest('Ben')]);
    await Promise.all([
      ana.addSong({ partyId: id, link: zoo }),
      ben.addSong({ partyId: id, link: zoo }),
    ]);
    const before = (await host.getParty(id))!;
    expect(before.queue.map((e) => e.singer).sort()).toEqual(['Ana', 'Ben']);
    expect(before.queue[0]!.title).toBe('Me at the zoo');

    await host.advance(id, null);
    const first = (await ana.getParty(id))!;
    expect(first.current?.id).toBe(before.queue[0]!.id);

    // The same "song ended" signal twice moves on only once.
    await Promise.all([host.advance(id, first.current!.id), host.advance(id, first.current!.id)]);
    const second = (await ben.getParty(id))!;
    expect(second.current?.id).toBe(before.queue[1]!.id);
    await host.advance(id, second.current!.id);
    expect(await host.getParty(id)).toMatchObject({ current: null, queue: [], active: true });
  });

  it('takes turns, and plays songs in the order shown', async () => {
    const { host, id, guest } = await party();
    const [ana, ben, caro] = await Promise.all([guest('Ana'), guest('Ben'), guest('Caro')]);
    for (const p of [ana, ana, ana, ben, caro]) await p.addSong({ partyId: id, link: zoo });
    const shown = (await ben.getParty(id))!.queue;
    expect(shown.map((e) => e.singer)).toEqual(['Ana', 'Ben', 'Caro', 'Ana', 'Ana']);

    const played: string[] = [];
    let current: string | null = null;
    for (let i = 0; i < 5; i++) {
      await host.advance(id, current);
      current = (await host.getParty(id))!.current!.id;
      played.push(current);
    }
    expect(played).toEqual(shown.map((e) => e.id));
  });

  it('lets a latecomer join the current round without catching up', async () => {
    const { host, id, guest } = await party();
    const [ana, ben] = await Promise.all([guest('Ana'), guest('Ben')]);
    for (let i = 0; i < 3; i++) await ana.addSong({ partyId: id, link: zoo });
    await host.advance(id, null);
    await host.advance(id, (await host.getParty(id))!.current!.id); // Ana's second song: round 2.
    await ben.addSong({ partyId: id, link: zoo });
    await ben.addSong({ partyId: id, link: zoo });
    expect((await host.getParty(id))!.queue.map((e) => e.singer)).toEqual(['Ben', 'Ana', 'Ben']);
  });

  it('counts songs the host adds by singer name', async () => {
    const { host, id } = await party();
    for (const singer of ['Dave', 'dave ', 'Eve']) await host.addSong({ partyId: id, link: zoo, singer });
    expect((await host.getParty(id))!.queue.map((e) => e.singer)).toEqual(['Dave', 'Eve', 'dave']);
  });

  it("moves only that singer's later songs up when one is removed", async () => {
    const { host, id, guest } = await party();
    const [ana, ben] = await Promise.all([guest('Ana'), guest('Ben')]);
    const { entryId } = await ana.addSong({ partyId: id, link: zoo });
    await ana.addSong({ partyId: id, link: zoo });
    for (let i = 0; i < 2; i++) await ben.addSong({ partyId: id, link: zoo });
    await ana.removeEntry(entryId);
    expect((await host.getParty(id))!.queue.map((e) => e.singer)).toEqual(['Ana', 'Ben', 'Ben']);

    const dave = await host.addSong({ partyId: id, link: zoo, singer: 'Dave' });
    for (const singer of ['Dave', 'Eve', 'Eve']) await host.addSong({ partyId: id, link: zoo, singer });
    await host.removeEntry(dave.entryId);
    expect((await host.getParty(id))!.queue.map((e) => e.singer)).toEqual(['Ana', 'Ben', 'Dave', 'Eve', 'Ben', 'Eve']);
  });

  it('lets only the host switch fair turns off', async () => {
    const { host, id, guest } = await party();
    const [ana, ben] = await Promise.all([guest('Ana'), guest('Ben')]);
    for (const p of [ana, ana, ben]) await p.addSong({ partyId: id, link: zoo });
    await expect(ana.setFairTurns(id, false)).rejects.toThrow('Only the host');
    await host.setFairTurns(id, false);
    const off = (await ben.getParty(id))!;
    expect(off.fairTurns).toBe(false);
    expect(off.queue.map((e) => e.singer)).toEqual(['Ana', 'Ana', 'Ben']);
    await host.advance(id, null);
    await host.advance(id, (await host.getParty(id))!.current!.id);
    expect((await host.getParty(id))!.current!.singer).toBe('Ana');
  });

  it('lets the host move songs, and plays them in the new order', async () => {
    for (const fair of [true, false]) {
      const { host, id } = await party();
      await host.setFairTurns(id, fair);
      const ids: string[] = [];
      for (const singer of ['A', 'B', 'C', 'D']) {
        ids.push((await host.addSong({ partyId: id, link: zoo, singer })).entryId);
      }
      const order = async () => (await host.getParty(id))!.queue.map((e) => e.singer).join('');
      await host.moveEntry(ids[2]!, true);
      expect(await order()).toBe('ACBD');
      await host.moveEntry(ids[0]!, false);
      expect(await order()).toBe('CABD');
      // Already at the ends.
      await host.moveEntry(ids[2]!, true);
      await host.moveEntry(ids[3]!, false);
      expect(await order()).toBe('CABD');
      // Two quick clicks both count.
      await Promise.all([host.moveEntry(ids[3]!, true), host.moveEntry(ids[3]!, true)]);
      expect(await order()).toBe('CDAB');

      let played = '';
      let current: string | null = null;
      for (let i = 0; i < 4; i++) {
        await host.advance(id, current);
        const stage = (await host.getParty(id))!.current!;
        current = stage.id;
        played += stage.singer;
      }
      expect(played).toBe('CDAB');
    }
  });

  it('keeps a move into another round, while new songs still take turns', async () => {
    const { host, id, guest } = await party();
    const [ana, ben, caro, dan] = await Promise.all(['Ana', 'Ben', 'Caro', 'Dan'].map(guest));
    await ana!.addSong({ partyId: id, link: zoo });
    const second = await ana!.addSong({ partyId: id, link: zoo }); // Added before Ben's, but a round later.
    for (const p of [ben!, caro!]) await p.addSong({ partyId: id, link: zoo });
    await ben!.addSong({ partyId: id, link: zoo });
    const order = async () => (await host.getParty(id))!.queue.map((e) => e.singer);
    expect(await order()).toEqual(['Ana', 'Ben', 'Caro', 'Ana', 'Ben']);
    await host.moveEntry(second.entryId, true);
    expect(await order()).toEqual(['Ana', 'Ben', 'Ana', 'Caro', 'Ben']);
    await dan!.addSong({ partyId: id, link: zoo });
    expect(await order()).toEqual(['Ana', 'Ben', 'Ana', 'Caro', 'Dan', 'Ben']);
    for (let i = 0; i < 3; i++) await host.moveEntry(second.entryId, false);
    expect(await order()).toEqual(['Ana', 'Ben', 'Caro', 'Dan', 'Ben', 'Ana']);
  });

  it('sends one live update per move', async () => {
    const { host, id } = await party();
    let last = '';
    for (const singer of ['A', 'B', 'C']) last = (await host.addSong({ partyId: id, link: zoo, singer })).entryId;
    const version = async () => (await admin.from('parties').select('version').eq('id', id).single()).data!.version;
    const before = await version();
    await host.moveEntry(last, true);
    expect(await version()).toBe(before + 1);
  });

  it('pushes changes to a watching guest', async () => {
    const { host, id, guest } = await party();
    const ana = await guest('Ana');
    const seen: (Party | null)[] = [];
    const stop = ana.watchParty(id, (p) => seen.push(p));
    await vi.waitFor(() => expect(ana.client.getChannels()[0]?.state).toBe('joined'), 8000);
    await new Promise((r) => setTimeout(r, 1500));
    await host.addSong({ partyId: id, link: zoo, singer: 'Caro' });
    // Well inside the 20-second fallback refresh, so this proves live updates work.
    await vi.waitFor(() => expect(seen.at(-1)?.queue[0]?.singer).toBe('Caro'), 5000);
    stop();
  });

  it('gives clear messages for bad input', async () => {
    const { host, id, code, guest } = await party();
    const ana = await guest('Ana');
    await expect(person().joinParty('ZZZZZZ', 'X')).rejects.toThrow('not found');
    await expect(person().joinParty(code, '  ')).rejects.toThrow('enter your name');
    await expect(ana.addSong({ partyId: id, link: 'https://vimeo.com/1' })).rejects.toThrow("isn't a YouTube");
    await expect(ana.addSong({ partyId: id, link: 'https://youtu.be/BaW_jenozKc' })).rejects.toThrow("can't find");
    for (let i = 0; i < 3; i++) await ana.addSong({ partyId: id, link: zoo });
    await expect(ana.addSong({ partyId: id, link: zoo })).rejects.toThrow('3 songs waiting');
    await host.endParty(id);
    await expect(host.addSong({ partyId: id, link: zoo })).rejects.toThrow('ended');
    await expect(person().joinParty(code, 'Late')).rejects.toThrow('not found');
  });
});

describe('access', () => {
  it('guests can remove only their own songs and cannot control playback', async () => {
    const { host, id, guest } = await party();
    const [ana, ben] = await Promise.all([guest('Ana'), guest('Ben')]);
    // A guest can't sing under someone else's name.
    const { entryId } = await ana.addSong({ partyId: id, link: zoo, singer: 'Ben' });
    expect((await host.getParty(id))!.queue[0]!.singer).toBe('Ana');
    await expect(ben.removeEntry(entryId)).rejects.toThrow('no longer be removed');
    await expect(ben.advance(id, null)).rejects.toThrow('Only the host');
    await expect(ana.moveEntry(entryId, true)).rejects.toThrow('Only the host');
    await ben.endParty(id);
    expect((await host.getParty(id))!.active).toBe(true);
    await ana.removeEntry(entryId);
    expect((await host.getParty(id))!.queue).toEqual([]);

    const onStage = await ana.addSong({ partyId: id, link: zoo });
    await host.advance(id, null);
    await expect(host.moveEntry(onStage.entryId, true)).rejects.toThrow('no longer be moved');
  });

  it('outsiders see nothing and nobody can write tables or call server functions', async () => {
    const { host, id, guest } = await party();
    const ana = await guest('Ana');
    await host.addSong({ partyId: id, link: zoo });
    const stranger = person();
    expect(await stranger.getParty(id)).toBeNull();
    expect((await stranger.client.from('queue_entries').select()).data).toEqual([]);
    expect((await stranger.client.from('guests').select()).data).toEqual([]);
    await expect(stranger.addSong({ partyId: id, link: zoo })).rejects.toThrow('join the party');
    await expect(stranger.search(id, 'abba')).rejects.toThrow('join the party');

    const { client } = ana;
    const denied = '42501';
    expect((await client.from('queue_entries').delete().eq('party_id', id)).error?.code).toBe(denied);
    expect((await client.from('parties').update({ host_id: id }).eq('id', id)).error?.code).toBe(denied);
    expect((await client.from('search_cache').select()).error?.code).toBe(denied);
    const args = { p_user_id: id, p_party_id: id, p_video_id: 'jNQXAC9IVRw', p_title: 'x', p_singer: 'x' };
    expect((await client.rpc('enqueue_song', args)).error?.code).toBe(denied);
    expect((await client.rpc('take_search_slot', { p_user_id: id })).error?.code).toBe(denied);
  });
});

// supabase/functions/.env points YOUTUBE_API_BASE at this stand-in, so no real searches are spent.
describe('search', () => {
  let youtube: Server;
  const calls: string[] = [];
  let failing = false;

  beforeAll(async () => {
    youtube = createServer((req, res) => {
      calls.push(new URL(req.url!, 'http://x').searchParams.get('q')!);
      res.writeHead(failing ? 403 : 200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(failing ? { error: { message: 'quotaExceeded' } } : {
        items: [{ id: { videoId: 'jNQXAC9IVRw' }, snippet: { title: 'Rock &amp; Roll &#39;75', channelTitle: 'Sing', thumbnails: {} } }],
      }));
    });
    await new Promise<void>((r) => youtube.listen(54399, r));
  });
  afterAll(() => void youtube.close());

  it('searches once, then reuses the saved result', async () => {
    const { id, guest } = await party();
    const [ana, ben] = await Promise.all([guest('Ana'), guest('Ben')]);
    const query = `song ${Date.now()}`;
    const results = await ana.search(id, query);
    expect(results[0]).toMatchObject({ videoId: 'jNQXAC9IVRw', title: "Rock & Roll '75" });
    expect(await ben.search(id, `  ${query.toUpperCase()} Karaoke `)).toEqual(results);
    expect(calls).toEqual([`${query} karaoke`]);
  });

  it('points to pasting when the limit is reached', async () => {
    const { id, guest } = await party();
    const ana = await guest('Ana');
    failing = true;
    await expect(ana.search(id, `none ${Date.now()}`)).rejects.toThrow('paste a YouTube link');
    failing = false;
    for (let i = 0; i < 9; i++) await ana.search(id, `s${i} ${Date.now()}`);
    await expect(ana.search(id, `s10 ${Date.now()}`)).rejects.toThrow('searched a lot');
    await ana.addSong({ partyId: id, link: zoo });
  });
});

it('expired parties stop working before they are deleted', async () => {
  const { host, id } = await party();
  await admin.from('parties').update({ expires_at: new Date(0).toISOString() }).eq('id', id);
  expect((await host.getParty(id))!.active).toBe(false);
  await expect(host.addSong({ partyId: id, link: zoo })).rejects.toThrow('ended');
});
