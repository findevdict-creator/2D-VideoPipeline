-- A Short can use the look of its long video instead of getting one of its own: that video's
-- bible, its colours and font, and its shared components and characters. 1 while it does.
ALTER TABLE projects ADD COLUMN shares_look INTEGER NOT NULL DEFAULT 0;

-- A shared component a Short took from its long video: the component it is a copy of there,
-- and the version copied. Both null for one built in the video itself.
ALTER TABLE shared_assets ADD COLUMN from_asset_id TEXT;
ALTER TABLE shared_assets ADD COLUMN from_version INTEGER;
