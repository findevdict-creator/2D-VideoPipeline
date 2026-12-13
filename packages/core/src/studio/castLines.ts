/**
 * The "[Cast: ...]" lines of a script, read without the database. See scriptCast.ts.
 */
/** The same roles as a cast card's (cartoon.ts), kept here so a script can be read without the database. */
const CAST_ROLES = ["character", "set", "prop"] as const;
type CastRole = (typeof CAST_ROLES)[number];

export interface ScriptCastMember {
  name: string;
  role: CastRole;
  /** What it is and looks like, as the script describes it. Empty when the script only names it. */
  describe: string;
  /** A shared 2D part to draw it after. */
  after?: string;
}

const TAG = /^\s*[-*]?\s*\[\s*cast\s*:\s*([^\]]*)\]\s*$/i;
const NAME = /^[A-Za-z][A-Za-z0-9 _-]{0,29}$/;

export const isCastLine = (line: string) => TAG.test(line);

/** The members one "[Cast: ...]" line names. Null when the line is not one. */
export function readCastLine(line: string): ScriptCastMember[] | null {
  const m = TAG.exec(line);
  if (!m) return null;
  const fields = m[1]!.split("|").map((s) => s.trim());
  const head = fields.shift() ?? "";
  // "[Cast: Pip, Bo]": names only.
  if (!fields.length && head.includes(",")) return head.split(",").map((s) => s.trim()).filter(Boolean).map((name) => ({ name, role: "character" as CastRole, describe: "" }));
  const member: ScriptCastMember = { name: head, role: "character", describe: "" };
  for (const field of fields) {
    const role = CAST_ROLES.find((r) => r === field.toLowerCase());
    const after = /^(?:after|from|like)\s*:\s*(.+)$/i.exec(field);
    if (role) member.role = role;
    else if (after) member.after = after[1]!.trim();
    else member.describe = [member.describe, field].filter(Boolean).join(" ");
  }
  return member.name ? [member] : [];
}

/**
 * Every member a script names, described where it is described, with what is unclear. A
 * name described twice keeps the fuller description.
 */
export function scriptCast(text: string): { members: ScriptCastMember[]; problems: string[] } {
  const found = new Map<string, ScriptCastMember>();
  for (const line of text.replace(/\r/g, "").split("\n")) {
    for (const m of readCastLine(line) ?? []) {
      const key = m.name.toLowerCase();
      const had = found.get(key);
      if (!had) {
        found.set(key, { ...m });
        continue;
      }
      if (m.describe.length > had.describe.length) had.describe = m.describe;
      if (m.role !== "character") had.role = m.role;
      had.after ??= m.after;
    }
  }
  const problems: string[] = [];
  for (const m of found.values()) {
    if (!NAME.test(m.name)) problems.push(`"${m.name}" is not a usable cast name. Use up to 30 letters, digits and spaces, starting with a letter, such as Pip or Old Tree.`);
    else if (!m.describe && !m.after) problems.push(`The cast member ${m.name} is named but never described. Describe it once, where it is first used: [Cast: ${m.name} | character | how it looks and what it is like], or draw it after a shared part: [Cast: ${m.name} | character | after: SharedPartName].`);
  }
  return { members: [...found.values()], problems };
}

/** The brief a member is drawn from, written out of what the script says about it. */
export function castBrief(m: ScriptCastMember): string {
  return m.describe ? m.describe.replace(/\s*$/, "").replace(/([^.!?])$/, "$1.") : `${m.name}, as the shared part ${m.after} looks in the 2D scenes.`;
}

