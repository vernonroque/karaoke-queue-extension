export interface QueueEntry {
  id: string;
  singer: string;
  videoId: string;
  title: string;
  /** The signed-in user who added it. */
  addedBy: string;
}

export interface Party {
  id: string;
  code: string;
  hostId: string;
  active: boolean;
  /** True when everyone sings once per round; false for the order songs were added. */
  fairTurns: boolean;
  current: QueueEntry | null;
  queue: QueueEntry[];
}

export interface SearchResult {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string | null;
}

interface EntryRow {
  id: string;
  singer: string;
  video_id: string;
  title: string;
  added_by: string;
  position: number;
  round: number;
  status: string;
}

export interface PartyRow {
  id: string;
  code: string;
  host_id: string;
  ended_at: string | null;
  expires_at: string;
  fair_turns: boolean;
  queue_entries: EntryRow[];
}

export function toParty(row: PartyRow, now = Date.now()): Party {
  const entries = (status: string) =>
    row.queue_entries
      .filter((e) => e.status === status)
      // Keep this order the same as advance_party in the database.
      .sort((a, b) => (row.fair_turns ? a.round - b.round : 0) || a.position - b.position)
      .map((e) => ({
        id: e.id,
        singer: e.singer,
        videoId: e.video_id,
        title: e.title,
        addedBy: e.added_by,
      }));
  return {
    id: row.id,
    code: row.code,
    hostId: row.host_id,
    active: row.ended_at === null && Date.parse(row.expires_at) > now,
    fairTurns: row.fair_turns,
    current: entries('playing')[0] ?? null,
    queue: entries('queued'),
  };
}
