-- A channel holds projects, and a project holds videos. A channel has assets of its own,
-- such as its logo, and may name an intro and an outro that open and close its videos.
CREATE TABLE channels (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  -- Assets of the channel's library (a hidden row of kind 'channel' in projects): the
  -- picture or clip that opens every video, and the one that closes it. Null for none.
  intro_asset_id TEXT,
  outro_asset_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Every project is in a channel. Projects made before channels go into the first one.
ALTER TABLE project_groups ADD COLUMN channel_id TEXT REFERENCES channels(id);
-- For the hidden row that holds a channel's assets: the channel.
ALTER TABLE projects ADD COLUMN channel_id TEXT REFERENCES channels(id) ON DELETE CASCADE;
CREATE INDEX project_groups_by_channel ON project_groups(channel_id);

INSERT INTO channels (id, slug, name, description, created_at, updated_at)
  VALUES ('chn_default', 'my-channel', 'My channel', '', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
UPDATE project_groups SET channel_id = 'chn_default' WHERE channel_id IS NULL;

CREATE TRIGGER settings_layers_channel_gone AFTER DELETE ON channels
BEGIN
  DELETE FROM settings_layers WHERE scope = 'channel' AND target_id = OLD.id;
END;
