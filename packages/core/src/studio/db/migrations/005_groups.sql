-- A project, as the person sees it, groups videos. The table "projects" holds the videos:
-- its name comes from before there was anything above a video, so the grouping is kept
-- here under another name.
CREATE TABLE project_groups (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- The group a video belongs to. Null for a video that is in no project.
ALTER TABLE projects ADD COLUMN group_id TEXT REFERENCES project_groups(id) ON DELETE SET NULL;
-- 'video', or 'library': the hidden row that holds a group's shared assets, so that every
-- way of adding and describing a file works for shared files too.
ALTER TABLE projects ADD COLUMN kind TEXT NOT NULL DEFAULT 'video';
-- For a Short planned from another video: that video's id.
ALTER TABLE projects ADD COLUMN short_of TEXT;
-- The angle a Short was planned around, as shown to the person.
ALTER TABLE projects ADD COLUMN short_idea TEXT NOT NULL DEFAULT '';
CREATE INDEX projects_by_group ON projects(group_id);

-- An asset copied from another video or from a group's shared assets. The row stays when
-- the copy is removed, so a shared asset the person took out of a video is not put back.
CREATE TABLE asset_copies (
  source_asset_id TEXT NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  asset_id TEXT,
  PRIMARY KEY (source_asset_id, project_id)
);
