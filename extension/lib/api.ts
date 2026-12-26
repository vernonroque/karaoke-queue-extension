import { createClient } from '@supabase/supabase-js';
import { createPartyApi, type PartyApi } from '@karaoke/shared';

let api: PartyApi | undefined;

/** The background script, side panel and waiting page share one sign-in via Chrome storage. */
export function getApi(): PartyApi {
  api ??= createPartyApi(
    createClient(__SUPABASE_URL__, __SUPABASE_PUBLISHABLE_KEY__, {
      auth: {
        detectSessionInUrl: false,
        storage: {
          getItem: async (key) => ((await browser.storage.local.get(key))[key] as string) ?? null,
          setItem: (key, value) => browser.storage.local.set({ [key]: value }),
          removeItem: (key) => browser.storage.local.remove(key),
        },
      },
    }),
  );
  return api;
}

export const guestUrl = (code: string) => `${__GUEST_URL__}/?party=${code}`;
