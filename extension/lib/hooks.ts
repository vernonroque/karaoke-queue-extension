import { useEffect, useState } from 'react';
import type { Party } from '@karaoke/shared';
import { getApi } from './api';
import { partyIdItem, stageTabItem } from './state';

export function useStage() {
  const [partyId, setPartyId] = useState<string | null>(null);
  const [tabId, setTabId] = useState<number | null>(null);
  useEffect(() => {
    void partyIdItem.getValue().then(setPartyId);
    void stageTabItem.getValue().then(setTabId);
    const stops = [partyIdItem.watch(setPartyId), stageTabItem.watch(setTabId)];
    return () => stops.forEach((stop) => stop());
  }, []);
  return { partyId, tabId };
}

/** `party` is undefined until it first loads, and null once it's gone. */
export function useParty(partyId: string | null) {
  const [party, setParty] = useState<Party | null>();
  const [connected, setConnected] = useState(true);
  useEffect(() => {
    setParty(undefined);
    setConnected(true);
    if (partyId) return getApi().watchParty(partyId, setParty, setConnected);
  }, [partyId]);
  return { party, connected };
}
