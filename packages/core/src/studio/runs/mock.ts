import fs from "node:fs";
import { DRAWING_EXAMPLE } from "../../paths.js";
import { castOfTarget } from "../castDraw.js";
import { getProject } from "../store/projects.js";
import { listShared } from "../store/shared.js";
import { listChapters } from "../store/chapters.js";
import type { Studio } from "../studio.js";
import { screenplayLines } from "../script.js";
import { callTool, type ToolContext } from "../tools/index.js";
import type { StudioRunner, StudioRunRequest, StudioRunResult } from "./runner.js";

/** Sentences with few words in common, so the sample chapters do not repeat one another. */
const OWN_LINES = [
  "Picture a lighthouse sweeping its beam across dark water every night.",
  "Bakers knead dough until gluten strands stretch like elastic threads.",
  "Mountain climbers ration oxygen carefully above eight thousand metres.",
  "Honeybees dance in figure eights to share flower locations.",
  "Old sailors read weather from cloud shapes before barometers existed.",
  "Glaciers carve valleys slowly, grinding bedrock into fine pale flour.",
  "Violin makers tap spruce boards, listening for a bright ringing tone.",
  "Desert foxes hunt at dusk, when sand finally cools enough.",
  "Printers once set metal letters backwards, line after patient line.",
  "Coral polyps build limestone reefs grain upon tiny grain.",
  "Telegraph clerks tapped dots and dashes along copper wires overnight.",
  "Chess engines prune millions of losing branches each second.",
  "Potters centre wet clay with steady palms on spinning wheels.",
  "Migrating geese trade the lead position to save energy.",
  "Astronomers stack hundreds of faint exposures to reveal galaxies.",
  "Blacksmiths judge temperature by colour glowing in the forge.",
  "River deltas fan outward wherever currents drop their silt.",
  "Librarians shelve returned books using decimal numbers on spines.",
  "Surfers wait beyond breakers, watching swells rise far offshore.",
  "Weavers pass shuttles through warp threads thousands of times daily.",
  "Volcanic ash fertilises farmland decades after an eruption ends.",
  "Cartographers once left unexplored regions blank on parchment maps.",
  "Owls fly silently thanks to soft fringed feather edges.",
  "Engineers test bridges with loaded trucks parked across every span.",
  "Tea pickers pluck only two leaves plus a bud.",
  "Divers equalise ear pressure every few metres going down.",
  "Clockmakers poise balance wheels using screws smaller than seeds.",
  "Salmon smell their home stream across open ocean distances.",
  "Typesetters called capital letters upper case after wooden drawers.",
  "Snowflakes grow six arms because water molecules bond hexagonally.",
  "Jugglers watch the peak of each arc, never their hands.",
  "Miners carried canaries underground as living gas alarms.",
  "Orchards need winter chill hours before blossoms open properly.",
  "Radio operators bounce shortwave signals off the ionosphere nightly.",
  "Sculptors rough out marble with point chisels before rasping.",
  "Tide pools shelter anemones, limpets, crabs and darting gobies.",
];

/** What the sample narrator says in one chapter, a line for each scene. Each chapter says something of its own, as a real one does: a list that repeats another chapter is refused. */
function sampleLines(description: string, position: number, scenes: number): string[] {
  const own = (part: number) => OWN_LINES[((position - 1) * 3 + part) % OWN_LINES.length]!;
  return [
    `Here is a question worth asking. ${sentence(description)} ${own(0)}`,
    `The answer is simpler than it looks. One signal leaves, one signal arrives, and the gap between them tells the story. ${own(1)}`,
    ...Array.from({ length: Math.max(0, scenes - 2) }, (_, i) => `Step ${i + 1} follows from the last one. The same signal, seen from a slightly different side, explains a little more. ${OWN_LINES[(position * 7 + i * 5 + 2) % OWN_LINES.length]!}`),
  ];
}

/**
 * Stands in for Claude: makes a small, fixed video plan by calling the same tools a real
 * run calls. For trying the whole flow, and for tests, without using your Claude plan.
 */
export class MockStudioRunner implements StudioRunner {
  readonly kind = "mock";
  /** Every tool call made, for tests. */
  readonly calls: { runId: string; tool: string; ok: boolean }[] = [];
  /** Render stills the way a real run does. Left unset, it follows whether the studio has a browser to render with. */
  stills?: boolean;
  /** Milliseconds each run takes, so tests can see runs overlap. */
  delayMs = 0;
  /** Scenes written for each chapter. Raise it to try a long video. */
  scenesPerChapter = 2;
  /** Put sound effects on the cues of every scene. */
  sfx = true;
  /** Give the video a recurring character. Left unset, it follows whether the description asks for one. */
  character?: boolean;
  /** Name a 3D model in the script, to be built in Blender. Left unset, it follows whether the description asks for a "3D model". */
  model3d?: boolean;
  /** What a research run proposes. Left unset, a fixed sample at example.com. Tests point it at their own stand-in for the web. */
  researchItems?: { kind: string; url: string; pageUrl?: string; title: string; from?: string; why: string; licence?: string; creator?: string }[];
  /** Called before every tool call. Throw a UsageLimitError from it to stand in for Claude's usage limit. */
  beforeTool?: (req: StudioRunRequest, tool: string) => void;

  /**
   * A story's stages, the way the stand-in makes them: a fixed little story for whatever
   * cast the video has. It writes real cards, a real screenplay and real shots, so the whole
   * flow can be tried without Claude.
   */
  private async story(studio: Studio, req: StudioRunRequest, call: (tool: string, input?: unknown) => Promise<any>, info: any): Promise<string> {
    const project = getProject(studio, req.run.projectId);
    const notes = req.run.payload.notes;
    const cast = (await call("cast_list")).cast as { name: string; role: string; assetId: string; looks?: string[]; animations?: Record<string, string>; spots?: { name: string }[]; card?: Record<string, unknown> }[];
    const characters = cast.filter((c) => c.role === "character");
    const set = cast.find((c) => c.role === "set");
    const [a, b] = [characters[0]?.name, characters[1]?.name ?? characters[0]?.name];
    switch (req.run.targetKind) {
      case "outline": {
        const count = project.targetDurationSec >= 60 ? 2 : 1;
        const each = Math.round(project.targetDurationSec / count);
        const chapters = Array.from({ length: count }, (_, i) => ({
          title: i === 0 ? "Something is missing" : "Looking up",
          goal: i === 0 ? "We learn what was lost and who is looking for it" : "It is found, with help",
          targetDurationSec: i === count - 1 ? project.targetDurationSec - each * (count - 1) : each,
        }));
        await call("document_save", {
          kind: "outline",
          markdown: `# ${project.title}\n\n## Promise\n\nViewer: Anyone who likes a small story.\nQuestion: Will the kite be found?\nWorking title: ${project.title}\nThumbnail idea: ${a ?? "The hero"} looking up into a tree.\nKey visual: A red kite caught in the branches.\nOpening line: I left it right here.\nStakes: Without the kite the afternoon is over.\n\n## Story\n\n${project.description}\n\nWants: the kite back.\nIn the way: nobody thought to look up.\nEnds: found, with a friend's help.\n\n## Cast\n\n${cast.map((c) => `- ${c.name}, ${c.role}`).join("\n") || "- Nobody yet"}\n\n## Needs drawing\n\nA kite and a climbing pose would help. The story works without them.\n\n${chapters.map((c) => `## ${c.title}\n\n${c.goal}.`).join("\n\n")}${notes ? `\n\n_Revised: ${notes}_` : ""}`,
        });
        await call("chapters_propose", { chapters });
        return `Wrote the story's outline with ${count} sequence(s).`;
      }
      case "bible": {
        await call("document_read", { kind: "outline" });
        await call("theme_set", { theme: { visualStyle: "The person's own drawings, flat colour, clear outlines", palette: { background: "#BAE6FD", surface: "#FFFFFF", primary: "#2563EB", secondary: "#16A34A", accent: "#DC2626", text: "#1F2937" }, fontFamily: "Inter", iconStyle: "Rounded, hand-made" } });
        await call("document_save", {
          kind: "bible",
          markdown: `# Bible\n\n## Characters\n\n${characters.map((c, i) => `- ${c.name}: ${i === 0 ? "earnest and a little anxious. Says exactly what they mean." : "dry and unhurried. Answers a question with a better one."}`).join("\n") || "- None yet."}\n\n## World\n\nOne afternoon, outdoors${set ? `, on the set ${set.name}` : ""}.\n\n## Tone\n\nGentle and funny. Never cruel.\n\n## Staging\n\n${a ?? "The first character"} keeps to the left and ${b ?? "the second"} to the right. A wide shot opens each sequence; a line and its reaction get a shot each.\n\n## Sound\n\nA sound only where something lands or is found.\n\n## Glossary\n\n${cast.map((c) => `- ${c.name}`).join("\n")}${notes ? `\n\n_Revised: ${notes}_` : ""}`,
        });
        return "Wrote the story's bible and set the theme.";
      }
      case "foundation": {
        for (const member of cast) {
          await call("asset_view", { assetId: member.assetId }).catch(() => undefined);
          const { approved: _approved, ...card } = member.card as Record<string, unknown>;
          await call("cast_save", { assetId: member.assetId, card: { ...card, description: (card.description as string) || `A sample card for ${member.name} from the stand-in runner.` } });
        }
        return `Wrote the cards of ${cast.length} cast member(s).`;
      }
      case "script": {
        const chapters = info.chapters as { title: string; position: number }[];
        const per = Math.max(1, Math.min(2, this.scenesPerChapter));
        let n = 0;
        const sections = chapters.map((c) => {
          const pairs = Array.from({ length: per }, () => STORY_LINES[n++ % STORY_LINES.length]!);
          const body = pairs.flatMap(([first, second]) => (a ? [`${a}: ${first}`, `${b}: ${second}`] : [`Narrator: ${first}`, `Narrator: ${second}`]));
          return `## ${c.title}\n\n(${set ? `${set.name}. ` : ""}${a ?? "Nobody"} stands at the left${b && b !== a ? `, ${b} at the right` : ""}.)\n\n${body.join("\n\n")}`;
        });
        const saved = await call("document_save", { kind: "script", markdown: `# ${project.title}\n\n${sections.join("\n\n")}${notes ? `\n\nNarrator: And one thing more, as you asked: ${notes}` : ""}` });
        return `Wrote the screenplay for ${chapters.length} sequence(s), version ${saved.version}.`;
      }
      case "chapter": {
        const chapter = (info.chapters as { id: string; title: string; position: number }[]).find((c) => c.id === req.run.targetId)!;
        await call("scene_list");
        const read = await call("document_read", { kind: "script" });
        const script = read.yourChapter as string | undefined;
        // The person's own notes on a paragraph's picture, its last frame and its transition go with its scene.
        const own = new Map(((read.yourParagraphs ?? []) as { narration: string; visualNote?: string; endsOn?: string; transition?: string }[]).map((p) => [p.narration, p]));
        const said = script ? screenplayLines(script).filter((l) => l.kind === "line") : STORY_LINES.slice(0, 2).flatMap(([x, y]) => [{ speaker: a ?? "Narrator", text: x }, { speaker: b ?? "Narrator", text: y }]);
        const type = Object.keys(info.sceneTypes as Record<string, string>).includes("cartoon") && characters.length ? "cartoon" : "remotion-2d";
        // A line and the answer to it make one shot.
        const scenes = [];
        for (let i = 0; i < said.length; i += 2) {
          const lines = said.slice(i, i + 2).map((l) => ({ speaker: l.speaker!, text: l.text }));
          scenes.push({ title: `${chapter.title}: shot ${i / 2 + 1}`, type, purpose: "Move the story on", narration: lines.map((l) => l.text).join(" "), lines, visualIdea: `${set ? `${set.name}. ` : ""}${i === 0 ? "Wide" : "Medium"} on ${[...new Set(lines.map((l) => l.speaker))].join(" and ")}.` });
        }
        await call("scenes_propose", { scenes });
        return `Cut "${chapter.title}" into ${scenes.length} shot(s).`;
      }
      default: {
        const scene = await call("scene_get");
        await call("document_read", { kind: "bible" });
        const lines = (scene.spec?.lines ?? scene.plan.lines ?? [{ speaker: "Narrator", text: scene.plan.narration }]) as { speaker: string; text: string }[];
        const narration: string = scene.spec?.narration ?? scene.plan.narration;
        const words = narration.split(/\s+/).filter(Boolean);
        const cues = [{ id: "first", phrase: words.slice(0, 3).join(" "), action: "the first speaker reacts" }];
        const base = { type: scene.type, title: scene.plan.title, purpose: scene.plan.purpose ?? "", narration, lines, visual: { description: scene.plan.visualIdea || "Two characters talk" }, cues, sfx: this.sfx ? [{ sound: "pop", at: { cue: "first" } }] : [] };
        if (scene.type !== "cartoon") {
          const saved = await call("scene_save_spec", { spec: base });
          fs.writeFileSync(saved.codeFile, sceneCode(base.title, notes, false, false, undefined));
        } else {
          const here = scene.cast as { name: string; role: string; looks?: string[]; animations?: Record<string, string> }[];
          const people = here.filter((c) => c.role === "character");
          const backdrop = here.find((c) => c.role === "set");
          const speakers = [...new Set(lines.map((l) => l.speaker))].filter((s) => people.some((c) => c.name === s));
          const onStage = people.filter((c) => speakers.includes(c.name)).length ? people.filter((c) => speakers.includes(c.name) || people.length <= 2) : people.slice(0, 2);
          const saved = await call("scene_save_spec", { spec: { ...base, cast: [...(backdrop ? [backdrop.name] : []), ...onStage.map((c) => c.name)] } });
          const turn = Number(String(scene.label).split(".").pop()) || 1;
          fs.writeFileSync(saved.codeFile, cartoonCode(backdrop?.name, onStage, speakers, turn, notes));
          req.onLog("tool", "Write scene.py");
        }
        await call("scene_check");
        if (this.stills ?? Boolean(studio.config.render.browserExecutable)) await call("scene_stills");
        await call("scene_submit", { summary: notes ? `Changed as asked: ${notes}` : `Staged "${base.title}" with ${lines.length} line(s).` });
        return notes ? "Revised the shot as asked." : "Staged the shot and handed it over.";
      }
    }
  }

  async run(studio: Studio, req: StudioRunRequest): Promise<StudioRunResult> {
    const ctx: ToolContext = { studio, projectId: req.run.projectId, run: req.run, log: (m) => req.onLog("info", m) };
    const sessionId = req.resumeSessionId ?? `mock-session-${req.run.id}`;
    req.onSession(sessionId);
    const call = async (tool: string, input: unknown = {}) => {
      this.beforeTool?.(req, tool);
      req.onLog("tool", tool);
      const result = await callTool(ctx, tool, input);
      this.calls.push({ runId: req.run.id, tool, ok: result.ok });
      req.onLog("result", JSON.stringify(result.output).slice(0, 300));
      if (!result.ok) throw new Error(`${tool} failed: ${JSON.stringify(result.output)}`);
      const problems = result.output.problems as string[] | undefined;
      if (problems?.length) throw new Error(`${tool} reported problems: ${problems.join("; ")}`);
      return result.output as any;
    };
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    if (req.signal?.aborted) throw new Error("Cancelled");

    const project = getProject(studio, req.run.projectId);
    const notes = req.run.payload.notes;
    const info = await call("project_get");
    let text = "";

    // A run that draws one Grease Pencil cast member: the example character, or a simple prop or set.
    const drawing = req.run.targetKind === "foundation" ? castOfTarget(req.run.targetId) : undefined;
    if (drawing) {
      const request = req.run.payload.cast;
      if (request?.from) await call("shared_get", { name: request.from });
      const role = request?.role ?? "character";
      const code = role === "character" ? fs.readFileSync(DRAWING_EXAMPLE, "utf8") : role === "set" ? SAMPLE_SET : SAMPLE_PROP;
      const drawn = await call("cast_draw", { name: drawing, code, description: `${request?.brief ?? drawing}`.slice(0, 600) });
      text = `Drew ${drawing} with Grease Pencil (version ${drawn.version})${request?.from ? `, after the shared part ${request.from}` : ""}.`;
      req.onLog("text", text);
      return { text, sessionId, costUsd: 0, durationMs: this.delayMs };
    }

    if (project.mode === "story" && ["outline", "bible", "foundation", "script", "chapter", "scene"].includes(req.run.targetKind)) {
      text = await this.story(studio, req, call, info);
      req.onLog("text", text);
      return { text, sessionId, costUsd: 0, durationMs: this.delayMs };
    }

    switch (req.run.targetKind) {
      case "outline": {
        // The person's own script: it is cut where they put headings, or in two when they put none.
        const own = await call("own_script_read");
        if (own.exists) {
          const paragraphs = own.paragraphs as { n: number; underHeading?: string; visualNote?: string }[];
          const headed = paragraphs.filter((p) => p.underHeading);
          const starts = headed.length && headed[0]!.n === 1 ? headed.map((p) => ({ title: p.underHeading!, fromParagraph: p.n })) : [{ title: "The question", fromParagraph: 1 }, ...(paragraphs.length > 3 ? [{ title: "How it works", fromParagraph: Math.ceil(paragraphs.length / 2) + 1 }] : [])];
          await call("document_save", { kind: "outline", markdown: `# ${project.title}\n\n## Promise\n\nYour script, in ${starts.length === 1 ? "one chapter" : `${starts.length} chapters`}.\n\n${starts.map((c) => `## ${c.title}\n\nBegins at paragraph ${c.fromParagraph}.`).join("\n\n")}${notes ? `\n\n_Revised: ${notes}_` : ""}` });
          const hard = paragraphs.find((p) => /\b(live action|actor|crowd|celebrity)\b/i.test(p.visualNote ?? ""));
          await call("script_chapters", {
            chapters: starts.map((c) => ({ ...c, goal: "The viewer follows this part of the script" })),
            flags: hard ? [{ kind: "visual", paragraph: hard.n, problem: "This visual note asks for something the studio cannot film.", suggestion: "Describe a drawing or a diagram that makes the same point." }] : [],
          });
          text = `Cut the person's script into ${starts.length} chapter(s).`;
          break;
        }
        // About two minutes a chapter once the video is long; one or two chapters for a short one.
        const count = project.targetDurationSec >= 300 ? Math.min(12, Math.round(project.targetDurationSec / 120)) : project.targetDurationSec >= 90 ? 2 : 1;
        const each = Math.round(project.targetDurationSec / count);
        const chapters = Array.from({ length: count }, (_, i) => ({
          title: i === 0 ? "The question" : i === 1 ? "How it works" : `Going deeper, part ${i - 1}`,
          goal: i === 0 ? "The viewer knows what puzzle the video answers" : i === 1 ? "The viewer can explain the mechanism in a sentence" : "The viewer sees one more consequence of the idea",
          targetDurationSec: i === count - 1 ? project.targetDurationSec - each * (count - 1) : each,
        }));
        await call("document_save", {
          kind: "outline",
          markdown: `# ${project.title}\n\n${project.description}\n\n${chapters.map((c) => `## ${c.title}\n\n${c.goal}.`).join("\n\n")}${notes ? `\n\n_Revised: ${notes}_` : ""}`,
        });
        // Asked to suggest a style per chapter: the opening keeps the video's, the rest alternate between two.
        const suggest = project.settings.styles.suggestPerChapter && project.aspect !== "9:16" && !project.shortOf;
        await call("chapters_propose", {
          chapters: suggest ? chapters.map((c, i) => ({ ...c, tag: i === 0 ? "Question" : i % 2 ? "Maths" : "History", ...(i === 0 ? {} : { style: i % 2 ? "chalkboard" : "newsreel" }) })) : chapters,
        });
        text = `Wrote the outline with ${count} chapter(s).`;
        break;
      }
      case "bible": {
        await call("document_read", { kind: "outline" });
        // Asked to suggest styles with the style guide: the same pattern as with the outline.
        const chapterList = listChapters(studio, project.id);
        if (project.settings.styles.suggestPerChapter && project.aspect !== "9:16" && !project.shortOf && project.mode !== "story" && !chapterList.some((c) => c.styleTag || c.filmStyle)) {
          await call("chapter_styles", { chapters: chapterList.map((c, i) => ({ position: c.position, tag: i === 0 ? "Question" : i % 2 ? "Maths" : "History", ...(i === 0 ? {} : { style: i % 2 ? "chalkboard" : "newsreel" }) })) });
        }
        for (const ref of info.references as { assetId: string; kind?: string }[]) await call(ref.kind === "video" ? "reference_keyframes" : "asset_view", { assetId: ref.assetId });
        await call("theme_set", {
          theme: {
            visualStyle: "Flat vector shapes on a deep blue background, with soft glows",
            palette: { background: "#0B1D33", surface: "#12304F", primary: "#4FC3F7", secondary: "#B39DDB", accent: "#FFB74D", text: "#F5F9FF" },
            fontFamily: "Inter",
            iconStyle: "Rounded line icons with a 3px stroke",
          },
        });
        await call("document_save", {
          kind: "bible",
          markdown: `# Bible\n\n## Voice\n\nFriendly and exact. Short sentences.\n\n## Look\n\nDeep blue backgrounds, light text, one accent colour for the thing being explained.\n\n## Motion\n\nThings fade and rise in over half a second. Backgrounds never move.\n\n## Recurring things\n\n- TopicBadge: a rounded badge that names the idea on screen.\n\n## Glossary\n\nNone yet.${notes ? `\n\n_Revised: ${notes}_` : ""}`,
        });
        const withCharacter = this.character ?? /\b(character|mascot|presenter)\b/i.test(project.description);
        // Made only in Blender: no scene draws a part made in code, so nothing is planned.
        if (info.blenderOnly) {
          text = "Wrote the bible and set the theme. Every scene is made in Blender, so no shared parts are planned.";
          break;
        }
        await call("shared_plan", {
          items: [
            { name: "TopicBadge", brief: "A rounded badge with a short label. Props: label, x, y, progress (0 to 1 entrance)." },
            ...(withCharacter
              ? [{ name: "Guide", kind: "character", brief: "The video's guide: a round-headed figure in a jacket of the primary colour. Poses: stand, point, wave. Expressions: calm, happy, surprised." }]
              : []),
          ],
        });
        text = `Wrote the bible, set the theme and planned ${withCharacter ? "a shared component and a character" : "one shared component"}.`;
        break;
      }
      case "foundation": {
        const listed = (await call("shared_list")).shared as { name: string; kind?: string }[];
        // Asked to change one component that is already built: only that one is saved again.
        const only = req.run.targetId ? listShared(studio, project.id).find((s) => s.id === req.run.targetId)?.name : undefined;
        // Without a target, the 3D models are left to the runs that build them, one each.
        const shared = only ? listed.filter((s) => s.name === only) : listed.filter((s) => s.kind !== "model");
        for (const item of shared) {
          if (item.kind === "model") {
            await call("model_save", { name: item.name, code: modelCode(notes), notes: notes ?? "First version" });
            continue;
          }
          await call("shared_save", { name: item.name, code: item.kind === "character" ? characterCode(item.name, notes) : badgeCode(item.name, notes), notes: notes ?? "First version" });
        }
        text = `Built ${shared.length} shared component(s).`;
        break;
      }
      case "script": {
        await call("document_read", { kind: "outline" });
        await call("document_read", { kind: "bible" });
        const chapters = info.chapters as { title: string; position: number }[];
        // The script names a 3D model under the first paragraph when Blender can build it and a 3D scene can show it.
        const types = Object.keys((info.sceneTypes ?? {}) as Record<string, unknown>);
        const withModel = (this.model3d ?? /\b3d model\b/i.test(project.description)) && Boolean((info.buildingModels as { canBuild?: boolean } | undefined)?.canBuild) && (types.includes("r3f") || types.includes("blender"));
        const paragraphs = (position: number) => {
          const lines = sampleLines(project.description, position, this.scenesPerChapter);
          if (withModel && position === 1) lines[0] = `${lines[0]}\n[3D: ToolBox]`;
          return lines;
        };
        // The Characters list: what recurs, and how each is made. The toolbox is a 3D model when one can be built.
        if (withModel) await call("characters_save", { characters: [{ name: "ToolBox", kind: "prop", madeAs: "3d", describe: "A red toolbox about 0.5 m wide", parts: ["Box", "Lid"], animations: ["Open"] }] });
        // A paragraph for each scene to come, so the scene lists can be cut from it.
        const saved = await call("document_save", {
          kind: "script",
          markdown: `# ${project.title}\n\n${chapters.map((c) => `## ${c.title}\n\n${paragraphs(c.position).join("\n\n")}`).join("\n\n")}${notes ? `\n\nAnd one thing more, as you asked: ${notes}` : ""}`,
        });
        text = `Wrote the script for ${chapters.length} chapters, version ${saved.version}.`;
        break;
      }
      case "chapter": {
        const chapter = (info.chapters as { id: string; title: string; position: number }[]).find((c) => c.id === req.run.targetId)!;
        const image = (await call("asset_list", { kind: "image" })).assets[0] as { id: string } | undefined;
        // A real run reads what the earlier chapters said before it writes; so does this one.
        await call("scene_list");
        // With an approved script, the words are the script's: the run only cuts them into scenes.
        const read = await call("document_read", { kind: "script" });
        const script = read.yourChapter as string | undefined;
        // The person's own notes on a paragraph's picture, its last frame and its transition go with its scene.
        const own = new Map(((read.yourParagraphs ?? []) as { narration: string; visualNote?: string; endsOn?: string; transition?: string; sounds?: { cue: string; at?: string; volume?: number }[]; models?: string[] }[]).map((p) => [p.narration, p]));
        // The 3D models the script names go with the scenes that say those words, as 3D scenes.
        const named = new Map<string, string[]>([...((read.modelsByParagraph ?? []) as { narration: string; models: string[] }[]).map((p) => [p.narration, p.models] as [string, string[]]), ...[...own.values()].filter((p) => p.models?.length).map((p) => [p.narration, p.models!] as [string, string[]])]);
        const types3d = Object.keys((info.sceneTypes ?? {}) as Record<string, unknown>).filter((t) => t === "r3f" || t === "blender");
        const lines = sampleLines(project.description, chapter.position, this.scenesPerChapter);
        const said = script && !notes ? script.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : lines;
        const scenes = [
          { title: `${chapter.title}: opening`, type: "remotion-2d", purpose: "Hook the viewer", narration: said[0]!, visualIdea: "The topic's name appears as a badge and rings pulse behind it" },
          ...(said.length > 1 ? [{ title: `${chapter.title}: the idea`, type: "remotion-2d", purpose: "State the idea", narration: said[1]!, visualIdea: "Two dots, a line growing from one to the other" }] : []),
          ...said.slice(2).map((narration, i) => ({
            title: `${chapter.title}: step ${i + 1}`,
            type: "remotion-2d",
            purpose: "Take the idea one step further",
            narration,
            visualIdea: "The two dots again, with one more line between them",
          })),
          // A picture's own line is not in the script, so a video with one leaves it out.
          ...(image && chapter.position === 1 && !script
            ? [{ title: `${chapter.title}: a closer look`, type: "illustration", purpose: "Show the real thing", narration: "Look closer at the picture. Every part of it has a job to do.", visualIdea: "The image, slowly zooming in" }]
            : []),
        ];
        const planned = scenes.map((scene, i) => {
          // Made only in Blender: every scene is a Blender scene, a flat one where it is not 3D.
          if (info.blenderOnly) scene = { ...scene, type: "blender" } as typeof scene;
          const models = named.get(scene.narration);
          if (models?.length && types3d.length) scene = { ...scene, type: types3d[0]!, models } as typeof scene;
          const note = own.get(scene.narration);
          if (!note) return scene;
          // A picture carries on only from one whose last frame is known.
          const before = i > 0 ? own.get(scenes[i - 1]!.narration)?.endsOn : "the last frame of the chapter before";
          return { ...scene, visualIdea: note.visualNote ?? scene.visualIdea, ...(note.endsOn ? { endsOn: note.endsOn } : {}), ...(note.transition && before && before.length >= 10 ? { transition: note.transition } : {}), ...(note.sounds?.length ? { sounds: note.sounds } : {}) };
        });
        await call("scenes_propose", { scenes: planned });
        text = `Wrote ${scenes.length} scenes for "${chapter.title}".`;
        break;
      }
      case "thumbnail": {
        await call("document_read", { kind: "outline" });
        const word = (notes ?? project.title).split(/\s+/).filter(Boolean).slice(0, 2).join(" ").toUpperCase();
        const saved = await call("thumbnail_save", { code: thumbnailCode(word), text: word, idea: "A sample thumbnail from the stand-in runner: the first words of the title, large, on the video's colours.", imageBrief: `The video is about ${project.title.replace(/[`$\\{}<>]/g, "")}. It is for a curious viewer who has never looked into the subject, and it answers the one question they would ask first. The thumbnail should leave them wondering how it works and sure that the video will tell them. A sample brief from the stand-in runner.` });
        text = `Designed thumbnail version ${saved.version}.`;
        break;
      }
      case "research": {
        const items = this.researchItems ?? [
          { kind: "article", url: "https://example.com/how-it-works", title: `How it works: ${project.title}`, from: "example.com", why: "A sample article from the stand-in runner. It explains the subject from the start." },
          { kind: "pdf", url: "https://example.com/report.pdf", title: "The original report", from: "example.com", why: "A sample report from the stand-in runner, for the numbers the video states." },
          { kind: "image", url: "https://example.com/open.png", pageUrl: "https://example.com/open", title: "The thing itself", from: "example.com", why: "A sample picture with an open licence.", licence: "CC BY-SA 4.0", creator: "A. Sample" },
          { kind: "image", url: "https://example.com/press.jpg", pageUrl: "https://example.com/press", title: "A press photo", from: "example.com", why: "A sample picture that states no licence, so it is for looking at only." },
        ];
        const saved = await call("research_save", {
          brief: `## What the video rests on\n\nThis is a sample brief from the stand-in runner, which searches nothing. A real run lists the facts that matter for "${project.title}", each followed by the address it came from.\n\n- The subject was first described in a report: https://example.com/report.pdf\n- A plain explanation of how it works: https://example.com/how-it-works\n\n## Not confirmed\n\nNothing here was checked.${notes ? `\n\nLooked for in particular: ${notes}` : ""}`,
          items,
        });
        text = `Proposed ${saved.proposed} thing(s) for you to pick from.`;
        break;
      }
      case "scene": {
        const scene = await call("scene_get");
        await call("document_read", { kind: "bible" });
        const narration: string = scene.spec?.narration ?? scene.plan.narration;
        const words = narration.split(/\s+/).filter(Boolean);
        const phrase = (from: number) => words.slice(from, from + 3).join(" ");
        const cues = [
          { id: "first", phrase: phrase(0), action: "the first thing appears" },
          ...(words.length > 9 ? [{ id: "second", phrase: phrase(Math.floor(words.length / 2)), action: "the second thing appears" }] : []),
        ];
        const shared = (scene.sharedAssets as { name: string; version: number }[]).find((s) => s.name === "TopicBadge");
        const guide = (scene.sharedAssets as { name: string; version: number; kind?: string; poses?: string[]; expressions?: string[] }[]).find((s) => s.kind === "character");
        // References attached to the scene are looked at, and written down as followed.
        const references = (scene.references as { assetId: string; kind?: string; role: string; note: string }[]).map((r) => ({ assetId: r.assetId, role: r.role, note: r.note }));
        for (const ref of scene.references as { assetId: string; kind?: string }[]) await call(ref.kind === "video" ? "reference_keyframes" : "asset_view", { assetId: ref.assetId });
        const base = {
          type: scene.type,
          title: scene.plan.title ?? scene.spec.title,
          purpose: scene.plan.purpose ?? "",
          narration,
          visual: { description: scene.plan.visualIdea || "A badge and a growing line", elements: cues.map((c) => ({ id: c.id, kind: "shape", description: c.action })) },
          cues,
          references,
          // A pop as the first thing appears, and a small bell on the second. Sounds the plan asks for are described, where that can be done.
          sfx: this.sfx
            ? [
                { sound: "pop", at: { cue: "first" } },
                ...(cues.length > 1 ? [{ sound: "ding", at: { cue: "second" }, volume: 0.4 }] : []),
                ...((scene.sounds?.described?.available ? (scene.sounds.askedFor ?? []) : []) as { cue: string; at?: string; volume?: number }[]).map((a) => ({ describe: a.cue, at: { sec: /^\d/.test(a.at ?? "") ? Number(a.at) : 0 }, ...(a.volume !== undefined ? { volume: a.volume } : {}) })),
              ]
            : [],
        };
        if (scene.type === "illustration") {
          const image = (await call("asset_list", { kind: "image" })).assets[0] as { id: string };
          await call("asset_view", { assetId: image.id });
          await call("scene_save_spec", {
            spec: {
              ...base,
              overlays: [{ kind: "label", text: notes ? notes.slice(0, 40) : "Look here", x: 0.5, y: 0.2, at: { cue: "first" } }],
              illustration: { shots: [{ assetId: image.id, from: { x: 0.5, y: 0.5, zoom: 1 }, to: { x: 0.5, y: 0.5, zoom: 1.4 } }] },
            },
          });
        } else {
          const draws2d = scene.type === "remotion-2d";
          const uses = [shared, draws2d ? guide : undefined].filter((u) => u !== undefined).map((u) => ({ name: u.name, version: u.version }));
          const saved = await call("scene_save_spec", { spec: { ...base, uses } });
          // The guide stands somewhere else, at another size and in another pose, in each scene.
          const turn = Number(String(scene.label).split(".").pop()) || 1;
          const placed = guide && draws2d
            ? { name: guide.name, pose: guide.poses?.[turn % (guide.poses.length || 1)] ?? "stand", expression: guide.expressions?.[turn % (guide.expressions.length || 1)] ?? "calm", side: turn % 2 ? 0.14 : 0.86, size: 0.3 + 0.06 * (turn % 3) }
            : undefined;
          const second = cues.length > 1;
          const code =
            scene.type === "r3f" ? sceneCode3d(base.title, notes, second) : scene.type === "manim" ? sceneCodeManim(base.title, notes, second) : scene.type === "blender" ? sceneCodeBlender(base.title, notes, second) : sceneCode(base.title, notes, second, Boolean(shared), placed);
          fs.writeFileSync(saved.codeFile, code);
          req.onLog("tool", `Write ${scene.type === "manim" || scene.type === "blender" ? "scene.py" : "scene.tsx"}`);
        }
        await call("scene_check");
        if (this.stills ?? Boolean(studio.config.render.browserExecutable)) await call("scene_stills");
        await call("scene_submit", { summary: notes ? `Changed as asked: ${notes}` : `Built "${base.title}" with ${cues.length} cue(s).` });
        text = notes ? "Revised the scene as asked." : "Built the scene and handed it over.";
        break;
      }
    }
    req.onLog("text", text);
    return { text, sessionId, costUsd: 0, durationMs: this.delayMs };
  }
}

/** What two sample characters say to each other, a pair of lines for each shot. */
const STORY_LINES: [string, string][] = [
  ["I left it right here, under the tree.", "Left what?"],
  ["My kite. The red one with the long tail.", "Maybe the wind took it for a walk."],
  ["Kites do not go for walks by themselves.", "This one might. Look up."],
  ["It is stuck in the branches!", "Then we climb. You first."],
  ["Got it. Thank you for looking up.", "Next time, tie it to something heavier than a daisy."],
];

const sentence = (text: string) => {
  const first = text.split(/(?<=[.!?])\s/)[0]!.trim();
  return /[.!?]$/.test(first) ? first : `${first}.`;
};

/** A sample cartoon shot: the cast in their places, a look and an animation each where they have one, and a cut to whoever speaks second. */
function cartoonCode(set: string | undefined, people: { name: string; looks?: string[]; animations?: Record<string, string> }[], speakers: string[], turn: number, notes?: string): string {
  const places = ["left", "right", "centre"];
  const id = (i: number) => `p${i}`;
  const out = ["def build(s):"];
  if (notes) out.push(`    # Revised: ${notes.replace(/\n/g, " ")}`);
  if (set) out.push(`    s.set(${JSON.stringify(set)})`);
  people.forEach((c, i) => {
    out.push(`    ${id(i)} = s.actor(${JSON.stringify(c.name)}, at=${JSON.stringify(places[i % 3])}, facing=${JSON.stringify(i % 2 ? "left" : "right")})`);
    const look = c.looks?.[(turn + i) % (c.looks.length || 1)];
    if (look) out.push(`    ${id(i)}.look(${JSON.stringify(look)}, at="first")`);
    const move = Object.keys(c.animations ?? {})[(turn + i) % (Object.keys(c.animations ?? {}).length || 1)];
    if (move && i === 0) out.push(`    ${id(i)}.play(${JSON.stringify(move)}, at="first")`);
  });
  out.push(`    s.view(0, size="wide")`);
  const second = people.findIndex((c) => c.name === speakers[1]);
  if (second >= 0 && speakers.length > 1) out.push(`    s.cut(s.line(1), on=${id(second)}, size="medium")`);
  if (people[0]) out.push(`    s.anchor("speaker", ${id(0)})`);
  return out.join("\n") + "\n";
}

/** A stand-in 3D asset: a box with a lid that opens, in the video's colours. */
const modelCode = (notes?: string) => `import bpy


def build(a):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.15))
    box = a.part(bpy.context.object, "Box")
    box.scale = (0.5, 0.3, 0.3)
    a.paint(box, "${notes ? "accent" : "primary"}")
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.31))
    lid = a.part(bpy.context.object, "Lid")
    lid.scale = (0.52, 0.32, 0.03)
    a.paint(lid, "secondary")
    a.animation("Open", 1.0).move(lid, 0, 1.0, rotation=(-100, 0, 0))
`;

const badgeCode = (name: string, notes?: string) => `import React from "react";
import { useTheme } from "@pipeline/lib";

export interface ${name}Props {
  label: string;
  x: number;
  y: number;
  /** 0 to 1: the badge's entrance. */
  progress: number;
}

/** A rounded badge that names the idea on screen.${notes ? ` Revised: ${notes.replace(/\*\//g, "")}` : ""} */
export const ${name}: React.FC<${name}Props> = ({ label, x, y, progress }) => {
  const t = useTheme();
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: \`translate(-50%, -50%) scale(\${0.8 + 0.2 * progress})\`,
        opacity: progress,
        padding: "18px 40px",
        borderRadius: 999,
        background: t.palette.surface,
        border: \`3px solid \${t.palette.primary}\`,
        color: t.palette.text,
        fontFamily: t.fontFamily,
        fontSize: 54,
        fontWeight: 700,
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </div>
  );
};

export const Demo: React.FC = () => {
  const t = useTheme();
  return (
    <div style={{ position: "absolute", inset: 0, background: t.palette.background }}>
      <${name} label="Example" x={t.width / 2} y={t.height / 2} progress={1} />
    </div>
  );
};
`;

interface Placed {
  name: string;
  pose: string;
  expression: string;
  /** Where it stands across the frame, 0 to 1, and how tall it is as a share of the frame's height. */
  side: number;
  size: number;
}

const sceneCode = (title: string, notes: string | undefined, second: boolean, badge: boolean, who?: Placed) => `import React from "react";
import { Background, useCueAppear, useTheme } from "@pipeline/lib";
${badge ? 'import { TopicBadge } from "@shared/TopicBadge";\n' : ""}${who ? `import { ${who.name} } from "@shared/${who.name}";\n` : ""}
export default function Scene() {
  const t = useTheme();
  const first = useCueAppear("first", { durationSec: 0.5 });
  ${second ? 'const second = useCueAppear("second", { durationSec: 0.5 });' : "const second = first;"}
  const cx = t.width / 2;
  const cy = (t.safe.top + t.safe.bottom) / 2;
  return (
    <>
      <Background stars />
      ${
        badge
          ? `<TopicBadge label=${JSON.stringify((notes ?? title).slice(0, 36))} x={cx} y={cy - 120} progress={first} />`
          : `<div style={{ position: "absolute", left: cx - 300, top: cy - 160, width: 600, textAlign: "center", color: t.palette.text, fontFamily: t.fontFamily, fontSize: 54, fontWeight: 700, opacity: first }}>{${JSON.stringify((notes ?? title).slice(0, 36))}}</div>`
      }
      <div style={{ position: "absolute", left: cx - 300, top: cy + 60, width: 600 * second, height: 10, borderRadius: 5, background: t.palette.accent }} />
      ${who ? `<${who.name} x={t.width * ${who.side}} y={t.safe.bottom} height={t.height * ${who.size.toFixed(2)}} pose="${who.pose}" expression="${who.expression}" facing="${who.side > 0.5 ? "left" : "right"}" progress={first} talking />` : ""}
    </>
  );
}
`;

/** A small figure with three poses and three expressions, made the way a real character is. */
const characterCode = (name: string, notes?: string) => `import React from "react";
import { defineCharacter } from "@pipeline/lib";

/** The video's guide.${notes ? ` Revised: ${notes.replace(/\*\//g, "")}` : ""} */
export const ${name} = defineCharacter({
  width: 200,
  height: 420,
  poses: ["stand", "point", "wave"],
  expressions: ["calm", "happy", "surprised"],
  colors: { skin: "#F2C6A0", hair: "#3B2A20", jacket: "primary", trousers: "#22314D" },
  draw: ({ pose, expression, colors, blink, mouth }) => {
    const arm = pose === "point" ? "M130 190 L196 170" : pose === "wave" ? "M130 190 L178 96" : "M130 190 L146 290";
    return (
      <>
        <rect x={72} y={290} width={24} height={130} rx={10} fill={colors.trousers} />
        <rect x={104} y={290} width={24} height={130} rx={10} fill={colors.trousers} />
        <rect x={60} y={160} width={80} height={150} rx={26} fill={colors.jacket} />
        <path d="M70 190 L54 290" stroke={colors.jacket} strokeWidth={22} strokeLinecap="round" />
        <path d={arm} stroke={colors.jacket} strokeWidth={22} strokeLinecap="round" />
        <circle cx={100} cy={96} r={58} fill={colors.skin} />
        <path d="M44 86 Q100 0 156 86 Q100 52 44 86 Z" fill={colors.hair} />
        {[82, 122].map((x) => (blink ? <rect key={x} x={x - 7} y={98} width={14} height={3} fill={colors.hair} /> : <circle key={x} cx={x} cy={98} r={expression === "surprised" ? 9 : 6} fill={colors.hair} />))}
        {expression === "happy" ? (
          <path d={\`M82 122 Q102 \${140 + mouth * 10} 122 122\`} stroke={colors.hair} strokeWidth={5} fill="none" strokeLinecap="round" />
        ) : (
          <ellipse cx={102} cy={128} rx={expression === "surprised" ? 9 : 12} ry={(expression === "surprised" ? 10 : 2) + mouth * 8} fill={colors.hair} />
        )}
      </>
    );
  },
});
`;

const sceneCodeManim = (title: string, notes: string | undefined, second: boolean) => `from manim import *
from pipeline_manim import StudioScene, safe, theme


class Main(StudioScene):
    def build(self):
        title = Text(${JSON.stringify((notes ?? title).slice(0, 36))}, font_size=44).move_to(safe.point(0.5, 0.12))
        axes = Axes(x_range=[0, 4, 1], y_range=[0, 4, 1], x_length=6, y_length=3.4, axis_config={"color": theme.text})
        axes.move_to(safe.point(0.5, 0.6))
        curve = axes.plot(lambda x: x * x / 4, x_range=[0, 4], color=theme.accent, stroke_width=6)
        dot = Dot(axes.c2p(2, 1), color=theme.primary, radius=0.12)

        self.wait_until("first")
        self.play(FadeIn(title, shift=DOWN * 0.3), Create(axes), run_time=0.8)
        ${second ? 'self.wait_until("second")' : "self.wait(0.2)"}
        self.play(Create(curve), FadeIn(dot, scale=0.5), run_time=min(1.0, max(0.3, self.remaining() - 0.1)))
`;

/** A flat Blender scene: a title written on, a bar chart that grows, an equation and an arrow, all drawn in Blender. */
const sceneCodeBlender = (title: string, notes: string | undefined, second: boolean) => `def build(s):
    s.flat()
    title = s.text(${JSON.stringify((notes ?? title).slice(0, 36))}, at=(0.5, 0.14), size=0.085, bold=True)
    s.show(title, "first", how="write", over=0.7)
    chart = s.bar_chart([3, 5, 8, 13], labels=["one", "two", "three", "four"], at=(0.3, 0.55), w=0.4, h=0.5, highlight=3, show_values=False)
    s.grow(chart, "first")
    formula = s.equation(r"F_{n} = F_{n-1} + F_{n-2}", at=(0.76, 0.45), size=0.07, colour="accent")
    s.show(formula, ${second ? '"second"' : '"first"'}, how="write", over=0.8)
    arrow = s.arrow((0.5, 0.52), (0.56, 0.47), bend=0.25)
    s.show(arrow, ${second ? '"second"' : '"first"'}, how="draw")
`;

const sceneCode3d = (title: string, notes: string | undefined, second: boolean) => `import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Label, useCueAppear, useTheme } from "@pipeline/lib";
import { Ground, Scene3D, orbit, useScreenPoint, type CameraSpec } from "@pipeline/lib/three";

export default function Scene() {
  const t = useTheme();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const first = useCueAppear("first", { durationSec: 0.6 });
  ${second ? 'const second = useCueAppear("second", { durationSec: 0.6 });' : "const second = first;"}
  const camera: CameraSpec = { position: orbit(25 + 30 * (frame / durationInFrames), 11, 3.5), lookAt: [0, -0.4, 0], fov: 32 };
  const top = useScreenPoint(camera, [0, 1.9, 0]);
  return (
    <>
      <Scene3D camera={camera} shadows>
        <mesh scale={first} position={[-1.3, 0, 0]} castShadow>
          <boxGeometry args={[1.8, 1.8, 1.8]} />
          <meshStandardMaterial color={t.palette.primary} roughness={0.6} />
        </mesh>
        <mesh scale={second} position={[1.5, 0, 0]} castShadow>
          <sphereGeometry args={[1, 48, 32]} />
          <meshStandardMaterial color={t.palette.accent} roughness={0.5} />
        </mesh>
        <Ground y={-0.92} />
      </Scene3D>
      <Label x={top.x} y={top.y} progress={first} box>{${JSON.stringify((notes ?? title).slice(0, 36))}}</Label>
    </>
  );
}
`;

/** A plain thumbnail: two words, huge, with a block of the accent colour beside them. */
function thumbnailCode(words: string): string {
  return `import React from "react";
import { useTheme } from "@pipeline/lib";

export default function Thumbnail() {
  const t = useTheme();
  return (
    <div style={{ position: "absolute", inset: 0, background: \`radial-gradient(circle at 70% 45%, \${t.palette.surface}, \${t.palette.background})\`, fontFamily: t.fontFamily }}>
      <div style={{ position: "absolute", right: t.width * 0.08, top: t.height * 0.2, width: t.height * 0.6, height: t.height * 0.6, borderRadius: "50%", background: t.palette.accent }} />
      <div style={{ position: "absolute", left: t.width * 0.06, top: t.height * 0.28, width: t.width * 0.55, fontSize: t.height * 0.2, fontWeight: 900, lineHeight: 1, color: t.palette.text }}>${words.replace(/[`$\\{}<>]/g, "")}</div>
    </div>
  );
}
`;
}

/** The stand-in's prop: a small kite. */
const SAMPLE_PROP = `def build(d):
    red = d.paint("kite", fill="#DC2626")
    kite = d.layer("Kite")
    kite.shape([(0.0, 0.0), (0.25, 0.35), (0.0, 0.8), (-0.25, 0.35)], red)
    kite.line([(0.0, 0.0), (0.0, 0.8)])
    kite.line([(-0.25, 0.35), (0.25, 0.35)])
`;

/** The stand-in's set: sky, a hill and the ground, with three places to stand. */
const SAMPLE_SET = `def build(d):
    sky = d.paint("sky", fill="#BAE6FD", line=None)
    hill = d.paint("hill", fill="#86EFAC", line=None)
    ground = d.paint("ground", fill="#22C55E", line=None)
    back = d.layer("Sky")
    back.box(0, 4.0, 24, 12, sky)
    hills = d.layer("Hills")
    hills.ellipse(-4, 0.4, 7, 2.4, hill)
    hills.ellipse(5, 0.2, 8, 2.0, hill)
    floor = d.layer("Ground")
    floor.box(0, -1.6, 24, 3.2, ground)
    d.spot("tree", -4.5)
`;
