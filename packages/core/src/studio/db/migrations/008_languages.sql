-- Narration in more languages. A scene's line in one language: the translation, whether a
-- person wrote it, and how its latest recording fits the scene.
CREATE TABLE scene_translations (
  scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  -- The narration this was translated from, so a changed script is noticed.
  source_hash TEXT NOT NULL,
  source_text TEXT NOT NULL,
  text TEXT NOT NULL,
  -- 1 when a person wrote or changed the line. Such a line is never rewritten.
  edited INTEGER NOT NULL DEFAULT 0,
  -- The latest recording and how it fits: 'fits', 'sped_up', 'shortened' or 'over_limit'.
  track_id TEXT,
  status TEXT,
  note TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (scene_id, language)
);

-- A recording of one line in one language. Kept per text, voice and speed, so going back
-- to earlier wording records nothing.
CREATE TABLE language_tracks (
  id TEXT PRIMARY KEY,
  scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  text_hash TEXT NOT NULL,
  settings_hash TEXT NOT NULL,
  spoken_text TEXT NOT NULL,
  audio_path TEXT NOT NULL,
  duration_sec REAL NOT NULL,
  speech_start_sec REAL NOT NULL,
  speech_end_sec REAL NOT NULL,
  -- How much faster than the voice's own setting it was spoken. 1 is unchanged.
  speed_up REAL NOT NULL DEFAULT 1,
  words_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  UNIQUE (scene_id, language, text_hash, settings_hash)
);
