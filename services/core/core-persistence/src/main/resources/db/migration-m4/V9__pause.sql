-- Rebuild the CHECK constraint without changing existing rows or child foreign keys.
PRAGMA foreign_keys = OFF;
SAVEPOINT pause_status;
CREATE TABLE meetings_pause (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('draft','recording','paused','degraded','processing','done','failed','recovered')),
  language TEXT,
  started_at INTEGER,
  ended_at INTEGER,
  t0_wall_ms INTEGER,
  audio_dir TEXT,
  audio_purge_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  template_id TEXT REFERENCES templates(id),
  calendar_event_id TEXT REFERENCES calendar_events(id) ON DELETE SET NULL,
  consent_ack_at INTEGER,
  deletion_started_at INTEGER
);
INSERT INTO meetings_pause SELECT id,title,status,language,started_at,ended_at,t0_wall_ms,audio_dir,audio_purge_at,
  created_at,updated_at,deleted_at,template_id,calendar_event_id,consent_ack_at,deletion_started_at FROM meetings;
DROP TABLE meetings;
ALTER TABLE meetings_pause RENAME TO meetings;
CREATE INDEX meetings_audio_due ON meetings(audio_purge_at) WHERE audio_purge_at IS NOT NULL;
CREATE INDEX meetings_trash_due ON meetings(deleted_at) WHERE deleted_at IS NOT NULL;
RELEASE pause_status;
