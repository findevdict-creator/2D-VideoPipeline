-- A video can mix film styles: a chapter may be made in a style of its own, and a scene may
-- override its chapter's. Null follows the level above, so every video made before this is
-- made in its one style as before.
ALTER TABLE chapters ADD COLUMN film_style TEXT;
-- What kind of part the chapter is, in a word or two ("Maths", "History"), as Claude tagged it
-- when it suggested the chapter's style. Shown beside the style so the person can confirm it.
ALTER TABLE chapters ADD COLUMN style_tag TEXT;
ALTER TABLE scenes ADD COLUMN film_style TEXT;
