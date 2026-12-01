-- When a video was put away. An archived video is kept whole and left out of the lists.
ALTER TABLE projects ADD COLUMN archived_at TEXT;
