# Finish setting up Karaoke Queue

**Goal:** guests scan a QR code, search for a song and add it from any phone, on Wi-Fi or mobile data.

**Working now:** the Chrome extension, QR code, guest page, live queue and adding songs by pasted link, all on home Wi-Fi.

**Never paste keys or passwords into a chat.** Keep them in the files named below.

## Run it on this Mac

1. Open Docker Desktop and wait for it to start.
2. In the project folder, run `python3 tools/run_local.py` and leave it running.
3. In `chrome://extensions`, click the reload arrow on Karaoke Queue. If it isn't there, drag in the `extension/build/karaoke-queue` folder.
4. Open a new YouTube tab, click the **K** icon, then **Start in this tab**.

Phones must be on the same Wi-Fi as the Mac. To stop, press Control + C, then run `npx supabase stop`.

## Step 1: Turn on song search

- [X ] In [Google Cloud Console](https://console.cloud.google.com), create a project.
- [ X] Find **YouTube Data API v3** and click **Enable**.
- [X ] Under **APIs & Services → Credentials**, create an **API key** and restrict it to YouTube Data API v3.
- [ X] In `supabase/functions/.env`, replace `local-stand-in` with the key and delete the `YOUTUBE_API_BASE` line.
- [ X] Ask Claude: "The YouTube key is saved. Restart the local database and test one search."

YouTube allows 100 searches a day by default. Pasting a link still works after that.

## Step 2: Test it like a real party

- [ ] Search and add songs from an iPhone and an Android phone at the same time.
- [x ] Play videos with ads. The next song should wait for any closing ad.
- [ x] Press Control + Command + F for a full-screen window, then T for theater mode. Check that the side panel stays beside the video.
- [x ] Tell Claude about anything that went wrong.

## Step 3: Put the queue online

- [x ] Create a free project at [supabase.com](https://supabase.com). Save the database password somewhere safe.
- [ x] In its authentication settings, turn on **anonymous sign-ins** and raise their hourly limit to 500.
- [x ] Add `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to `.env` in the project folder. Don't use the secret key.
- [x ] Run `npx supabase login` in your own terminal.
- [ x] Ask Claude: "Supabase is ready. Set up the online database."

## Step 4: Put the guest page online

- [x ] Create a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.
- [ x] Ask Claude: "Publish the guest page to Cloudflare Pages."
- [ x] Reload the extension, then scan the QR code with Wi-Fi turned off on your phone.

## Step 5: Features still to build

- [ ] Right-click a YouTube video on the Mac and choose **Add to karaoke queue**
- [x] Reorder the queue
- [x] Fair turns, so one person can't fill the queue

## Step 6: Before sharing it publicly or charging

- [ ] Read YouTube's current terms and get legal advice, especially on automatic video changes and charging. The version we could read limits viewing to personal, non-commercial use.
- [ ] Ask YouTube for a larger search limit.
- [ ] Publish a privacy policy.
- [ ] Create a Chrome Web Store developer account.
- [ ] Ask Claude to recheck the `npm audit` warnings.

## Notes for Claude

- Ask before changing the online Supabase project or publishing anything.
- `npm run test:backend` expects the stand-in search settings. With a real key in `supabase/functions/.env`, its search tests would fail and use up real searches. Give the tests their own settings before running them after Step 1.p
- When setting up online, store only `YOUTUBE_API_KEY` as a Supabase secret. Never upload `YOUTUBE_API_BASE`.
- `GUEST_URL` must be set in `.env` to the Cloudflare address before the online extension is built.
- `tools/run_local.py` overrides the `.env` addresses, so it keeps working after going online.
- The guest page is live at https://karaoke-queue-3ze.pages.dev (Cloudflare Pages project `karaoke-queue`). `karaoke-queue.pages.dev`, without `-3ze`, is someone else's site.
- To publish guest page changes, run `npm run build -w web`, then `npx wrangler@4 pages deploy web/dist --project-name karaoke-queue --branch main`. Check first that `web/dist` contains no secrets or local addresses.
- `wrangler pages project create` needed `--force`, because it otherwise tried Cloudflare Workers and failed. Publishing updates doesn't need it.
- After adding a database migration, apply it locally with `npx supabase migration up`, which keeps local data. `tools/run_local.py` doesn't do this for an existing database.
- If adding songs fails locally with a 503 error after Docker restarts, run `docker start supabase_edge_runtime_karaoke-app`. That container may not restart with the others.
- To test without spending YouTube searches, run `npm run test:backend -- -t '^(queue|access)'`.
- When a change adds database columns, publish in this order: database, guest page, then extension. New pages fail against an older database.
- To update the online database, run `npx supabase db push --dry-run --remote=ebynplxmfufxaugahxug`, check the list, then run it again with `--yes` instead of `--dry-run`. Without `--remote`, it only updates this Mac. Set `SUPABASE_DB_PASSWORD` to the exact text in `.env`: loading `.env` through the shell changes its special characters, and the login fails.
- `tools/run_local.py` rebuilds the extension to use this Mac. To return to the online version, run `npm run build` and reload the extension.
