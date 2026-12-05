-- A video whose scenes are not built yet can go back to its outline. While the outline is
-- reopened this holds where the video stood, so "keep it as it was" can put it back:
-- {"from": the stage it was at, "at": when it was reopened, "held": whether it was on hold
-- Short first, "outlineId": the outline that was approved then}. Null for every other video.
ALTER TABLE projects ADD COLUMN reopened_json TEXT;
