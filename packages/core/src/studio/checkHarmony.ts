/**
 * What each script check is told about the other two, so that none of them asks for a change
 * that undoes another's. The rules themselves are in checkRules.ts.
 */
import { getAnswerCheck } from "./answer.js";
import { CHECK_RULES, type CheckName } from "./checkRules.js";
import { getCoherenceCheck } from "./coherence.js";
import { getRetentionCheck } from "./retention.js";
import type { Studio } from "./studio.js";

const MAX_OPEN = 8;

/** What a check last asked for, as "where: fix" lines, most serious first. Empty when it has not run. */
function openFindings(studio: Studio, projectId: string, check: CheckName): string[] {
  const line = (where: string, problem: string, fix: string) => `- ${where}: ${problem}${fix ? ` Change: ${fix}` : ""}`;
  if (check === "coherence") return (getCoherenceCheck(studio, projectId)?.findings ?? []).filter((f) => f.severity !== "low").map((f) => line(f.where, f.problem, f.fix));
  if (check === "answer") return (getAnswerCheck(studio, projectId)?.gaps ?? []).map((g) => line(g.where, g.problem, g.fix));
  return (getRetentionCheck(studio, projectId)?.findings ?? []).filter((f) => f.severity !== "low").map((f) => line(f.where, f.problem, f.fix));
}

/**
 * For the prompt of one check: what the other two protect and what they last asked for,
 * so it does not propose a change that undoes theirs. Goes inside the material block.
 */
export function otherChecksBrief(studio: Studio, projectId: string, self: CheckName): string {
  const others = (Object.keys(CHECK_RULES) as CheckName[]).filter((c) => c !== self);
  const parts = [
    "Two other checks read this same script, and the person fixes what all three find. Your fixes must not break what they protect, and must not undo what they asked for. Where your rule and theirs pull apart, give the one change that satisfies both: shorten an explanation instead of cutting it, point back in half a sentence instead of explaining again, move a line instead of deleting it. Do not report as a fault something the other checks require.",
  ];
  for (const c of others) {
    const open = openFindings(studio, projectId, c).slice(0, MAX_OPEN);
    parts.push(`${CHECK_RULES[c].name[0]!.toUpperCase()}${CHECK_RULES[c].name.slice(1)} protects this: ${CHECK_RULES[c].rule}${open.length ? `\nIt last asked for these changes, which may already be made:\n${open.join("\n")}` : ""}`);
  }
  return parts.join("\n\n");
}

/** A check's prompt with what the other two protect put in just before the material it reads. */
export function withOtherChecks(prompt: string, studio: Studio, projectId: string, self: CheckName): string {
  const mark = "\nEverything between the lines below";
  const brief = otherChecksBrief(studio, projectId, self);
  const at = prompt.indexOf(mark);
  return at < 0 ? `${prompt}\n${brief}\n` : `${prompt.slice(0, at)}\n${brief}\n${prompt.slice(at)}`;
}
