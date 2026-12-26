import { expect, it } from 'vitest';
import { toParty, type PartyRow } from './queue';

const entry = (id: string, position: number, status: string) => ({
  id, position, status, singer: id, video_id: 'jNQXAC9IVRw', title: id, added_by: 'u',
});
const row: PartyRow = {
  id: 'p', code: 'ABC234', host_id: 'h', ended_at: null, expires_at: '2026-12-25T00:00:00Z',
  queue_entries: [entry('c', 10, 'queued'), entry('b', 9, 'queued'), entry('a', 1, 'done'), entry('x', 2, 'playing')],
};
const before = Date.parse('2026-12-24T00:00:00Z');

it('splits the stage from the queue, in the order songs were added', () => {
  const party = toParty(row, before);
  expect(party.current?.id).toBe('x');
  expect(party.queue.map((e) => e.id)).toEqual(['b', 'c']);
});

it('is inactive once ended or expired', () => {
  expect(toParty(row, before).active).toBe(true);
  expect(toParty(row, Date.parse('2026-12-26T00:00:00Z')).active).toBe(false);
  expect(toParty({ ...row, ended_at: '2026-12-24T00:00:00Z' }, before).active).toBe(false);
});
