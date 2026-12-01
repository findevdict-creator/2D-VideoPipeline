#!/usr/bin/env node
// Sets up Blender for scenes of type "blender":
// finds Python 3.13, creates .venv-blender/, installs Blender as the Python module "bpy",
// says which graphics cards it can render on, and renders a test frame.
//
//   npm run setup:blender
//   npm run setup:blender -- --python "C:\Python313\python.exe"
//
// The Blender application is not needed. The download is 250 to 450 MB.

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const windows = process.platform === "win32";
const venv = path.join(root, ".venv-blender");
const venvPython = windows ? path.join(venv, "Scripts", "python.exe") : path.join(venv, "bin", "python");
const blenderDir = path.join(root, "python", "blender");
const runner = path.join(blenderDir, "studio_blender.py");

function fail(message) {
  console.error(`\nSetup failed: ${message}`);
  process.exit(1);
}

function run(cmd, args, onFail) {
  console.log(`> ${[cmd, ...args].join(" ")}`);
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: root });
  if (r.status !== 0) fail(onFail ?? `Command failed: ${cmd} ${args.join(" ")}`);
}

function pythonVersion(cmd, args) {
  const r = spawnSync(cmd, [...args, "-c", "import sys; print('%d.%d' % sys.version_info[:2])"], { encoding: "utf8" });
  if (r.status !== 0 || !r.stdout) return undefined;
  const [major, minor] = r.stdout.trim().split(".").map(Number);
  return { major, minor, text: r.stdout.trim() };
}

function findPython() {
  const flag = process.argv.indexOf("--python");
  const candidates = flag > 0 ? [[process.argv[flag + 1], []]] : windows ? [["py", ["-3.13"]], ["python", []], ["python3", []]] : [["python3.13", []], ["python3", []], ["python", []]];
  const tried = [];
  for (const [cmd, args] of candidates) {
    const v = pythonVersion(cmd, args);
    if (!v) continue;
    tried.push(`${[cmd, ...args].join(" ")} (${v.text})`);
    if (v.major === 3 && v.minor === 13) return { cmd, args, version: v.text };
  }
  fail(
    `Blender's Python module needs exactly Python 3.13. ` +
      (tried.length ? `Found only: ${tried.join(", ")}. ` : "No Python found. ") +
      `Install Python 3.13 from https://www.python.org/downloads/ and run this again, or pass --python <path-to-python-3.13>.`,
  );
}

/** Ask the studio's Blender runner one thing. Blender may stop outright, which counts as "no". */
function ask(job, cwd = root) {
  const r = spawnSync(venvPython, [runner], { input: JSON.stringify(job), encoding: "utf8", cwd, stdio: ["pipe", "pipe", "pipe"], timeout: 600_000 });
  const line = (r.stdout ?? "").split(/\r?\n/).reverse().find((l) => l.startsWith("STUDIO_RESULT "));
  try {
    return JSON.parse(line.slice("STUDIO_RESULT ".length));
  } catch {
    return undefined;
  }
}

const platform = `${process.platform} ${process.arch}`;
if (!["win32 x64", "win32 arm64", "linux x64", "darwin arm64"].includes(platform)) {
  fail(`Blender's Python module is not published for this kind of computer (${platform}). It exists for Windows, Linux on Intel or AMD processors, and Macs with Apple silicon. 3D scenes keep working with three.js.`);
}

if (existsSync(venvPython) && pythonVersion(venvPython, [])) {
  console.log(`Using existing environment in ${venv}`);
} else {
  const py = findPython();
  console.log(`Using Python ${py.version}: ${[py.cmd, ...py.args].join(" ")}`);
  run(py.cmd, [...py.args, "-m", "venv", venv]);
}

run(venvPython, ["-m", "pip", "install", "--upgrade", "pip"]);
console.log("\nDownloading Blender as a Python module. This is 250 to 450 MB and can take a few minutes.");
run(venvPython, ["-m", "pip", "install", "-r", path.join(blenderDir, "requirements.txt")], "Blender's Python module could not be installed (see the messages above).");

const probe = ask({ mode: "probe" });
if (!probe?.ok) fail(`Blender was installed but does not start: ${probe?.why ?? "no answer"}`);
console.log(`\nBlender ${probe.blender} is installed.`);
if (probe.cards.length) console.log(`Cycles can render on: ${probe.cards.map((c) => `${c.name} (${c.kind})`).join(", ")}.`);
else console.log("Blender found no graphics card it can render on, so Cycles uses the processor. That works, and is slow.");

console.log("\nChecking whether Eevee can draw here...");
const eevee = Boolean(ask({ mode: "probe-eevee" })?.ok);
console.log(eevee ? "Eevee works." : "Eevee cannot draw on this computer (it needs a graphics card with working drivers). Scenes set to Eevee are rendered with Cycles instead.");

console.log("\nRendering a test frame...");
const work = mkdtempSync(path.join(os.tmpdir(), "blender-setup-"));
const dataFile = path.join(work, "data.json");
writeFileSync(
  dataFile,
  JSON.stringify({
    title: "Setup test",
    narration: "",
    fps: 30,
    width: 1920,
    height: 1080,
    durationSec: 6,
    durationInFrames: 180,
    captionSafeArea: 0,
    style: { palette: { background: "#0F172A", surface: "#1E293B", primary: "#38BDF8", secondary: "#A78BFA", accent: "#FBBF24", text: "#F8FAFC" }, fontFamily: "Inter" },
    cues: [
      { id: "planet", startFrame: 10, endFrame: 20 },
      { id: "satellite", startFrame: 60, endFrame: 75 },
      { id: "orbit", startFrame: 110, endFrame: 125 },
    ],
    assets: {},
  }),
);
const settings = { engine: eevee ? "eevee" : "cycles", samples: eevee ? 32 : 24, denoise: true, device: "auto", textureLimit: "2048", tileSize: 1024, maxBounces: 6, colour: "standard" };
const result = ask({ mode: "render", source: path.join(blenderDir, "example_scene.py"), data: dataFile, outDir: work, width: 960, height: 540, frames: [150], settings }, work);
const output = path.join(venv, "setup-test.png");
if (result?.ok) copyFileSync(path.join(work, "f00150.png"), output);
rmSync(work, { recursive: true, force: true });
if (!result?.ok) fail(`Blender is installed but the test frame failed:\n${(result?.problems ?? ["no answer"]).join("\n")}`);

console.log(`\nDone. Blender works: the test frame was rendered with ${result.with} in ${result.seconds}s. Look at it: ${output}`);
console.log("\nTo use it, open Studio settings in the studio and choose Blender Eevee or Blender Cycles as the 3D engine: for the whole studio, one project, one video or one scene.");
console.log("If the studio is open, press \"Check again\" on that page, or start it again.");
