"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { JOBS, RESUMES, type ResumeId } from "@/lib/example";

/** `text` with the given phrases highlighted. The strokes draw one after
 * another; `delay` says when the first one starts. */
function marked(text: string, marks: Record<string, number>, delay: number): ReactNode[] {
  let parts: (string | ReactElement)[] = [text];
  let drawn = 0;
  for (const [phrase, pen] of Object.entries(marks)) {
    parts = parts.flatMap<string | ReactElement>((part) => {
      if (typeof part !== "string") return [part];
      const at = part.indexOf(phrase);
      if (at < 0) return [part];
      return [
        part.slice(0, at),
        <mark
          key={phrase}
          className={`mark mark-${pen} draw-mark`}
          style={{ "--delay": `${delay + 90 * drawn++}ms` } as CSSProperties}
        >
          {phrase}
        </mark>,
        part.slice(at + phrase.length),
      ];
    });
  }
  return parts;
}

/** Pick a job, and the pile of resumes marks itself up and sorts itself. The
 * sheets really change places in the page, so the reading order is the
 * ranking; the movement is played back from where each sheet was before. */
export function PileDemo({ children }: { children: ReactNode }) {
  const [jobIndex, setJobIndex] = useState(0);
  const job = JOBS[jobIndex];
  const best = job.ranking[0].score;

  const sheets = useRef(new Map<ResumeId, HTMLLIElement>());
  const before = useRef<Map<ResumeId, DOMRect> | null>(null);

  function pick(index: number) {
    before.current = new Map([...sheets.current].map(([id, el]) => [id, el.getBoundingClientRect()]));
    setJobIndex(index);
  }

  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (!from || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [id, el] of sheets.current) {
      el.getAnimations().forEach((animation) => animation.cancel());
      const old = from.get(id);
      if (!old) continue;
      const now = el.getBoundingClientRect();
      const dx = old.left - now.left;
      const dy = old.top - now.top;
      if (!dx && !dy) continue;
      // A little turn in the direction of travel, as paper does when it slides.
      const turn = Math.max(-3, Math.min(3, dx / 120));
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: `translate(${dx * 0.45}px, ${dy * 0.45}px) rotate(${turn}deg)`, offset: 0.35 },
          { transform: "none" },
        ],
        { duration: 620, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
      );
    }
  }, [jobIndex]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
      <div className="grid gap-10 pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-14 lg:pt-12">
        <div className="self-center">{children}</div>

        <fieldset className="min-w-0">
          <legend className="mb-3 text-sm font-semibold">Pick a job and watch the pile sort itself</legend>
          <div className="flex gap-1 pl-3">
            {JOBS.map((option, i) => (
              <label
                key={option.title}
                className={`relative flex min-h-11 cursor-pointer items-center rounded-t-control px-3 text-sm font-semibold transition-colors has-focus-visible:z-10 has-focus-visible:outline-2 has-focus-visible:outline-accent sm:px-4 ${
                  i === jobIndex
                    ? "bg-surface text-foreground"
                    : "bg-field-mark/70 text-ink hover:bg-surface hover:text-foreground dark:bg-surface/60 dark:text-field-muted"
                }`}
              >
                <input
                  type="radio"
                  name="example-job"
                  className="sr-only"
                  checked={i === jobIndex}
                  onChange={() => pick(i)}
                />
                {option.title}
              </label>
            ))}
          </div>
          <div className="rounded-sheet bg-surface p-5 text-foreground shadow-sheet sm:p-6">
            <p key={jobIndex} className="min-h-32 leading-relaxed">
              {marked(job.text, job.marks, 0)}
            </p>
          </div>
        </fieldset>
      </div>

      <p className="mt-10 text-sm text-field-muted lg:mt-8">
        Made-up people, real scores from our own ranking. We highlighted the matching lines by hand.
      </p>
      <p className="sr-only" aria-live="polite">
        {`Ranking for ${job.title}: ${job.ranking.map((r) => `${RESUMES[r.id].role}, ${r.score}%`).join("; ")}.`}
      </p>

      <ol className="mt-4 grid gap-3 pb-12 lg:grid-cols-5 lg:gap-4 lg:pb-0">
        {job.ranking.map(({ id, score }, i) => {
          const resume = RESUMES[id];
          const marks = job.evidence[id] ?? {};
          const isMarked = (line: string) => Object.keys(marks).some((phrase) => line.includes(phrase));
          return (
            <li
              key={id}
              ref={(el) => {
                if (el) sheets.current.set(id, el);
                else sheets.current.delete(id);
              }}
              // On a wide screen, the better the match, the higher the sheet.
              className="relative flex flex-col lg:mt-(--drop)"
              style={{ "--drop": `${((best - score) * 2.1).toFixed(0)}px`, zIndex: 5 - i } as CSSProperties}
            >
              <div className="flex flex-1 flex-col rounded-sheet bg-surface p-4 text-foreground shadow-sheet lg:rounded-b-none lg:pb-8">
                <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2.5">
                  <span className="text-2xl font-bold tracking-tight tabular-nums">
                    {score}
                    <span className="text-base">%</span>
                  </span>
                  <span className="text-xs text-muted">match</span>
                </div>
                <div className={`mt-3 text-[0.8125rem] leading-[1.5] ${resume.font}`}>
                  <span aria-hidden="true" className="redacted h-3.5 w-28" />
                  <h3 className="mt-1 text-base leading-snug font-bold">{resume.role}</h3>
                  <p className="text-muted">{resume.past}</p>
                  <ul key={jobIndex} className="mt-2.5 flex flex-col gap-1.5">
                    {resume.lines.map((line) => (
                      // On a phone, only the best sheet is open; the others show just what matched.
                      <li key={line} className={i > 0 && !isMarked(line) ? "hidden lg:block" : ""}>
                        {marked(line, marks, 380 + i * 120)}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
