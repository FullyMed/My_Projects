"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, errorMessage } from "@/lib/api";
import {
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Input,
  LoadError,
  PageHeader,
  Spinner,
  Textarea,
} from "@/components/ui";
import { SAMPLE_JDS } from "@/lib/sampleJds";

const PAGE_SIZE = 20;

type Job = { id: string; title: string; raw_text: string; created_at: string };

export default function JobsPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [rawText, setRawText] = useState("");
  const [requiredSkills, setRequiredSkills] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [jobs, setJobs] = useState<Job[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const loadJobs = useCallback(async (atOffset: number) => {
    try {
      // One more than a page, to know whether there is a next page.
      const data = await apiFetch<Job[]>(`/jobs?limit=${PAGE_SIZE + 1}&offset=${atOffset}`);
      setJobs(data.slice(0, PAGE_SIZE));
      setHasMore(data.length > PAGE_SIZE);
      setListError(null);
    } catch (err) {
      setListError(errorMessage(err));
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    // Every setState in there comes after an await, which the rule can't see.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadJobs(0);
  }, [loadJobs]);

  function goTo(newOffset: number) {
    setOffset(newOffset);
    setLoadingJobs(true);
    loadJobs(newOffset);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const skills = requiredSkills
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const job = await apiFetch<Job>("/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, raw_text: rawText, required_skills: skills }),
      });
      // The job is saved by now. If ranking it fails, still open its page, where
      // Re-rank tries again. Staying here would invite a second submit, and that
      // makes a second job, which counts toward the plan.
      try {
        await apiFetch(`/jobs/${job.id}/rank`, { method: "POST" });
      } catch {
        // The job page says there's no ranking yet.
      }
      router.push(`/dashboard/jobs/${job.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Rank candidates"
        description="Paste a job description and we'll rank your candidates by how well they fit it."
      />

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-4">
          <Card className="p-5 sm:p-7">
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>Try a sample:</span>
                {SAMPLE_JDS.map((jd) => (
                  <button
                    key={jd.label}
                    type="button"
                    onClick={() => {
                      setTitle(jd.title);
                      setRawText(jd.text);
                    }}
                    className="min-h-9 rounded-control border border-border-strong px-3 py-1 font-semibold text-foreground transition-[background-color,transform] duration-150 ease-snappy hover:bg-surface-hover motion-safe:active:scale-[0.97]"
                  >
                    {jd.label}
                  </button>
                ))}
              </div>
              <Field label="Job title" htmlFor="job-title">
                <Input
                  id="job-title"
                  placeholder="Backend Engineer"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                />
              </Field>
              <Field label="Job description" htmlFor="job-description">
                <Textarea
                  id="job-description"
                  className="min-h-56 leading-relaxed"
                  placeholder="Paste the job description here"
                  value={rawText}
                  onChange={(event) => setRawText(event.target.value)}
                  required
                />
              </Field>
              <Field
                label="Extra required skills (optional)"
                htmlFor="job-skills"
                hint="We pick most skills out of the description for you. Add any we might miss, separated by commas."
              >
                <Input
                  id="job-skills"
                  placeholder="python, aws"
                  value={requiredSkills}
                  onChange={(event) => setRequiredSkills(event.target.value)}
                />
              </Field>
              <Button type="submit" loading={submitting} className="w-fit">
                {submitting ? "Ranking..." : "Rank candidates"}
              </Button>
            </form>
          </Card>

          {error && <ErrorText>{error}</ErrorText>}
        </div>

        <section className="flex min-w-0 flex-col gap-3">
          <h2 className="text-lg font-bold">Your jobs</h2>
          {loadingJobs ? (
            <div className="flex justify-center py-8">
              <Spinner className="h-6 w-6 text-muted" />
            </div>
          ) : listError ? (
            <LoadError message={listError} onRetry={() => goTo(offset)} />
          ) : jobs.length === 0 && offset === 0 ? (
            <EmptyState title="No jobs yet" description="Jobs you create will show up here." />
          ) : (
            <>
              <Card>
                <ul className="divide-y divide-border">
                  {jobs.map((job) => (
                    <li key={job.id}>
                      <a
                        href={`/dashboard/jobs/${job.id}`}
                        className="group block px-4 py-3.5 transition-colors hover:bg-surface-hover"
                      >
                        <span className="flex items-baseline justify-between gap-4">
                          <span className="min-w-0 font-semibold break-words underline-offset-4 group-hover:underline">
                            {job.title}
                          </span>
                          <span className="shrink-0 text-xs text-muted tabular-nums">
                            {new Date(job.created_at).toLocaleDateString()}
                          </span>
                        </span>
                        <span className="mt-1 line-clamp-2 text-sm text-muted">{job.raw_text}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Card>
              {(offset > 0 || hasMore) && (
                <div className="flex items-center justify-between">
                  <Button
                    variant="secondary"
                    disabled={offset === 0}
                    onClick={() => goTo(Math.max(0, offset - PAGE_SIZE))}
                  >
                    Previous
                  </Button>
                  <Button variant="secondary" disabled={!hasMore} onClick={() => goTo(offset + PAGE_SIZE)}>
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
