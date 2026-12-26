import { parseVideoId } from '@karaoke/shared';
import { send } from '../lib/state';

/** How long to wait for a closing ad to begin before moving on. */
const AD_GRACE_MS = 1500;
/** How long to wait before trying again when the internet is down. */
const RETRY_MS = 3000;

/** Reports when a song finishes. The background script ignores every tab but the stage. */
export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  main(ctx) {
    let finished: string | null = null;

    const adShowing = () => !!document.querySelector('#movie_player.ad-showing');

    function report() {
      if (!finished) return;
      const videoId = finished;
      finished = null;
      void handOver(videoId);
    }

    async function handOver(videoId: string) {
      const reply = await send({ type: 'song-ended', videoId }).catch(() => null);
      if (!reply?.ok) ctx.setTimeout(() => handOver(videoId), RETRY_MS);
    }

    function reportAfterAds() {
      if (!finished) return;
      if (adShowing()) ctx.setTimeout(reportAfterAds, 500);
      else report();
    }

    // Media events don't bubble, so listen in the capture phase.
    ctx.addEventListener(
      document,
      'ended',
      (event) => {
        const video = event.target;
        if (!(video instanceof HTMLVideoElement) || !video.closest('#movie_player')) return;
        if (adShowing()) return;
        finished = parseVideoId(location.href);
        ctx.setTimeout(reportAfterAds, AD_GRACE_MS);
      },
      { capture: true },
    );

    // Replaying cancels the hand-over; YouTube moving on by itself triggers it now.
    ctx.addEventListener(
      document,
      'playing',
      () => {
        if (!adShowing() && finished === parseVideoId(location.href)) finished = null;
      },
      { capture: true },
    );
    ctx.addEventListener(document, 'yt-navigate-start' as keyof DocumentEventMap, report);
  },
});
