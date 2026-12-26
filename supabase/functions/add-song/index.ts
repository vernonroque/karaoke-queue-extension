import { parseVideoId, watchUrl } from '../../../shared/src/youtube.ts';
import { admin, serve, text, UserError } from '../_shared/http.ts';

serve(async (userId, body) => {
  const videoId = parseVideoId(text(body.link));
  if (!videoId) throw new UserError("That isn't a YouTube video link.");

  const { data, error } = await admin.rpc('enqueue_song', {
    p_user_id: userId,
    p_party_id: text(body.partyId),
    p_video_id: videoId,
    p_title: (await lookUpTitle(videoId)) || text(body.title) || 'Untitled song',
    p_singer: text(body.singer),
  });
  // P0001 is a message raised on purpose by our own database function.
  if (error?.code === 'P0001') throw new UserError(error.message);
  if (error) throw error;
  return { entryId: data };
});

/** Empty when YouTube won't say, which shouldn't stop someone singing. */
async function lookUpTitle(videoId: string): Promise<string> {
  const query = new URLSearchParams({ format: 'json', url: watchUrl(videoId) });
  let response: Response;
  try {
    response = await fetch(`https://www.youtube.com/oembed?${query}`, {
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return '';
  }
  if (response.status === 400 || response.status === 404) {
    throw new UserError("YouTube can't find that video. Try another one.");
  }
  if (!response.ok) return '';
  return text((await response.json().catch(() => null))?.title);
}
