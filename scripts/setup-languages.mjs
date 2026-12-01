#!/usr/bin/env node
// Adds Japanese and Chinese to the Kokoro environment that `npm run setup:voice` made.
// Hindi, Spanish, French, Italian and Portuguese need nothing beyond that setup: Kokoro reads
// them with espeak-ng, which it already brings. Japanese and Chinese each need their own
// reader for turning writing into sounds (Japanese also downloads a dictionary, about 500 MB).
//
//   npm run setup:languages            both
//   npm run setup:languages -- ja      only Japanese
//   npm run setup:languages -- zh      only Chinese

import { existsSync, fail, path, pythonVersion, root, run, venvPython } from "./voice-env.mjs";

const python = venvPython(".venv-voice");
if (!existsSync(python)) fail("Kokoro is not set up yet. Run this first: npm run setup:voice");
if (!pythonVersion(python)) fail("The voice environment's Python does not start. Run: npm run setup:voice");

const asked = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const wanted = asked.length ? asked : ["ja", "zh"];
const unknown = wanted.filter((w) => w !== "ja" && w !== "zh");
if (unknown.length) fail(`Only ja (Japanese) and zh (Chinese) need this setup. Not known here: ${unknown.join(", ")}`);

run(python, ["-m", "pip", "install", "-r", path.join(root, "python", "kokoro", `requirements-${wanted.includes("ja") && wanted.includes("zh") ? "languages" : wanted[0]}.txt`)]);
if (wanted.includes("ja")) run(python, ["-m", "unidic", "download"]);

console.log(`\nDone. ${wanted.map((w) => (w === "ja" ? "Japanese" : "Chinese")).join(" and ")} can now be chosen under Settings → Languages.`);
