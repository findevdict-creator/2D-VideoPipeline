-- The backlog: every video the person means to make, listed before any of it is written.
-- A backlog entry is a video that has not started, so it already has its own assets,
-- settings and research, and starting it copies nothing.

-- What the person noted about the video: its angle, its hook, who it is for.
ALTER TABLE projects ADD COLUMN notes TEXT NOT NULL DEFAULT '';
-- When the person wants it out, as YYYY-MM-DD. Null when no date is set.
ALTER TABLE projects ADD COLUMN target_date TEXT;
-- 'idea' for a video that is only a thought so far, 'ready' for one that can be started.
-- It only matters until the outline is started: after that the stage says where the video stands.
ALTER TABLE projects ADD COLUMN plan_status TEXT NOT NULL DEFAULT 'ready';
-- Where the video stands in the backlog, lowest first. Null for videos never placed, which follow the placed ones, oldest first.
ALTER TABLE projects ADD COLUMN plan_order REAL;
