-- A Short lives inside the long video it was planned from: it is listed there and nowhere
-- else, takes that video's research and assets, and is archived and deleted with it.

-- For a long video made "Short first": 'waiting' while its outline is written and approved,
-- then 'held' while only its Shorts are made. Empty for every other video, and again once
-- the person asks for the full video.
ALTER TABLE projects ADD COLUMN short_first TEXT NOT NULL DEFAULT '';

-- A Short whose long video was deleted before this stays a vertical video of its own.
UPDATE projects SET short_of = NULL WHERE short_of IS NOT NULL AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.id = projects.short_of);
-- A Short belongs to the project of its long video.
UPDATE projects SET group_id = (SELECT p.group_id FROM projects p WHERE p.id = projects.short_of) WHERE short_of IS NOT NULL;
-- A long video that was put away takes its Shorts with it.
UPDATE projects SET archived_at = (SELECT p.archived_at FROM projects p WHERE p.id = projects.short_of)
  WHERE short_of IS NOT NULL AND archived_at IS NULL AND (SELECT p.archived_at FROM projects p WHERE p.id = projects.short_of) IS NOT NULL;
CREATE INDEX projects_by_short_of ON projects(short_of);
