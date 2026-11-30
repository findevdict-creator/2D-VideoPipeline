export interface Section {
  title: string;
  body: string;
}

/**
 * Cut a planning document at its headings, so it can be shown as a list of sections that
 * open one at a time instead of one page-long text. The level cut at is the highest one
 * the document uses more than once; text before the first heading comes back as `intro`.
 */
export function splitSections(markdown: string): { intro: string; sections: Section[] } {
  const lines = markdown.replace(/\r/g, "").split("\n");
  const counts = [0, 0, 0, 0, 0];
  let fenced = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const m = fenced ? null : /^(#{1,4})\s+\S/.exec(line);
    if (m) counts[m[1]!.length]!++;
  }
  const level = [1, 2, 3, 4].find((l) => counts[l]! > 1) ?? [1, 2, 3, 4].find((l) => counts[l]! > 0);
  if (!level) return { intro: markdown, sections: [] };
  const sections: Section[] = [];
  const intro: string[] = [];
  const cut = new RegExp(`^#{${level}}\\s+(.*)$`);
  fenced = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const m = fenced ? null : cut.exec(line);
    // A single title above the level cut at is the document's own name, which the card already shows.
    if (!fenced && !m && !sections.length && /^#{1,4}\s+\S/.test(line) && line.indexOf(" ") < level && counts[line.indexOf(" ")] === 1) continue;
    if (m) sections.push({ title: m[1]!.replace(/[*_`]/g, "").trim(), body: "" });
    else if (sections.length) sections.at(-1)!.body += `${line}\n`;
    else intro.push(line);
  }
  return { intro: intro.join("\n").trim(), sections: sections.map((s) => ({ ...s, body: s.body.trim() })) };
}
