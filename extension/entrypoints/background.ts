import { watchUrl } from '@karaoke/shared';
import { getApi } from '../lib/api';
import { partyIdItem, stageTabItem, type Message, type Reply } from '../lib/state';

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

  // Messages run one at a time so two quick events can't overlap.
  let pending: Promise<unknown> = Promise.resolve();
  function serialize<T>(task: () => Promise<T>): Promise<T> {
    const run = pending.then(task);
    pending = run.catch(() => {});
    return run;
  }

  browser.runtime.onMessage.addListener((message: Message, sender, sendResponse) => {
    serialize(() => handle(message, sender.tab?.id)).then(
      () => sendResponse({ ok: true } satisfies Reply),
      (error: unknown) =>
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        } satisfies Reply),
    );
    return true; // Keeps the channel open for the async reply.
  });

  browser.tabs.onRemoved.addListener(
    (closed) =>
      void serialize(async () => {
        if (closed === (await stageTabItem.getValue())) await stageTabItem.setValue(null);
      }),
  );

  async function handle(message: Message, senderTabId?: number): Promise<void> {
    const api = getApi();
    const savedPartyId = await partyIdItem.getValue();

    if (message.type === 'start') {
      // After a restart or closed tab, carry on with the same party.
      const existing = savedPartyId ? await api.getParty(savedPartyId) : null;
      const partyId = existing?.active ? existing.id : await api.createParty();
      await partyIdItem.setValue(partyId);
      await stageTabItem.setValue(message.tabId);
      if (!existing?.current) await api.advance(partyId, null);
      return show(partyId, message.tabId);
    }

    if (!savedPartyId) return;
    const partyId = savedPartyId;
    if (message.type === 'end-party') {
      await api.endParty(partyId);
      return forgetParty();
    }
    const tabId = await stageTabItem.getValue();
    if (tabId === null) return;

    const party = await api.getParty(partyId);
    if (!party?.active) {
      // Expired or ended elsewhere: leave the tab alone.
      return forgetParty();
    }
    const current = party.current;

    switch (message.type) {
      case 'song-ended':
        // Ignore other YouTube tabs, and repeats for a song already replaced.
        if (senderTabId !== tabId || message.videoId !== current?.videoId) return;
        break;
      case 'song-ready':
        if (senderTabId !== tabId) return;
        if (current) return show(partyId, tabId);
        break;
      case 'replay':
        return show(partyId, tabId);
      case 'skip':
        break;
    }
    await api.advance(partyId, current?.id ?? null);
    return show(partyId, tabId);
  }

  async function show(partyId: string, tabId: number) {
    const party = await getApi().getParty(partyId);
    const url = party?.current
      ? watchUrl(party.current.videoId)
      : browser.runtime.getURL('/waiting.html');
    await browser.tabs.update(tabId, { url });
  }

  async function forgetParty() {
    await partyIdItem.setValue(null);
    await stageTabItem.setValue(null);
  }
});
