import type { AttentionItem, ExceptionDTO } from '@sualruhaily/shared';
import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { gaps, missingDays } from '../src/attention';
import type { Env } from '../src/index';
import type { CourseRow } from '../src/repo';
import { adminRoutes } from '../src/routes/admin';

const dalil: CourseRow = {
  id: 'dalil-talib', title: 'شرح دليل الطالب', slot: 'asr', place: '', weekdays: [4, 5, 6],
  offsetMin: 29, seriesId: 69, pdfUrls: [], edition: null, pageOffsets: [], lessonWord: 'الدرس', active: true, sort: 4,
};
// The channel announced on 2026-11-20 that lessons stop for the exams.
const examPause: ExceptionDTO = { id: 1, courseId: null, kind: 'pause', dateFrom: '2026-11-21', dateTo: '2026-12-31', time: null, note: '' };

describe('missingDays', () => {
  it('lists held days past the grace period without a recording', () => {
    expect(missingDays(dalil, [examPause], new Set(), '2026-11-15', '2026-11-30', 7)).toEqual(['2026-11-19', '2026-11-20']);
  });

  it('skips recorded days, days inside the grace period and days before the start', () => {
    expect(missingDays(dalil, [], new Set(['2026-11-19']), '2026-11-20', '2026-11-28', 7)).toEqual(['2026-11-20', '2026-11-21']);
    expect(missingDays(dalil, [], new Set(), '2026-11-15', '2026-11-25', 7)).toEqual([]);
  });
});

describe('gaps', () => {
  it('lists numbers absent between the lowest and highest', () => {
    expect(gaps([48, 51, 52, 49])).toEqual([50]);
    expect(gaps([])).toEqual([]);
    expect(gaps([7])).toEqual([]);
  });
});

const NOW = new Date('2026-11-30T12:00:00Z');
const app = new Hono<{ Bindings: Env }>();
app.use('*', async (c, next) => {
  (c as unknown as { set: (k: string, v: unknown) => void }).set('now', NOW);
  await next();
});
app.route('/', adminRoutes);

const call = (method: string, path: string, body?: unknown) =>
  app.request(
    path,
    {
      method,
      headers: { Authorization: `Bearer ${env.ADMIN_TOKEN}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
const list = async () => (await (await call('GET', '/api/admin/attention')).json()) as AttentionItem[];
const lesson = (course: string, n: number, hijri: string, ref: string | null, section = '') =>
  env.DB.prepare(
    `INSERT INTO lessons (course_id, number, hijri_date, start_point, recording_url, detail_path, created_at, section, section_number, source_ref)
     VALUES (?, ?, ?, 'x', 'https://media/x.mp3', '/d', '2026-11-01T00:00:00Z', ?, ?, ?)`,
  ).bind(course, n, hijri, section, n, ref).run();

beforeEach(async () => {
  for (const t of ['lessons', 'exceptions', 'attention', 'broadcasts']) await env.DB.exec(`DELETE FROM ${t}`);
  await env.DB.prepare(`INSERT INTO exceptions (course_id, kind, date_from, date_to, note) VALUES (NULL, 'pause', '2026-11-21', '2026-12-31', '')`).run();
  // The last lessons before the window, as in production: a course is watched from its first lesson on.
  await lesson('dalil-talib', 2, '04-06-1448', 'tg:1113', 'كتاب الشهادات');
  await lesson('targhib', 13, '24-05-1448', 'tg:1087', 'كتاب الصدقات');
});

describe('GET /api/admin/attention', () => {
  it('lists the lesson days without a recording, with the live broadcasts seen', async () => {
    await env.DB.prepare(`INSERT INTO broadcasts (uid, course_id, started_at) VALUES ('b1', 'dalil-talib', '2026-11-19T12:39:00Z')`).run();
    const missing = (await list()).filter((i) => i.kind === 'missing');
    expect(missing.map((i) => [i.key, i.liveSeen])).toEqual([
      ['missing:targhib:2026-11-18', false],
      ['missing:dalil-talib:2026-11-19', true],
      ['missing:dalil-talib:2026-11-20', false],
    ]);
    expect(missing[1]).toMatchObject({ courseId: 'dalil-talib', courseTitle: expect.any(String), date: '2026-11-19' });
  });

  it('treats a recorded lesson held that day as covering it', async () => {
    await lesson('dalil-talib', 3, '09-06-1448', 'tg:2000', 'كتاب الشهادات');
    const keys = (await list()).map((i) => i.key);
    expect(keys).not.toContain('missing:dalil-talib:2026-11-19');
    expect(keys).toContain('missing:dalil-talib:2026-11-20');
  });

  it('lets a lesson added by hand in /admin clear its missing day', async () => {
    // The body the /admin form sends: a manual source ref and the Hijri date as typed.
    const res = await call('POST', '/api/admin/lessons', {
      courseId: 'dalil-talib', section: 'كتاب الشهادات', sectionNumber: 3, hijriDate: '1448/6/9', startPoint: '',
      recordingUrl: 'https://media.test/lessons/dalil-talib/1764950400000.mp3', sourceRef: 'manual:1764950400000', notify: false,
    });
    expect(res.status).toBe(200);
    expect((await list()).map((i) => i.key)).not.toContain('missing:dalil-talib:2026-11-19');
  });

  it('lets a lesson added by hand with the post ref clear the reported post', async () => {
    await call('PUT', '/api/admin/attention', { reports: [{ ref: 'tg:1200', kind: 'audio', courseId: null, detail: '' }] });
    await call('POST', '/api/admin/lessons', {
      courseId: 'targhib', section: 'كتاب الصدقات', sectionNumber: 14, hijriDate: '1448/6/8', startPoint: '',
      recordingUrl: 'https://media.test/lessons/targhib/1.mp3', sourceRef: 'tg:1200', notify: false,
    });
    const keys = (await list()).map((i) => i.key);
    expect(keys).not.toContain('tg:1200');
    expect(keys).not.toContain('missing:targhib:2026-11-18');
  });

  it('refuses a manual add that would overwrite an existing lesson, by number or by ref', async () => {
    const body = { courseId: 'dalil-talib', section: 'كتاب الشهادات', sectionNumber: 2, hijriDate: '1448/6/9', startPoint: '',
      recordingUrl: 'https://media.test/new.mp3', sourceRef: 'manual:1', notify: false, createOnly: true };
    expect((await call('POST', '/api/admin/lessons', body)).status).toBe(409);
    expect((await call('POST', '/api/admin/lessons', { ...body, sectionNumber: 3, sourceRef: 'tg:1113' })).status).toBe(409);
    const kept = await env.DB.prepare('SELECT hijri_date, recording_url, source_ref, section_number FROM lessons WHERE source_ref = ?').bind('tg:1113').first();
    expect(kept).toEqual({ hijri_date: '04-06-1448', recording_url: 'https://media/x.mp3', source_ref: 'tg:1113', section_number: 2 });
  });

  it('lists numbering gaps per section', async () => {
    await lesson('kabair', 48, '01-05-1448', null);
    await lesson('kabair', 51, '22-05-1448', null);
    const gapItems = (await list()).filter((i) => i.kind === 'gap');
    expect(gapItems.map((i) => [i.key, i.number])).toEqual([['gap:kabair::49', 49], ['gap:kabair::50', 50]]);
  });

  it('keeps a reported post until a lesson carries its ref', async () => {
    const res = await call('PUT', '/api/admin/attention', { reports: [{ ref: 'tg:1200', kind: 'audio', courseId: null, detail: 'درس.mp3' }] });
    expect(res.status).toBe(204);
    expect((await list()).find((i) => i.key === 'tg:1200')).toMatchObject({ kind: 'audio', ref: 'tg:1200', detail: 'درس.mp3', since: NOW.toISOString() });
    await lesson('kabair', 60, '01-06-1448', 'tg:1200');
    expect((await list()).find((i) => i.key === 'tg:1200')).toBeUndefined();
  });

  it('lists a pause or restart notice the ingest reported', async () => {
    const detail = 'تتوقف دروس شيخنا حفظه الله لانشغال الطلاب بالاختبارات 📚 وتستأنف الدروس إن شاء الله يوم الثلاثاء ٦ / ٧ / ١٤٤٨';
    const res = await call('PUT', '/api/admin/attention', { reports: [{ ref: 'tg:1135', kind: 'notice', courseId: null, detail }] });
    expect(res.status).toBe(204);
    expect((await list()).find((i) => i.key === 'tg:1135')).toMatchObject({ kind: 'notice', ref: 'tg:1135', detail });
  });

  it('keeps the first-seen time when a post is reported again', async () => {
    await env.DB.prepare(`INSERT INTO attention (key, kind, detail, first_seen) VALUES ('tg:1201', 'failed', 'a', '2026-11-20T00:00:00Z')`).run();
    await call('PUT', '/api/admin/attention', { reports: [{ ref: 'tg:1201', kind: 'failed', courseId: 'kabair', detail: 'too-large' }] });
    expect((await list()).find((i) => i.key === 'tg:1201')).toMatchObject({ since: '2026-11-20T00:00:00Z', detail: 'too-large', courseId: 'kabair' });
  });

  it('rejects malformed reports', async () => {
    for (const reports of [[{ ref: '1200', kind: 'audio', courseId: null, detail: '' }], [{ ref: 'tg:1', kind: 'missing', courseId: null, detail: '' }], 'x']) {
      expect((await call('PUT', '/api/admin/attention', { reports })).status).toBe(400);
    }
  });
});

describe('POST /api/admin/attention/dismiss', () => {
  it('hides a computed or reported item for good', async () => {
    await call('PUT', '/api/admin/attention', { reports: [{ ref: 'tg:1300', kind: 'conflict', courseId: null, detail: '' }] });
    for (const key of ['missing:dalil-talib:2026-11-19', 'tg:1300']) {
      expect((await call('POST', '/api/admin/attention/dismiss', { key })).status).toBe(204);
    }
    await call('PUT', '/api/admin/attention', { reports: [{ ref: 'tg:1300', kind: 'conflict', courseId: null, detail: 'again' }] });
    const keys = (await list()).map((i) => i.key);
    expect(keys).not.toContain('missing:dalil-talib:2026-11-19');
    expect(keys).not.toContain('tg:1300');
  });

  it('answers 404 for an unknown key', async () => {
    expect((await call('POST', '/api/admin/attention/dismiss', { key: 'missing:kabair:2020-01-01' })).status).toBe(404);
  });
});

describe('heartbeats', () => {
  it('stores the ingest and alerts beats and refuses other names', async () => {
    expect((await call('PUT', '/api/admin/heartbeat/alerts', { ok: false, summary: 'tg-send exited 1' })).status).toBe(204);
    expect((await call('PUT', '/api/admin/heartbeat/other', { ok: true, summary: '' })).status).toBe(404);
    const beats = (await (await call('GET', '/api/admin/heartbeats')).json()) as Record<string, unknown>;
    expect(beats.alerts).toEqual({ at: NOW.toISOString(), ok: false, summary: 'tg-send exited 1' });
  });
});

describe('attention edge cases', () => {
  it('lets a lesson whose caption date is a typo cover the nearest held day', async () => {
    // 1448/6/10 is Friday 2026-11-20 (held); 1448/6/11 is Saturday 2026-11-21, paused, so it falls on no held day.
    await lesson('dalil-talib', 4, '11-06-1448', 'tg:2001', 'كتاب الشهادات');
    const keys = (await list()).map((i) => i.key);
    expect(keys).not.toContain('missing:dalil-talib:2026-11-20');
    expect(keys).toContain('missing:dalil-talib:2026-11-19');
  });

  it('does not watch a course before its first lesson', async () => {
    await env.DB.exec('DELETE FROM exceptions');
    expect((await list()).map((i) => i.key).filter((k) => k.startsWith('missing:kitab-tawhid'))).toEqual([]);
    expect((await list()).map((i) => i.key)).toContain('missing:dalil-talib:2026-11-21');
  });

  it('clears a reported cancellation once its exception exists', async () => {
    await call('PUT', '/api/admin/attention', { reports: [{ ref: 'tg:971', kind: 'failed', courseId: null, detail: 'http-500' }] });
    await env.DB.prepare(`INSERT INTO exceptions (course_id, kind, date_from, note, source_ref) VALUES ('dalil-talib', 'cancel', '2026-10-10', '', 'tg:971')`).run();
    expect((await list()).map((i) => i.key)).not.toContain('tg:971');
  });
});
