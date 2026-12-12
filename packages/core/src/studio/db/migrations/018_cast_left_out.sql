-- The Grease Pencil cast members a script names that the person chose not to have drawn. The
-- script keeps its "[Cast: ...]" line; the member is only left off the list, and can be put back.
CREATE TABLE cast_left_out (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  left_at TEXT NOT NULL,
  PRIMARY KEY (project_id, name)
);
