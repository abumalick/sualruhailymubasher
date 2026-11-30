CREATE TABLE attention (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  course_id TEXT,
  detail TEXT NOT NULL DEFAULT '',
  first_seen TEXT NOT NULL,
  dismissed_at TEXT
);

ALTER TABLE courses ADD COLUMN recording_grace_days INTEGER NOT NULL DEFAULT 7;
UPDATE courses SET recording_grace_days = 5 WHERE id = 'kitab-tawhid';
UPDATE courses SET recording_grace_days = 9 WHERE id = 'targhib';
UPDATE courses SET recording_grace_days = 16 WHERE id = 'kabair';

INSERT OR IGNORE INTO settings (key, value) VALUES ('attention_since', '2026-11-15');
