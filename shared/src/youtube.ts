const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
]);
const PATH_PREFIXES = new Set(['shorts', 'live', 'embed']);

/** Returns the video ID from any common YouTube link, or null if it isn't one. */
export function parseVideoId(input: string): string | null {
  const text = input.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }

  const [first, second] = url.pathname.split('/').filter(Boolean);
  let id: string | null | undefined;
  if (url.hostname === 'youtu.be') id = first;
  else if (!HOSTS.has(url.hostname)) return null;
  else if (first === 'watch') id = url.searchParams.get('v');
  else if (first && PATH_PREFIXES.has(first)) id = second;

  return id && ID.test(id) ? id : null;
}

/** A clean link: dropping playlist parameters stops YouTube queuing its own next video. */
export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}
