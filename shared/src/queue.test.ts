import { expect, it } from 'vitest';
import { toParty, type PartyRow } from './queue';

const entry = (id: string, position: number, status: string, round = 1) => ({
  id, position, status, round, singer: id, video_id: 'jNQXAC9IVRw', title: id, added_by: 'u',
});
const row: PartyRow = {
  id: 'p', code: 'ABC234', host_id: 'h', ended_at: null, expires_at: '2026-12-25T00:00:00Z', fair_turns: true,
  queue_entries: [entry('c', 10, 'queued'), entry('b', 9, 'queued'), entry('a', 1, 'done'), entry('x', 2, 'playing')],
};
const before = Date.parse('2026-12-24T00:00:00Z');

it('splits the stage from the queue, in the order songs were added', () => {
  const party = toParty(row, before);
  expect(party.current?.id).toBe('x');
  expect(party.queue.map((e) => e.id)).toEqual(['b', 'c']);
});

it('plays round by round only when fair turns are on', () => {
  const queue_entries = [entry('ana1', 1, 'queued'), entry('ana2', 2, 'queued', 2), entry('ben1', 3, 'queued')];
  const order = (fair_turns: boolean) => toParty({ ...row, fair_turns, queue_entries }, before).queue.map((e) => e.id);
  expect(order(true)).toEqual(['ana1', 'ben1', 'ana2']);
  expect(order(false)).toEqual(['ana1', 'ana2', 'ben1']);
});

it('is inactive once ended or expired', () => {
  expect(toParty(row, before).active).toBe(true);
  expect(toParty(row, Date.parse('2026-12-26T00:00:00Z')).active).toBe(false);
  expect(toParty({ ...row, ended_at: '2026-12-24T00:00:00Z' }, before).active).toBe(false);
});
