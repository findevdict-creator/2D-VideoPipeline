-- Settings at four levels: the studio, a project, a video and a scene. Each row holds only
-- what was changed at that level, as a tree of values; everything else is inherited from
-- the level above. scope is 'studio' (target_id ''), 'project' (a project_groups id),
-- 'video' (a projects id) or 'scene' (a scenes id).
CREATE TABLE settings_layers (
  scope TEXT NOT NULL,
  target_id TEXT NOT NULL,
  values_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (scope, target_id)
);

CREATE TRIGGER settings_layers_scene_gone AFTER DELETE ON scenes
BEGIN
  DELETE FROM settings_layers WHERE scope = 'scene' AND target_id = OLD.id;
END;

CREATE TRIGGER settings_layers_video_gone AFTER DELETE ON projects
BEGIN
  DELETE FROM settings_layers WHERE scope = 'video' AND target_id = OLD.id;
END;

CREATE TRIGGER settings_layers_project_gone AFTER DELETE ON project_groups
BEGIN
  DELETE FROM settings_layers WHERE scope = 'project' AND target_id = OLD.id;
END;
