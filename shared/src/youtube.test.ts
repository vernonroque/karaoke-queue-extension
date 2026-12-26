import { describe, expect, it } from 'vitest';
import { parseVideoId } from './youtube';

const id = 'jNQXAC9IVRw';

describe('parseVideoId', () => {
  it.each([
    `https://www.youtube.com/watch?v=${id}`,
    `https://m.youtube.com/watch?app=desktop&v=${id}&t=10s`,
    `https://music.youtube.com/watch?v=${id}&si=abc`,
    `https://www.youtube.com/watch?v=${id}&list=PL123&index=2`,
    `https://youtu.be/${id}?si=AbCdEf`,
    `https://youtube.com/shorts/${id}?feature=share`,
    `https://www.youtube.com/live/${id}`,
    `youtu.be/${id}`,
    `  https://youtu.be/${id}\n`,
  ])('accepts %s', (link) => expect(parseVideoId(link)).toBe(id));

  it.each([
    '',
    'bohemian rhapsody',
    id,
    'https://www.youtube.com/',
    'https://www.youtube.com/@jawed',
    'https://www.youtube.com/playlist?list=PL123',
    'https://www.youtube.com/watch?v=short',
    `https://vimeo.com/watch?v=${id}`,
    `https://youtube.com.evil.test/watch?v=${id}`,
    `javascript:alert("${id}")`,
  ])('rejects %j', (link) => expect(parseVideoId(link)).toBeNull());
});
