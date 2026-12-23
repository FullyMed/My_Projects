"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiFetch, errorMessage } from "@/lib/api";
import { markUp, pensFor } from "@/lib/marks";
import { Badge, Button, Card, EmptyState, ErrorText, Meter, PageHeader, Spinner } from "@/components/ui";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { InsightsPanel } from "@/components/insights";

type Job = {
  id: string;
  title: string;
  raw_text: string;
  required_skills: string[];
  created_at: string;
  email_reports_enabled: boolean;
};
type MatchResult = {
  candidate_id: string;
  score: number;
  rank: number;
  source_path: string;
  category: string | null;
  skills: string[];
};
type SkillGap = { skill: string; missing_fraction: number };
type Method = "semantic" | "tfidf" | "compare";

const MAX_OTHER_SKILLS = 6;

/** The job's skills come first and always in the same order, so you can run
 * your eye down one color. Highlighted means found, a dashed outline means not
 * found; screen readers hear it in words. Other skills follow as plain text. */
function Skills({ skills, pens }: { skills: string[]; pens: Map<string, number> }) {
  const has = new Set(skills);
  const other = skills.filter((skill) => !pens.has(skill));
  return (
    <div className="flex flex-col gap-1.5">
      {pens.size > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {[...pens].map(([skill, pen]) => (
            <li key={skill} className="flex">
              {has.has(skill) ? (
                <Badge pen={pen}>
                  {skill}
                  <span className="sr-only"> (matches the job)</span>
                </Badge>
              ) : (
                <span className="inline-flex items-center rounded-sheet border border-dashed border-border-strong px-1.5 py-0.5 text-xs text-muted">
                  {skill}
                  <span className="sr-only"> (not found)</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {other.length > 0 && (
        <p className="text-xs text-muted">
          {pens.size > 0 && "Also: "}
          {other.slice(0, MAX_OTHER_SKILLS).join(", ")}
          {other.length > MAX_OTHER_SKILLS && ` and ${other.length - MAX_OTHER_SKILLS} more`}
        </p>
      )}
    </div>
  );
}

// A slightly negative cosine score would otherwise read "-1.2% match".
function percent(score: number) {
  return Math.max(0, score * 100).toFixed(1);
}

const clampTopK = (value: string) => Math.max(5, Math.min(25, Number(value) || 10));

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [results, setResults] = useState<MatchResult[] | null>(null);
  const [tfidfResults, setTfidfResults] = useState<MatchResult[] | null>(null);
  const [skillGap, setSkillGap] = useState<SkillGap[] | null>(null);
  const [method, setMethod] = useState<Method>("semantic");
  // Kept as typed text and clamped only when used: clamping on every keystroke
  // turned the "2" of "20" into 5 before the "0" arrived.
  const [topKText, setTopKText] = useState("10");
  const topK = clampTopK(topKText);
  const [loading, setLoading] = useState(true);
  const [ranking, setRanking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openInsights, setOpenInsights] = useState<Set<string>>(new Set());
  const [emailReportsBusy, setEmailReportsBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const pens = useMemo(() => pensFor(job?.required_skills ?? []), [job?.required_skills]);

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      await apiFetch(`/jobs/${id}`, { method: "DELETE" });
      router.push("/dashboard/jobs");
    } catch (err) {
      setError(errorMessage(err));
      setDeleting(false);
    }
  }

  async function toggleEmailReports(enabled: boolean) {
    setEmailReportsBusy(true);
    setError(null);
    try {
      const updated = await apiFetch<Job>(`/jobs/${id}/email-reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      setJob((prev) => (prev ? { ...prev, email_reports_enabled: updated.email_reports_enabled } : prev));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setEmailReportsBusy(false);
    }
  }

  function toggleInsights(candidateId: string) {
    setOpenInsights((prev) => {
      const next = new Set(prev);
      if (next.has(candidateId)) next.delete(candidateId);
      else next.add(candidateId);
      return next;
    });
  }

  const loadSkillGap = useCallback(() => {
    apiFetch<SkillGap[]>(`/jobs/${id}/skill-gap`)
      .then(setSkillGap)
      .catch(() => setSkillGap([]));
  }, [id]);

  const fetchTfidf = useCallback(async () => {
    const ranked = await apiFetch<MatchResult[]>(`/jobs/${id}/rank?method=tfidf&top_k=${topK}`, {
      method: "POST",
    });
    setTfidfResults(ranked);
  }, [id, topK]);

  useEffect(() => {
    Promise.all([apiFetch<Job>(`/jobs/${id}`), apiFetch<MatchResult[]>(`/jobs/${id}/results`)])
      .then(([jobData, resultsData]) => {
        setJob(jobData);
        setResults(resultsData);
      })
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
    loadSkillGap();
  }, [id, loadSkillGap]);

  async function handleRerank() {
    setRanking(true);
    setError(null);
    try {
      const ranked = await apiFetch<MatchResult[]>(`/jobs/${id}/rank?top_k=${topK}`, {
        method: "POST",
      });
      setResults(ranked);
      setTfidfResults(null); // stale after a top_k change
      loadSkillGap();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setRanking(false);
    }
  }

  async function selectMethod(next: Method) {
    setError(null);
    if ((next === "tfidf" || next === "compare") && tfidfResults === null) {
      setRanking(true);
      try {
        await fetchTfidf();
        setMethod(next);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setRanking(false);
      }
      return;
    }
    setMethod(next);
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-6 w-6 text-muted" />
      </div>
    );
  }

  if (error && !job) {
    return <ErrorText>{error}</ErrorText>;
  }
  if (!job) {
    return <ErrorText>We couldn&apos;t find that job.</ErrorText>;
  }

  const displayed = method === "tfidf" ? tfidfResults : results;
  const nothingRanked =
    method === "compare"
      ? results?.length === 0 && tfidfResults?.length === 0
      : displayed?.length === 0;
  const showSkillGap =
    method === "semantic" &&
    job.required_skills.length > 0 &&
    (results?.length ?? 0) > 0 &&
    (skillGap?.length ?? 0) > 0;

  const candidateHref = (candidateId: string) => `/dashboard/candidates/${candidateId}?job=${id}`;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={job.title}
        description={
          <span className="text-sm tabular-nums">Created {new Date(job.created_at).toLocaleDateString()}</span>
        }
        back={{ href: "/dashboard/jobs", label: "Back to jobs" }}
      >
        {method === "semantic" && (
          <>
            <label className="flex items-center gap-2 text-sm text-muted">
              Show top
              <input
                type="number"
                inputMode="numeric"
                min={5}
                max={25}
                value={topKText}
                onChange={(e) => setTopKText(e.target.value)}
                onBlur={() => setTopKText(String(topK))}
                className="h-10 w-16 rounded-control border border-border-strong bg-surface px-2.5 text-base text-foreground tabular-nums transition-colors hover:border-foreground focus:border-accent sm:text-sm"
              />
            </label>
            <Button loading={ranking} onClick={handleRerank}>
              {ranking ? "Ranking..." : "Re-rank"}
            </Button>
          </>
        )}
      </PageHeader>

      {error && <ErrorText>{error}</ErrorText>}

      {/* The ranking comes first on a phone; the job ad is there to check it against. */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section aria-labelledby="ranking" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <h2 id="ranking" className="text-lg font-bold">
              Ranking
            </h2>
            <div role="group" aria-label="Ranking method" className="-mx-2 flex">
              {(["semantic", "tfidf", "compare"] as Method[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={method === m}
                  // A ranking that finishes late would undo a switch made meanwhile.
                  disabled={ranking}
                  onClick={() => selectMethod(m)}
                  className="group inline-flex min-h-10 items-center rounded-control px-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span
                    data-active={method === m || undefined}
                    className={`swipe px-1.5 py-1 ${method === m ? "" : "text-muted group-hover:text-foreground"}`}
                  >
                    {m === "semantic" ? "Semantic" : m === "tfidf" ? "Keyword" : "Compare"}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <p className="max-w-prose text-sm text-muted">
            {method === "semantic"
              ? "Semantic ranking compares meaning, so different wording for the same skill can still match."
              : "Keyword ranking counts shared words with the job description. It's here to compare against, and we don't save it."}
            {pens.size > 0 && " A dashed outline marks a skill we didn't find in that resume."}
          </p>

          {ranking && method !== "semantic" && (
            <div className="flex justify-center py-8">
              <Spinner className="h-5 w-5 text-muted" />
            </div>
          )}

          {nothingRanked && (
            <EmptyState
              title={method === "semantic" ? "No ranking yet" : "No candidates to rank yet"}
              description={
                method === "semantic"
                  ? "Upload some resumes on the Candidates page if you haven't yet, then click Re-rank."
                  : "Upload some resumes on the Candidates page first."
              }
            />
          )}

          {method === "compare" && results && tfidfResults && !nothingRanked && (
            <div className="grid items-start gap-4 md:grid-cols-2">
              {[
                { label: "Semantic", rows: results },
                { label: "Keyword", rows: tfidfResults },
              ].map(({ label, rows }) => (
                <div key={label} className="flex min-w-0 flex-col gap-2">
                  <h3 className="font-semibold">{label}</h3>
                  <Card>
                    <ol className="divide-y divide-border">
                      {rows.map((result) => (
                        <li key={result.candidate_id} className="flex gap-3 px-4 py-3.5">
                          <span className="w-6 shrink-0 text-lg leading-6 font-bold tabular-nums">{result.rank}</span>
                          <div className="flex min-w-0 flex-1 flex-col gap-2">
                            <div className="flex items-baseline justify-between gap-3">
                              <a
                                href={candidateHref(result.candidate_id)}
                                className="min-w-0 font-semibold break-words underline-offset-4 hover:underline"
                              >
                                {result.category ?? "Uncategorized"}
                              </a>
                              <span className="shrink-0 text-sm text-muted tabular-nums">{percent(result.score)}%</span>
                            </div>
                            <Skills skills={result.skills} pens={pens} />
                          </div>
                        </li>
                      ))}
                    </ol>
                  </Card>
                </div>
              ))}
            </div>
          )}

          {method !== "compare" && displayed && displayed.length > 0 && (
            <Card>
              <ol className="divide-y divide-border">
                {displayed.map((result) => {
                  const open = openInsights.has(result.candidate_id);
                  return (
                    <li key={result.candidate_id} className="flex gap-3 px-4 py-5 sm:gap-5 sm:px-6">
                      <span className="display w-8 shrink-0 text-2xl tabular-nums sm:w-12 sm:text-4xl">
                        {result.rank}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-3">
                        <div className="flex flex-col gap-2">
                          <div className="flex items-baseline justify-between gap-3">
                            <a
                              href={candidateHref(result.candidate_id)}
                              className="min-w-0 text-lg leading-snug font-bold break-words underline-offset-4 hover:underline"
                            >
                              {result.category ?? "Uncategorized"}
                            </a>
                            <span className="shrink-0 text-sm tabular-nums">
                              <span className="font-bold">{percent(result.score)}%</span>{" "}
                              <span className="text-muted">match</span>
                            </span>
                          </div>
                          <Meter value={result.score * 100} className="h-2.5" />
                        </div>
                        <Skills skills={result.skills} pens={pens} />
                        {method === "semantic" && (
                          <Button
                            variant="ghost"
                            onClick={() => toggleInsights(result.candidate_id)}
                            aria-expanded={open}
                            className="-mb-2 -ml-3 self-start px-3"
                          >
                            {open ? "Hide insights" : "AI insights"}
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 16 16"
                              className={`h-4 w-4 transition-transform duration-150 ease-snappy motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="m4 6 4 4 4-4" />
                            </svg>
                          </Button>
                        )}
                        {method === "semantic" && open && (
                          <div className="reveal border-t border-border pt-4">
                            <InsightsPanel candidateId={result.candidate_id} jobId={id} />
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Card>
          )}
        </section>

        <aside aria-label="About this job" className="min-w-0">
          <Card className="divide-y divide-border">
            {job.required_skills.length > 0 && (
              <div className="p-5">
                <h2 className="font-bold">Skills we look for</h2>
                {showSkillGap ? (
                  <>
                    <p className="mt-1 text-sm text-muted">
                      How many of the ranked candidates are missing each one.
                    </p>
                    <ul className="mt-4 flex flex-col gap-3">
                      {skillGap!.map(({ skill, missing_fraction }) => (
                        <li key={skill} className="flex flex-col gap-1.5">
                          <span className="flex items-center justify-between gap-3">
                            <Badge pen={pens.get(skill)}>{skill}</Badge>
                            <span className="shrink-0 text-xs text-muted tabular-nums">
                              {(missing_fraction * 100).toFixed(0)}% missing
                            </span>
                          </span>
                          <Meter value={missing_fraction * 100} tone="danger" className="h-1.5" />
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {job.required_skills.map((skill) => (
                      <li key={skill} className="flex">
                        <Badge pen={pens.get(skill)}>{skill}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="p-5">
              <h2 className="font-bold">Job description</h2>
              <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-wrap">
                {markUp(job.raw_text, pens)}
              </p>
            </div>

            <div className="p-5">
              <label className="flex min-h-6 items-start gap-2.5 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={job.email_reports_enabled}
                  disabled={emailReportsBusy}
                  onChange={(e) => toggleEmailReports(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0"
                />
                Email me a weekly shortlist for this job
              </label>
              {/* Remove this note once SMTP + the Cloud Scheduler job are live (see README, Phase E Part 2b). */}
              <p className="mt-1 pl-6.5 text-xs leading-relaxed text-muted">
                Weekly emails aren&apos;t being sent yet. Your choice is saved, and we&apos;ll start
                sending once they&apos;re switched on.
              </p>
            </div>

            <div className="p-5">
              <p className="text-sm text-muted">Done with this job? Your candidates stay when you delete it.</p>
              <Button
                variant="danger"
                loading={deleting}
                onClick={() => setConfirmingDelete(true)}
                className="mt-3"
              >
                Delete job
              </Button>
            </div>
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmingDelete}
        title="Delete this job?"
        body="This job, its ranking and its AI reviews will be deleted. You can't undo this."
        confirmLabel="Delete job"
        onConfirm={handleDelete}
        onClose={() => setConfirmingDelete(false)}
      />
    </div>
  );
}
