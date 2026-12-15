/**
 * The three readings of the script (how the chapters hang together, whether the answer is
 * good, and whether people keep watching) each look at one thing. Read one at a time, a fix
 * for one could break what another asked for: cutting a "repeat" the answer check needed as
 * a reminder, or explaining a term at length in the middle of a stretch the retention check
 * had just tightened. So every check is told what the other two protect and what they last
 * asked for, and every fix sent from a check is told to keep all three passing.
 */

export type CheckName = "coherence" | "answer" | "retention";

/** What each check protects, in a sentence. */
export const CHECK_RULES: Record<CheckName, { name: string; rule: string }> = {
  coherence: {
    name: "the chapters check",
    rule: "the chapters read as one video: each chapter picks up the question the one before left open, every term is explained once and before it is used, nothing is explained twice as if new, and no running example or question is dropped.",
  },
  answer: {
    name: "the answer check",
    rule: "the video delivers what its title promises, has one moment the viewer could not have guessed, skips no step a newcomer needs (a term before it is explained, a jump, an idea with no example), and states nothing wrong.",
  },
  retention: {
    name: "the retention check",
    rule: "people keep watching: the opening line delivers on the title, the stakes are said within the first ten seconds, a new question or reveal arrives at least every 45 seconds, no scene only repeats another, and the ending lands the answer and stops with no recap or call to subscribe.",
  },
};

/** How a review note sent from a check begins, so the run that acts on it knows to keep all three checks passing. */
export const CHECK_NOTE_PREFIX = "From a script check: ";

/** Added to the task of every fix sent from a check, so that fixing one finding keeps the script passing all three. */
export function keepChecksNote(): string {
  const rules = (Object.keys(CHECK_RULES) as CheckName[]).map((c) => `${CHECK_RULES[c].name}: ${CHECK_RULES[c].rule}`);
  return `This note comes from one of the three script checks. Make the change it asks for in a way that keeps the script passing all three, and change nothing else: ${rules.join(" ")} Where the change would break one of them, make the smallest change that satisfies both, and say so in your summary.`;
}

