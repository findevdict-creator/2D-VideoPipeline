import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * One graphics card, shared by everything the studio starts on it.
 *
 * A sound model fills most of an 8 GB card by itself, so it must not run while Blender
 * renders or a voice is being cloned, and they must not start while it runs. Renders and
 * voices have always run side by side and still do: they take the gate as "shared". The
 * sound model takes it as "alone": it waits until nothing else holds the gate, and
 * everything else waits until it has finished and its process, with its memory, is gone.
 * Once it is waiting, work that arrives later queues up behind it, so a row of renders
 * cannot keep it out: it waits for the renders that are running, takes its minute, and
 * the rest carry on.
 *
 * The studio is several processes (the page's server, and one for every Claude run), so
 * the gate is kept as files in the machine's temporary folder: one file per holder, with
 * the process that made it. A holder whose process is gone is forgotten.
 */
export type GpuUse = "shared" | "alone";

export interface GateOptions {
  /** What is asking, for the message while it waits: "Blender", "the sound model". */
  who: string;
  /** How long to wait for the card before going ahead anyway, or giving up. */
  waitSec?: number;
  /** "run" goes ahead when the wait is over, which is what a render does. "skip" gives the card up, and the job is not run. */
  whenBusy?: "run" | "skip";
  log?: (message: string) => void;
  /** Where the gate's files are kept. For tests. */
  dir?: string;
}

/** Thrown by a "skip" job that never got the card. */
export class GpuBusy extends Error {}

const defaultDir = () => process.env.STUDIO_GPU_GATE_DIR || path.join(os.tmpdir(), "studio-gpu-gate");
/** A holder older than this is taken for a crash that left its file behind, whatever its process number says. */
const STALE_MS = 6 * 60 * 60 * 1000;
let counter = 0;

interface Holder {
  file: string;
  use: GpuUse;
  who: string;
  /** When it arrived at the gate. */
  at: number;
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // No permission to signal it still means it is there.
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Who holds the gate now, apart from `own`. Files left by a process that is gone are removed on the way. */
export function gpuHolders(dir = defaultDir(), own?: string): Holder[] {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const holders: Holder[] = [];
  for (const name of names) {
    const file = path.join(dir, name);
    if (file === own || !name.endsWith(".json")) continue;
    try {
      const held = JSON.parse(fs.readFileSync(file, "utf8")) as { pid: number; use: GpuUse; who: string; at: number };
      if (!alive(held.pid) || Date.now() - held.at > STALE_MS) fs.rmSync(file, { force: true });
      else holders.push({ file, use: held.use, who: held.who, at: held.at });
    } catch {
      // Half written by another process this instant, or already gone. It is looked at again on the next round.
    }
  }
  return holders;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Run `job` with the graphics card: side by side with other "shared" work, or with nothing
 * else on it when `use` is "alone".
 */
export async function withGpu<T>(use: GpuUse, opts: GateOptions, job: () => Promise<T>): Promise<T> {
  const dir = opts.dir ?? defaultDir();
  const waitMs = (opts.waitSec ?? 600) * 1000;
  const file = path.join(dir, `${process.pid}-${++counter}.json`);
  const started = Date.now();
  let said = false;
  fs.mkdirSync(dir, { recursive: true });
  const arrived = Date.now();
  const put = () => fs.writeFileSync(file, JSON.stringify({ pid: process.pid, use, who: opts.who, at: arrived }));
  // Put the name down first, then look who else is there: of two that arrive together, at least one sees the other.
  put();
  for (;;) {
    const others = gpuHolders(dir, file);
    // Shared work waits for anything that wants the card alone, running or still waiting. What wants it
    // alone waits for all shared work, and for whoever wanted it alone first.
    const inTheWay = use === "shared" ? others.filter((o) => o.use === "alone") : others.filter((o) => o.use === "shared" || o.at < arrived || (o.at === arrived && o.file < file));
    if (!inTheWay.length) break;
    if (Date.now() - started >= waitMs) {
      if (opts.whenBusy === "skip") {
        fs.rmSync(file, { force: true });
        throw new GpuBusy(`The graphics card was busy with ${inTheWay[0]!.who} for more than ${Math.round(waitMs / 60000)} minutes.`);
      }
      opts.log?.(`The graphics card is still busy with ${inTheWay[0]!.who}. Going ahead anyway.`);
      break;
    }
    // Shared work steps back while it waits, so the one that wants the card alone sees it free. That one keeps its place.
    if (use === "shared") fs.rmSync(file, { force: true });
    if (!said) {
      said = true;
      opts.log?.(`Waiting for the graphics card: ${inTheWay[0]!.who} ${inTheWay[0]!.use === "alone" ? "needs it to itself" : "is using it"}.`);
    }
    await sleep(300 + Math.random() * 400);
    if (use === "shared") put();
  }
  try {
    return await job();
  } finally {
    fs.rmSync(file, { force: true });
  }
}
