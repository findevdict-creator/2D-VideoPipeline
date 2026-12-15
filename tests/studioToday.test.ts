import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "../packages/server/src/server.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

test("Today lists each video and Short with what it needs next and the page that does it", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(server.url + url, { method, headers: { "x-studio": "1", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    assert.equal(res.status, 200, `${method} ${url}`);
    return (await res.json()) as any;
  };
  try {
    // Made without starting: waits for its files and a first start, so it is nobody's turn yet.
    const later = await call("POST", "/api/projects", { description: "Why the sky is blue, for curious children.", targetDurationSec: 120, aspect: "16:9", start: false });
    const { slug, shorts } = await call("POST", "/api/projects", { description: "How noise-cancelling headphones erase sound with more sound.", targetDurationSec: 120, aspect: "16:9", shorts: { count: 1, lengthSec: 45 } });
    await o.idle();

    let today = (await call("GET", "/api/today")).videos as any[];
    const of = (s: string) => today.find((v) => v.slug === s)!;
    assert.equal(today.length, 3, "the two videos and the Short");
    assert.deepEqual([of(slug).state, of(slug).what, of(slug).page], ["yours", "Outline ready to read", "outline"]);
    assert.equal(of(later.slug).state, "idle");
    assert.equal(of(shorts[0]).shortOf.slug, slug, "a Short names the video it lives in");
    assert.ok(of(slug).channelId, "every video belongs to a channel");

    // Once approved, the next stage is written and handed back.
    await call("POST", `/api/projects/${slug}/stage/approve`, {});
    await o.idle();
    today = (await call("GET", "/api/today")).videos;
    assert.equal(of(slug).state, "yours");
    assert.notEqual(of(slug).page, "outline", "it leads to the page of the stage after the outline");
    assert.match(of(slug).what, /ready to (read|look at)$/);
  } finally {
    await server.close();
  }
});
