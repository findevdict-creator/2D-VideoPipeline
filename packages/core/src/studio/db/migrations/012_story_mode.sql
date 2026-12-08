-- A video is an explainer, made the way the studio always made videos, or a story: a
-- cartoon staged from the person's Grease Pencil drawings, with a cast, a screenplay and
-- shots. The mode is chosen when the video is created and decides how each stage is
-- written and what the page calls it. Every video from before this is an explainer.
ALTER TABLE projects ADD COLUMN mode TEXT NOT NULL DEFAULT 'explainer';
