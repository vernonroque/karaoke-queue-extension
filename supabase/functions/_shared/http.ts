import { createClient } from 'npm:@supabase/supabase-js@2';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};

export const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

/** A problem the guest can understand and act on. */
export class UserError extends Error {}

/** Runs a handler for a signed-in user. Expected problems come back as `{ error }`. */
export function serve(handler: (userId: string, body: Record<string, unknown>) => Promise<unknown>) {
  Deno.serve(async (request) => {
    if (request.method === 'OPTIONS') return new Response('ok', { headers });
    const reply = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers });
    try {
      const token = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
      const { data } = await admin.auth.getUser(token);
      if (!data.user) return reply({ error: 'Please reload the page and join again.' }, 401);
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return reply({ error: 'Invalid request.' }, 400);
      return reply(await handler(data.user.id, body));
    } catch (error) {
      if (error instanceof UserError) return reply({ error: error.message });
      console.error(error);
      return reply({ error: 'Something went wrong. Please try again.' }, 500);
    }
  });
}

export const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
