import { admin, serve, text, UserError } from '../_shared/http.ts';

const API = Deno.env.get('YOUTUBE_API_BASE') ?? 'https://www.googleapis.com/youtube/v3';
const UNAVAILABLE = 'Search is unavailable right now. You can still paste a YouTube link.';
const CACHE_MS = 29 * 24 * 60 * 60 * 1000;

interface SearchItem {
  id: { videoId: string };
  snippet: { title: string; channelTitle: string; thumbnails: { medium?: { url: string } } };
}

serve(async (userId, body) => {
  let query = text(body.query).toLowerCase().replace(/\s+/g, ' ').slice(0, 100);
  if (!query) throw new UserError('Type a song or artist first.');
  if (!query.includes('karaoke')) query += ' karaoke';

  const member = await admin.rpc('can_use_party', {
    p_user_id: userId,
    p_party_id: text(body.partyId),
  });
  if (!member.data) throw new UserError('Please join the party first.');

  const cached = await admin
    .from('search_cache')
    .select('results')
    .eq('query', query)
    .gt('fetched_at', new Date(Date.now() - CACHE_MS).toISOString())
    .maybeSingle();
  if (cached.data) return { results: cached.data.results };

  const key = Deno.env.get('YOUTUBE_API_KEY');
  if (!key) throw new UserError(UNAVAILABLE);

  const slot = await admin.rpc('take_search_slot', { p_user_id: userId });
  if (slot.error) throw slot.error;
  if (!slot.data) {
    throw new UserError("You've searched a lot this hour. You can still paste a YouTube link.");
  }

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    maxResults: '15',
    safeSearch: 'moderate',
    q: query,
  });
  // The key goes in a header so it can't end up in logged URLs.
  const response = await fetch(`${API}/search?${params}`, {
    headers: { 'X-Goog-Api-Key': key },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!response?.ok) {
    console.error('YouTube search failed', response?.status, await response?.text());
    throw new UserError(UNAVAILABLE);
  }

  const { items = [] } = (await response.json()) as { items?: SearchItem[] };
  const results = items.map(({ id, snippet }) => ({
    videoId: id.videoId,
    title: decodeEntities(snippet.title),
    channel: decodeEntities(snippet.channelTitle),
    thumbnail: snippet.thumbnails.medium?.url ?? null,
  }));
  const saved = await admin
    .from('search_cache')
    .upsert({ query, results, fetched_at: new Date().toISOString() });
  if (saved.error) console.error('Could not save search', saved.error);
  return { results };
});

/** YouTube's search returns titles with HTML entities in them. */
function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}
