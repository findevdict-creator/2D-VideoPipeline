-- The 3D models a script names that the person chose not to have built. The script keeps its
-- "[3D: ...]" line; the model is only left off the build list, and can be put back.
CREATE TABLE model_left_out (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  left_at TEXT NOT NULL,
  PRIMARY KEY (project_id, name)
);
