-- A shared part of kind "model" is a 3D asset Claude builds in Blender. Its versions are
-- Python files (asset.py); what scenes load is the project asset made from the newest one,
-- a .blend file with a .glb copy. This is that asset: the same id through every version.
ALTER TABLE shared_assets ADD COLUMN asset_id TEXT;
-- What a scene asks for: a shared component, or a 3D model to be built.
ALTER TABLE shared_asset_requests ADD COLUMN kind TEXT NOT NULL DEFAULT 'component';
