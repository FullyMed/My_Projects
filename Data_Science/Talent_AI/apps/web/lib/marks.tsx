import type { ReactNode } from "react";

const PENS = 5;

/** Which highlighter each of a job's skills gets. The API returns them in the
 * same order every time, so a skill keeps its color on every page of a job.
 * From the sixth skill on, colors repeat; the skill's name is always there
 * too, so color is never the only signal. */
export function pensFor(skills: string[]): Map<string, number> {
  return new Map(skills.map((skill, i) => [skill, (i % PENS) + 1]));
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `text` with every mention of a skill highlighted, and what we blacked out
 * ([NAME], [EMAIL] ...) shown as a black bar. A skill the text spells another
 * way isn't marked, so don't read "no mark" as "doesn't have it". */
export function markUp(text: string, pens: Map<string, number>): ReactNode[] {
  // Longest first, so "java script" isn't cut short by "java". The lookarounds
  // stop "c" matching inside "c++" and "sql" inside "mysql".
  const skills = [...pens.keys()].sort((a, b) => b.length - a.length).map(escape);
  const blacked = "\\[(?:NAME|EMAIL|PHONE|HANDLE)\\]";
  const pattern = new RegExp(
    skills.length ? `(${blacked})|(?<![\\w+#.])(${skills.join("|")})(?![\\w+#])` : `(${blacked})`,
    "gi",
  );
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) out.push(text.slice(last, match.index));
    out.push(
      match[1] ? (
        <span key={match.index} className="redacted" title="Removed by us">
          {match[1]}
        </span>
      ) : (
        <mark key={match.index} className={`mark mark-${pens.get(match[2].toLowerCase()) ?? 1}`}>
          {match[2]}
        </mark>
      ),
    );
    last = match.index + match[0].length;
  }
  out.push(text.slice(last));
  return out;
}
