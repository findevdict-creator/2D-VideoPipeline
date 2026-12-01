import fs from "node:fs";
import path from "node:path";
import { slugify } from "../../production.js";
import { dimensions } from "../../render/project.js";
import { newId, nowIso } from "../ids.js";
import { NewProjectSchema, ProjectSettingsSchema, type NewProject, type ProjectSettings, type ProjectStage } from "../model/project.js";
import type { Studio } from "../studio.js";
import { fromRow, fromRows } from "./mapping.js";
import { diffLeaves, deepMerge, readLayer, settingsFor, writeLayer, type Tree } from "./settingsLayers.js";

/** Any part of a tree of settings. */
export type DeepPartial<T> = T extends (infer _U)[] ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

export interface Project {
  id: string;
  slug: string;
  title: string;
  description: string;
  aspect: "16:9" | "9:16" | "1:1";
  width: number;
  height: number;
  fps: number;
  targetDurationSec: number;
  stage: ProjectStage;
  settings: ProjectSettings;
  /** The project this video is grouped under, if any. "Project" there is the person's word: see store/groups.ts. */
  groupId: string | null;
  /** "library" for the hidden row that holds a group's shared assets. */
  kind: "video" | "library";
  /** For a Short planned from another video: that video's id. */
  shortOf: string | null;
  /** For a Short: the angle it was planned around. */
  shortIdea: string;
  /** Set while the video is archived: kept whole, and left out of the lists. */
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Where a project's files live. Database rows store paths relative to `dir`, with forward slashes. */
export function projectPaths(studio: Studio, project: Pick<Project, "slug">) {
  const dir = studio.projectDir(project.slug);
  const at = (...parts: string[]) => path.join(dir, ...parts);
  return {
    dir,
    at,
    /** Turn a stored relative path into a full one. */
    abs: (relative: string) => path.join(dir, ...relative.split("/")),
    rel: (absolute: string) => path.relative(dir, absolute).split(path.sep).join("/"),
    assets: at("assets"),
    shared: at("shared"),
    sharedComponents: at("shared", "components"),
    docs: at("docs"),
    voice: (sceneId: string) => at("voice", sceneId),
    sceneDir: (sceneId: string) => at("scenes", sceneId),
    versionDir: (sceneId: string, version: number) => at("scenes", sceneId, `v${version}`),
    renders: at("renders"),
    exports: at("exports"),
    runs: at("runs"),
    work: at(".work"),
  };
}

export interface NewProjectExtras {
  kind?: Project["kind"];
  shortOf?: string;
  shortIdea?: string;
}

export function createProject(studio: Studio, input: NewProject, extras: NewProjectExtras = {}): Project {
  const data = NewProjectSchema.parse(input);
  const group = data.groupId ? studio.db.get<{ id: string }>("SELECT id FROM project_groups WHERE id = ? OR slug = ?", [data.groupId, data.groupId]) : undefined;
  if (data.groupId && !group) throw new Error(`No project called "${data.groupId}"`);
  const title = data.title ?? titleFrom(data.description);
  const base = slugify(title, 6);
  let slug = base;
  for (let n = 2; studio.db.get("SELECT 1 FROM projects WHERE slug = ?", [slug]) || fs.existsSync(studio.projectDir(slug)); n++) {
    slug = `${base}-${n}`;
  }
  const fps = data.fps ?? studio.config.render.fps;
  const { width, height } = dimensions(data.aspect, studio.config.render.resolution);
  // A new video keeps only what it was given that differs from what it inherits; the rest follows its project and the studio.
  const inherited = settingsFor(studio, { groupId: group?.id });
  const own = diffLeaves((data.settings ?? {}) as Tree, inherited as unknown as Tree);
  const settings = ProjectSettingsSchema.parse(deepMerge(inherited as unknown as Tree, own));
  const id = newId("prj");
  const stamp = nowIso();
  studio.db.run(
    `INSERT INTO projects (id, slug, title, description, aspect, width, height, fps, target_duration_sec, stage, settings_json, group_id, kind, short_of, short_idea, created_at, updated_at)
     VALUES (:id, :slug, :title, :description, :aspect, :width, :height, :fps, :target, 'outline', :settings, :group, :kind, :shortOf, :shortIdea, :stamp, :stamp)`,
    {
      id,
      slug,
      title,
      description: data.description.trim(),
      aspect: data.aspect,
      width,
      height,
      fps,
      target: data.targetDurationSec,
      settings: JSON.stringify(settings),
      group: group?.id ?? null,
      kind: extras.kind ?? "video",
      shortOf: extras.shortOf ?? null,
      shortIdea: extras.shortIdea ?? "",
      stamp,
    },
  );
  writeLayer(studio, "video", id, own);
  const project = getProject(studio, id);
  const p = projectPaths(studio, project);
  for (const dir of [p.assets, p.sharedComponents, p.docs, p.renders, p.runs]) fs.mkdirSync(dir, { recursive: true });
  studio.emit("project.created", { projectId: id });
  return project;
}

export function getProject(studio: Studio, idOrSlug: string): Project {
  const row = studio.db.get<Record<string, unknown>>("SELECT * FROM projects WHERE id = ? OR slug = ?", [idOrSlug, idOrSlug]);
  if (!row) throw new Error(`No project called "${idOrSlug}"`);
  return withSettings(studio, fromRow<Project>(row)!);
}

/** The videos, newest first. The hidden rows that hold shared assets are not videos and are left out, and so are archived videos unless asked for. */
export function listProjects(studio: Studio, opts: { archived?: boolean } = {}): Project[] {
  return fromRows<Project>(studio.db.all(`SELECT * FROM projects WHERE kind = 'video' AND archived_at IS ${opts.archived ? "NOT NULL" : "NULL"} ORDER BY created_at DESC, rowid DESC`)).map((p) => withSettings(studio, p));
}

const busyWith = (studio: Studio, id: string) =>
  studio.db.get<{ n: number }>("SELECT (SELECT COUNT(*) FROM agent_runs WHERE project_id = :p AND status IN ('queued', 'running')) + (SELECT COUNT(*) FROM jobs WHERE project_id = :p AND status IN ('queued', 'running')) AS n", { p: id })!.n;

/** Put a video away, or bring it back. Nothing of it is removed. */
export function archiveProject(studio: Studio, id: string, archived: boolean): Project {
  const project = getProject(studio, id);
  if (project.kind !== "video") throw new Error("Only a video can be archived.");
  if (archived && busyWith(studio, project.id)) throw new Error("Claude or a render is still working on this video. Wait for it to finish, or stop it under Activity, before archiving.");
  studio.db.run("UPDATE projects SET archived_at = ? WHERE id = ?", [archived ? (project.archivedAt ?? nowIso()) : null, project.id]);
  studio.emit("project.updated", { projectId: project.id });
  return getProject(studio, project.id);
}

/** Remove a video for good: its plan, scenes, clips, renders, exports and files. This cannot be undone. */
export function deleteProject(studio: Studio, id: string): void {
  const project = getProject(studio, id);
  if (project.kind !== "video") throw new Error("Only a video can be deleted.");
  if (busyWith(studio, project.id)) throw new Error("Claude or a render is still working on this video. Wait for it to finish, or stop it under Activity, before deleting.");
  studio.db.tx(() => {
    // Shorts planned from it stay, as videos of their own.
    studio.db.run("UPDATE projects SET short_of = NULL WHERE short_of = ?", [project.id]);
    studio.db.run("DELETE FROM projects WHERE id = ?", [project.id]);
  });
  fs.rmSync(studio.projectDir(project.slug), { recursive: true, force: true });
  studio.emit("project.deleted", { targetId: project.id });
}

export function updateProject(
  studio: Studio,
  id: string,
  patch: { title?: string; description?: string; stage?: ProjectStage; targetDurationSec?: number; settings?: DeepPartial<ProjectSettings> },
): Project {
  const current = getProject(studio, id);
  let settings = current.settings;
  if (patch.settings) {
    // What the patch changes is kept at the video's own level; values it leaves as they are stay inherited.
    const changed = diffLeaves(patch.settings as Tree, current.settings as unknown as Tree);
    settings = ProjectSettingsSchema.parse(deepMerge(current.settings as unknown as Tree, changed));
    writeLayer(studio, "video", current.id, deepMerge(readLayer(studio, "video", current.id), changed));
  }
  studio.db.run(
    `UPDATE projects SET title = :title, description = :description, stage = :stage, target_duration_sec = :target,
       settings_json = :settings, updated_at = :stamp WHERE id = :id`,
    {
      id: current.id,
      title: patch.title ?? current.title,
      description: patch.description ?? current.description,
      stage: patch.stage ?? current.stage,
      target: patch.targetDurationSec ?? current.targetDurationSec,
      settings: JSON.stringify(settings),
      stamp: nowIso(),
    },
  );
  studio.emit("project.updated", { projectId: current.id });
  return getProject(studio, current.id);
}

/**
 * A video's settings as they apply: its own on top of its project's and the studio's. The
 * copy stored on the row is from before settings had levels and is only read to migrate.
 */
function withSettings(studio: Studio, project: Project): Project {
  return { ...project, settings: settingsFor(studio, { groupId: project.groupId, projectId: project.id }) };
}

function titleFrom(description: string): string {
  const firstLine = description.trim().split(/\r?\n/)[0]!.replace(/[.!?]+$/, "");
  const words = firstLine.split(/\s+/).slice(0, 8).join(" ");
  return words.length > 80 ? words.slice(0, 80) : words;
}
