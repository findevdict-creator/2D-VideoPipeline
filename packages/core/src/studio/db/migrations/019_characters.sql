-- The video's characters: every character, object and set that comes back in more than one
-- scene, decided from the script in one list the person approves with it. Each says how it
-- is made: a shared 2D part drawn in code, a 3D model built in Blender, or a Grease Pencil
-- cast member for cartoon scenes. The style guide, the 3D models, the cast and the shared
-- parts are all planned from this list.
CREATE TABLE characters (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'character',
  made_as TEXT NOT NULL DEFAULT '2d',
  describe TEXT NOT NULL DEFAULT '',
  look TEXT NOT NULL DEFAULT '',
  personality TEXT NOT NULL DEFAULT '',
  parts_json TEXT NOT NULL DEFAULT '[]',
  animations_json TEXT NOT NULL DEFAULT '[]',
  after TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (project_id, name)
);
