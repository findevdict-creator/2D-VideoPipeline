import fs from "node:fs";
import path from "node:path";
import type { PipelineConfig } from "../config.js";

/** Finds the Chrome to render with, downloading it when there is none, and returns its path. */
export type FindBrowser = () => Promise<string | null>;

export const remotionBrowser: FindBrowser = async () => {
  const { ensureBrowser } = await import("@remotion/renderer");
  const status = await ensureBrowser({ logLevel: "error" });
  return "path" in status ? status.path : null;
};

const found = new WeakMap<PipelineConfig, Promise<string | null>>();

/**
 * The one Chrome every render of this studio uses, written into the config so that it is
 * handed to each Claude run's tools as REMOTION_BROWSER_EXECUTABLE.
 *
 * Without a path, Remotion downloads its own Chrome into a folder it picks from where the
 * process was started: node_modules/.remotion beside the nearest package.json, or .remotion
 * in the starting folder when there is none above it. A run's tools start in that run's
 * folder inside the workspace, so each scene would download its own copy, about 300 MB each.
 * Asking once from the studio's own process and passing the answer on keeps it to one.
 */
export function sharedBrowser(config: PipelineConfig, find: FindBrowser = remotionBrowser): Promise<string | null> {
  if (config.render.browserExecutable) return Promise.resolve(config.render.browserExecutable);
  let pending = found.get(config);
  if (!pending) {
    pending = find().then(
      (file) => {
        if (file && !config.render.browserExecutable) config.render.browserExecutable = file;
        return config.render.browserExecutable || null;
      },
      () => {
        // Offline, or the download broke. Rendering falls back to what Remotion does by itself, and the next run asks again.
        found.delete(config);
        return null;
      },
    );
    found.set(config, pending);
  }
  return pending;
}

const subfolders = (dir: string) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(dir, e.name));
  } catch {
    return [];
  }
};

const inside = (file: string, dir: string) => {
  const rel = path.relative(dir, path.resolve(file));
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
};

/**
 * Delete the Chrome copies that earlier versions left in the folders of runs:
 * projects/<video>/scenes/<scene>/.remotion and projects/<video>/.work/agents/<agent>/.remotion.
 * They hold nothing but the download. A copy that holds the Chrome in use is kept.
 */
export function removeStrayBrowsers(workspaceDir: string, browserExecutable = ""): string[] {
  const removed: string[] = [];
  for (const project of subfolders(path.join(workspaceDir, "projects"))) {
    const runFolders = [...subfolders(path.join(project, "scenes")), ...subfolders(path.join(project, ".work", "agents"))];
    for (const folder of runFolders) {
      const stray = path.join(folder, ".remotion");
      if (!fs.existsSync(stray)) continue;
      if (browserExecutable && inside(browserExecutable, stray)) continue;
      try {
        fs.rmSync(stray, { recursive: true, force: true });
        removed.push(stray);
      } catch {
        // In use by a render that is still going. The next start removes it.
      }
    }
  }
  return removed;
}
