import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../packages/core/src/config.js";
import { removeStrayBrowsers, sharedBrowser } from "../packages/core/src/render/browser.js";
import { mcpConfig } from "../packages/core/src/studio/runs/runner.js";
import { Studio } from "../packages/core/src/studio/studio.js";
import type { AgentRun } from "../packages/core/src/studio/store/runs.js";

const config = (browserExecutable = "") => loadConfig({ runner: "mock", render: { browserExecutable } });

test("Chrome is looked for once, and every run's tools are told where it is", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "studio-browser-"));
  const studio = new Studio(config(), dir);
  let asked = 0;
  const find = async () => {
    asked += 1;
    return "/opt/chrome/chrome-headless-shell";
  };

  const [first, second] = await Promise.all([sharedBrowser(studio.config, find), sharedBrowser(studio.config, find)]);
  assert.equal(first, "/opt/chrome/chrome-headless-shell");
  assert.equal(second, first);
  assert.equal(await sharedBrowser(studio.config, find), first);
  assert.equal(asked, 1);

  const run = { id: "run_1", projectId: "p_1" } as AgentRun;
  assert.equal(mcpConfig(studio, run).mcpServers.studio.env.REMOTION_BROWSER_EXECUTABLE, "/opt/chrome/chrome-headless-shell");
});

test("a Chrome named in the settings is used as it is", async () => {
  const c = config("/usr/bin/chromium");
  assert.equal(await sharedBrowser(c, async () => assert.fail("nothing should be downloaded")), "/usr/bin/chromium");
});

test("a failed download leaves rendering as it was, and the next run asks again", async () => {
  const c = config();
  assert.equal(await sharedBrowser(c, async () => Promise.reject(new Error("offline"))), null);
  assert.equal(c.render.browserExecutable, "");
  assert.equal(await sharedBrowser(c, async () => "/opt/chrome"), "/opt/chrome");
});

test("the copies of Chrome left in the folders of runs are removed, and nothing else", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "studio-browser-"));
  const project = path.join(dir, "projects", "a-video");
  const shell = (folder: string) => path.join(folder, ".remotion", "chrome-headless-shell", "win64", "chrome-headless-shell.exe");
  const sceneA = path.join(project, "scenes", "sc_a");
  const sceneB = path.join(project, "scenes", "sc_b");
  const agent = path.join(project, ".work", "agents", "foundation");
  for (const folder of [sceneA, sceneB, agent]) {
    await fs.mkdir(path.dirname(shell(folder)), { recursive: true });
    await fs.writeFile(shell(folder), "chrome");
  }
  await fs.mkdir(path.join(sceneA, "v1"), { recursive: true });
  await fs.writeFile(path.join(sceneA, "v1", "Scene.tsx"), "export const Scene = () => null;");

  // The Chrome in use is one of the copies: that one stays.
  const removed = removeStrayBrowsers(dir, shell(sceneB));
  assert.deepEqual(removed.sort(), [path.join(agent, ".remotion"), path.join(sceneA, ".remotion")].sort());
  await assert.rejects(fs.stat(path.join(sceneA, ".remotion")));
  await assert.rejects(fs.stat(path.join(agent, ".remotion")));
  await fs.stat(shell(sceneB));
  await fs.stat(path.join(sceneA, "v1", "Scene.tsx"));
  assert.deepEqual(removeStrayBrowsers(path.join(dir, "missing")), []);
});
