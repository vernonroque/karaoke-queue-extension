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
  status: string;
}

export interface PartyRow {
  id: string;
  code: string;
  host_id: string;
  ended_at: string | null;
  expires_at: string;
  queue_entries: EntryRow[];
}

export function toParty(row: PartyRow, now = Date.now()): Party {
  const entries = (status: string) =>
    row.queue_entries
      .filter((e) => e.status === status)
      .sort((a, b) => a.position - b.position)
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
    current: entries('playing')[0] ?? null,
    queue: entries('queued'),
  };
}
