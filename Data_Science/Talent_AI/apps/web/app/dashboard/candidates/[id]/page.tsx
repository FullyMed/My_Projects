"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { apiFetch, errorMessage } from "@/lib/api";
import { markUp, pensFor } from "@/lib/marks";
import { Badge, Button, Card, ErrorText, PageHeader, Select, Spinner } from "@/components/ui";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { InsightsPanel } from "@/components/insights";

type CandidateDetail = {
  id: string;
  source_path: string;
  category: string | null;
  anonymized_text: string;
  skills: string[];
  education: string[];
  experience: string[];
  created_at: string;
};
type JobOption = { id: string; title: string; required_skills: string[] };

function Lines({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="p-5">
      <h2 className="font-bold">{title}</h2>
      {lines.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1.5 text-sm break-words">
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">None found</p>
      )}
    </div>
  );
}

export default function CandidateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  // Coming from a ranking, that job is already chosen.
  const fromJob = useSearchParams().get("job") ?? "";
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [loading, setLoading] = useState(true);
  // Two kinds of error: one that stops the page from loading at all, and one
  // from a button (View resume, Delete) that leaves the page in place. They
  // used to share one state, so a failed button replaced the whole page.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>(fromJob);
  const job = jobs.find((option) => option.id === selectedJobId);
  const pens = useMemo(() => pensFor(job?.required_skills ?? []), [job?.required_skills]);

  useEffect(() => {
    apiFetch<CandidateDetail>(`/candidates/${id}`)
      .then(setCandidate)
      .catch((err) => setLoadError(errorMessage(err)))
      .finally(() => setLoading(false));
    apiFetch<JobOption[]>(`/jobs?limit=100`)
      .then(setJobs)
      .catch(() => setJobs([]));
  }, [id]);

  async function handleViewResume() {
    setResumeLoading(true);
    setActionError(null);
    // Open the tab while the click is still being handled: Safari blocks a
    // window.open that comes after an await. ("noopener" would return null
    // here, so cut the link back to this page by hand.)
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const { url } = await apiFetch<{ url: string }>(`/candidates/${id}/resume-url`);
      if (tab) tab.location.href = url;
      else window.location.href = url; // a popup blocker said no
    } catch (err) {
      tab?.close();
      setActionError(errorMessage(err));
    } finally {
      setResumeLoading(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setActionError(null);
    try {
      await apiFetch(`/candidates/${id}`, { method: "DELETE" });
      router.push("/dashboard/candidates");
    } catch (err) {
      setActionError(errorMessage(err));
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-6 w-6 text-muted" />
      </div>
    );
  }

  if (loadError || !candidate) {
    return <ErrorText>{loadError ?? "We couldn't find that candidate."}</ErrorText>;
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={candidate.category ?? "Uncategorized candidate"}
        description={
          <span className="text-sm tabular-nums">
            Uploaded {new Date(candidate.created_at).toLocaleDateString()}
          </span>
        }
        back={
          fromJob
            ? { href: `/dashboard/jobs/${encodeURIComponent(fromJob)}`, label: "Back to the ranking" }
            : { href: "/dashboard/candidates", label: "Back to candidates" }
        }
      >
        <Button variant="secondary" loading={resumeLoading} onClick={handleViewResume}>
          View resume
        </Button>
        <Button variant="danger" loading={deleting} onClick={() => setConfirmingDelete(true)}>
          Delete
        </Button>
      </PageHeader>

      {actionError && <ErrorText>{actionError}</ErrorText>}

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[23rem_minmax(0,1fr)]">
        <Card className="min-w-0 divide-y divide-border">
          <div className="p-5">
            <h2 className="mb-3 font-bold">AI insights</h2>
            <Select
              aria-label="Job to review this candidate against"
              value={job?.id ?? ""}
              onChange={(event) => setSelectedJobId(event.target.value)}
            >
              <option value="">Choose a job…</option>
              {jobs.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.title}
                </option>
              ))}
            </Select>
            <div className="mt-4">
              {/* Keyed by job, so a review still being written for one job can't
                  show up under another one picked meanwhile. */}
              <InsightsPanel key={job?.id ?? ""} candidateId={id} jobId={job?.id ?? null} />
            </div>
          </div>

          <div className="p-5">
            <h2 className="font-bold">Skills</h2>
            {candidate.skills.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {candidate.skills.map((skill) => (
                  <li key={skill} className="flex">
                    <Badge pen={pens.get(skill)}>
                      {skill}
                      {pens.has(skill) && <span className="sr-only"> (matches the job)</span>}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">None found</p>
            )}
          </div>

          <Lines title="Education" lines={candidate.education} />
          <Lines title="Experience" lines={candidate.experience} />
        </Card>

        <section aria-labelledby="resume-text" className="min-w-0">
          <h2 id="resume-text" className="text-lg font-bold">
            Resume text used for matching
          </h2>
          <p className="mt-1 mb-4 max-w-prose text-sm text-muted">
            We remove the names, email addresses and phone numbers we can find before ranking or
            AI review. We can miss some, especially unusual name formats.{" "}
            {pens.size > 0
              ? "The skills this job asks for are highlighted."
              : "Choose a job to highlight the skills it asks for."}
          </p>
          <Card className="px-5 py-7 sm:px-12 sm:py-12">
            <div className="resume-serif max-w-[72ch] text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap">
              {markUp(candidate.anonymized_text, pens)}
            </div>
          </Card>
        </section>
      </div>

      <ConfirmDialog
        open={confirmingDelete}
        title="Delete this candidate?"
        body="This candidate and their resume will be deleted. You can't undo this."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onClose={() => setConfirmingDelete(false)}
      />
    </div>
  );
}
