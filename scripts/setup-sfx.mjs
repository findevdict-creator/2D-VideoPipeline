#!/usr/bin/env node
// Sets up a model that makes sound effects from words on this machine, in its own
// environment (.venv-sfx). The studio works without it: sounds a scene describes are then
// taken from Freesound when there is a key, or left out.
//
//   npm run setup:sfx                                # Stable Audio Open
//   npm run setup:sfx -- --engine mmaudio            # MMAudio, which can also watch the picture
//   npm run setup:sfx -- --hf-token hf_xxx           # sign in to Hugging Face, which Stable Audio Open's download needs
//   npm run setup:sfx -- --cpu                       # no NVIDIA card: works, slowly
//   npm run setup:sfx -- --python "C:\Python311\python.exe"
//
// Licences, which is why Stable Audio Open is the default:
//   Stable Audio Open  Stability AI Community License. Free, also for videos that earn money,
//                      while your yearly revenue is under one million US dollars.
//   MMAudio            The code is MIT, the model weights are CC-BY-NC 4.0: its sounds are
//                      for videos that do not earn money.
//
// The download is large: PyTorch and 3 to 6 GB of model files.

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { existsSync, fail, findPython, flag, path, pythonVersion, root, run, venvPython } from "./voice-env.mjs";

const ENGINES = { "stable-audio": "Stable Audio Open", mmaudio: "MMAudio" };

function configured() {
  try {
    return JSON.parse(readFileSync(path.join(root, process.env.PIPELINE_CONFIG ?? "pipeline.config.json"), "utf8"))?.studio?.sounds ?? {};
  } catch {
    return {};
  }
}
const config = configured();
const engine = flag("--engine") ?? (config.engine in ENGINES ? config.engine : "stable-audio");
if (!(engine in ENGINES)) fail(`There is no sound model called "${engine}". Use --engine stable-audio or --engine mmaudio.`);
const name = ENGINES[engine];
const cpu = process.argv.includes("--cpu");

const venv = path.join(root, ".venv-sfx");
const python = venvPython(".venv-sfx");
if (existsSync(python) && pythonVersion(python)) {
  console.log(`Using existing environment in ${venv}`);
} else {
  const py = findPython([11, 12, 10], name);
  console.log(`Using Python ${py.version}: ${[py.cmd, ...py.args].join(" ")}`);
  run(py.cmd, [...py.args, "-m", "venv", venv]);
}

run(python, ["-m", "pip", "install", "--upgrade", "pip"]);
// PyTorch first, in the build that fits the machine. Apple's default build already uses its own graphics.
if (process.platform !== "darwin") {
  const index = `https://download.pytorch.org/whl/${cpu ? "cpu" : "cu124"}`;
  const ok = run(python, ["-m", "pip", "install", "torch", "torchvision", "torchaudio", "--index-url", index], { optional: true });
  if (!ok) fail(cpu ? "PyTorch could not be installed." : "The NVIDIA build of PyTorch could not be installed. Run it again with --cpu to use the processor instead, which is slow but works.");
}

if (engine === "stable-audio") {
  run(python, ["-m", "pip", "install", "-r", path.join(root, "python", "sfx", "requirements-stable-audio.txt")]);
  const token = flag("--hf-token") ?? process.env.HF_TOKEN;
  if (token) {
    const r = spawnSync(python, ["-c", "import os; from huggingface_hub import login; login(token=os.environ['STUDIO_HF_TOKEN'])"], { stdio: "inherit", env: { ...process.env, STUDIO_HF_TOKEN: token } });
    if (r.status !== 0) fail("Hugging Face did not accept the token. Make a new one at https://huggingface.co/settings/tokens (type: Read) and pass it with --hf-token.");
  }
} else {
  const dir = path.join(root, ".mmaudio");
  if (existsSync(path.join(dir, "mmaudio"))) {
    run("git", ["-C", dir, "pull", "--ff-only"], { optional: true });
  } else {
    run("git", ["clone", "--depth", "1", "https://github.com/hkchengrex/MMAudio.git", dir]);
  }
  run(python, ["-m", "pip", "install", "-e", dir]);
  run(python, ["-m", "pip", "install", "soundfile>=0.12"]);
}

console.log(`\nDownloading ${name}'s model files and making a test sound (this takes a while the first time)...`);
const outDir = path.join(root, "voice-auditions");
mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `sfx-test-${engine}.wav`);
const job = {
  engine,
  fullPrecision: Boolean(config.fullPrecision),
  negativePrompt: "music, speech, voice",
  stableAudio: config.stableAudio ?? {},
  mmaudio: { ...(config.mmaudio ?? {}), dir: path.join(root, ".mmaudio") },
  items: [{ id: "test", prompt: "jet airliner passing overhead, distant roar", durationSec: 5, seed: 7, outFile }],
};
const made = spawnSync(python, [path.join(root, "python", "sfx", "sfx_generate.py")], { input: JSON.stringify(job), encoding: "utf8", stdio: ["pipe", "pipe", "inherit"], cwd: root });
if (made.status === 3) {
  fail(
    "Stable Audio Open asks you to accept its licence once before its files can be downloaded:\n" +
      "  1. Make a free account at https://huggingface.co and open https://huggingface.co/stabilityai/stable-audio-open-1.0\n" +
      "  2. Press the button there to agree to the licence.\n" +
      "  3. Make a token at https://huggingface.co/settings/tokens (type: Read).\n" +
      "  4. Run: npm run setup:sfx -- --hf-token <your token>",
  );
}
let error = made.status === 0 ? undefined : "see the messages above";
try {
  if (made.status === 0) error = JSON.parse(made.stdout.trim().split(/\r?\n/).at(-1)).items[0].error;
} catch {
  error = "the model's answer could not be read";
}
if (error || !existsSync(outFile)) fail(`${name} is installed but the test sound failed: ${error ?? "no file was written"}`);

// The studio reads this to know which models work here, without starting Python.
const marker = path.join(venv, "studio-sfx.json");
let engines = [];
try {
  engines = JSON.parse(readFileSync(marker, "utf8")).engines ?? [];
} catch {
  // The first model.
}
writeFileSync(marker, JSON.stringify({ engines: [...new Set([...engines, engine])], gpu: !cpu, at: new Date().toISOString() }, null, 2));

console.log(`\nDone. ${name} works. Listen to the test sound, an airliner passing overhead:\n  ${outFile}`);
if (engine === "mmaudio") console.log("\nMMAudio's model weights are CC-BY-NC 4.0: use its sounds only in videos that do not earn money.");
if ((config.engine ?? "stable-audio") !== engine) {
  console.log(`\nTo have the studio use it, put this in pipeline.config.json:\n  "studio": { "sounds": { "engine": "${engine}" } }`);
}
console.log("Restart the studio. Scenes can then ask for a sound in words, and your own script can carry them as [Sound: ...] lines.");
