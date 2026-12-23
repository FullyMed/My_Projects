"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { apiFetch, errorMessage } from "@/lib/api";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Input,
  LoadError,
  PageHeader,
  Spinner,
} from "@/components/ui";

const PAGE_SIZE = 20;

const MB = 1024 * 1024;
const MAX_FILE_BYTES = 10 * MB; // the API's own limit (routers/candidates.py)
// Cloud Run refuses a request over 32 MB, or one that runs past 300 seconds,
// and the browser can only report that as "couldn't reach the server". So a
// big pick goes up in several requests.
const MAX_BATCH_BYTES = 25 * MB;
const MAX_BATCH_FILES = 10;
const TOO_BIG = "That file is over the 10 MB limit.";

type Candidate = {
  id: string;
  source_path: string;
  category: string | null;
  skills: string[];
  education: string[];
  experience: string[];
  created_at: string;
};

type BulkResult = { filename: string; status: "ok" | "error"; detail?: string };

function toBatches(files: File[]): File[][] {
  const batches: File[][] = [];
  let bytes = 0;
  for (const file of files) {
    const current = batches.at(-1);
    if (!current || current.length === MAX_BATCH_FILES || bytes + file.size > MAX_BATCH_BYTES) {
      batches.push([file]);
      bytes = file.size;
    } else {
      current.push(file);
      bytes += file.size;
    }
  }
  return batches;
}

export default function CandidatesPage() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bulkResults, setBulkResults] = useState<BulkResult[] | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Dropped files skip the input's accept= filter, so check them here.
  function pickFiles(list: FileList | null) {
    const picked = Array.from(list ?? []);
    const pdfs = picked.filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    setError(
      pdfs.length < picked.length ? "Only PDF files can be uploaded, so we left the others out." : null,
    );
    setFiles(pdfs);
  }

  const loadCandidates = useCallback(async (atOffset: number) => {
    try {
      const data = await apiFetch<Candidate[]>(
        // One more than a page, to know whether there is a next page.
        `/candidates?limit=${PAGE_SIZE + 1}&offset=${atOffset}`,
      );
      setCandidates(data.slice(0, PAGE_SIZE));
      setHasMore(data.length > PAGE_SIZE);
      setListError(null);
    } catch (err) {
      setListError(errorMessage(err));
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    // Every setState in there comes after an await, which the rule can't see.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCandidates(0);
  }, [loadCandidates]);

  function goTo(newOffset: number) {
    setOffset(newOffset);
    setLoadingList(true);
    return loadCandidates(newOffset);
  }

  function uploadBody(field: "file" | "files", batch: File[]) {
    const formData = new FormData();
    for (const f of batch) formData.append(field, f);
    if (category) formData.append("category", category);
    return formData;
  }

  async function uploadMany() {
    const results: BulkResult[] = files
      .filter((f) => f.size > MAX_FILE_BYTES)
      .map((f) => ({ filename: f.name, status: "error", detail: TOO_BIG }));

    for (const batch of toBatches(files.filter((f) => f.size <= MAX_FILE_BYTES))) {
      try {
        results.push(
          ...(await apiFetch<BulkResult[]>("/candidates/upload/bulk", {
            method: "POST",
            body: uploadBody("files", batch),
          })),
        );
      } catch (err) {
        // Earlier batches are saved already, so report this one and go on.
        const detail = errorMessage(err);
        results.push(...batch.map((f): BulkResult => ({ filename: f.name, status: "error", detail })));
      }
      setBulkResults([...results]);
    }
    setBulkResults(results);
  }

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    if (files.length === 0) return;
    setUploading(true);
    setError(null);
    setBulkResults(null);

    try {
      if (files.length > 1) {
        await uploadMany();
      } else if (files[0].size > MAX_FILE_BYTES) {
        setError(TOO_BIG);
        return;
      } else {
        await apiFetch("/candidates/upload", { method: "POST", body: uploadBody("file", files) });
      }
      setFiles([]);
      // Clear the native input too, or choosing the same file again fires no change event.
      if (fileInputRef.current) fileInputRef.current.value = "";
      setCategory("");
      await goTo(0);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Candidates"
        description="Upload resumes here, then rank them against any of your jobs."
      />

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[21rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          <Card className="p-5">
            <form onSubmit={handleUpload} className="flex flex-col gap-4">
              {/* The input stays in the page (sr-only, not display:none) so it can
              take keyboard focus; the label around it shows the focus ring. */}
              <label
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  pickFiles(event.dataTransfer.files);
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-sheet border border-dashed px-4 py-10 text-center transition-colors focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent hover:border-accent hover:bg-surface-hover ${
                  dragging ? "border-accent bg-pen-1/20" : "border-border-strong"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  className="sr-only"
                  onChange={(event) => pickFiles(event.target.files)}
                />
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="mb-1 h-6 w-6 text-muted"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 16V4m0 0-4 4m4-4 4 4" />
                  <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                </svg>
                <span className="max-w-full truncate text-sm font-semibold text-foreground">
                  {files.length === 0
                    ? "Choose resume PDFs, or drop them here"
                    : files.length === 1
                      ? files[0].name
                      : `${files.length} files selected`}
                </span>
                <span className="text-xs text-muted">
                  PDF files up to 10 MB each. You can pick several at once.
                </span>
              </label>
              <Field
                label="Category (optional)"
                htmlFor="candidate-category"
                hint="Shown in place of the candidate's name, e.g. Engineering."
              >
                <Input
                  id="candidate-category"
                  placeholder="Engineering"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                />
              </Field>
              <Button type="submit" loading={uploading} disabled={files.length === 0} className="w-full">
                {uploading
                  ? "Uploading..."
                  : files.length > 1
                    ? `Upload ${files.length} resumes`
                    : "Upload resume"}
              </Button>
            </form>

            {bulkResults && (
              <ul className="reveal mt-4 flex flex-col gap-2 border-t border-border pt-4 text-sm">
                {bulkResults.map((r, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      className={`mt-0.5 h-4 w-4 shrink-0 ${r.status === "ok" ? "text-success" : "text-danger"}`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {r.status === "ok" ? (
                        <path d="m5 10.5 3.5 3.5L15 6.5" />
                      ) : (
                        <path d="m6 6 8 8m0-8-8 8" />
                      )}
                    </svg>
                    <span className="min-w-0">
                      <span className="sr-only">{r.status === "ok" ? "Uploaded: " : "Not uploaded: "}</span>
                      <span className="break-all text-foreground">{r.filename}</span>
                      {r.detail && <span className="block text-xs text-muted">{r.detail}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {error && <ErrorText>{error}</ErrorText>}
        </div>

        <section aria-label="Your candidates" className="flex min-w-0 flex-col gap-4">
          {loadingList ? (
            <div className="flex justify-center py-12">
              <Spinner className="h-6 w-6 text-muted" />
            </div>
          ) : listError ? (
            <LoadError message={listError} onRetry={() => goTo(offset)} />
          ) : candidates.length === 0 && offset === 0 ? (
            <EmptyState
              title="No candidates yet"
              description="Upload a resume above and it will show up here."
            />
          ) : (
            <>
              <Card className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted">
                      <th scope="col" className="px-4 py-3 font-medium sm:px-5">
                        Category
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Skills
                      </th>
                      <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">
                        Uploaded
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.map((candidate) => (
                      <tr
                        key={candidate.id}
                        className="border-b border-border transition-colors last:border-0 hover:bg-surface-hover"
                      >
                        <td className="px-0 py-0 align-top">
                          <a
                            href={`/dashboard/candidates/${candidate.id}`}
                            className="block min-w-32 px-4 py-3.5 sm:px-5 font-semibold underline-offset-4 hover:underline"
                          >
                            {candidate.category ?? "Uncategorized"}
                          </a>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap gap-1">
                            {candidate.skills.slice(0, 5).map((skill) => (
                              <Badge key={skill}>{skill}</Badge>
                            ))}
                            {candidate.skills.length > 5 && (
                              <span className="px-1 text-xs text-muted">
                                +{candidate.skills.length - 5} more
                              </span>
                            )}
                            {candidate.skills.length === 0 && <span className="text-muted">None found</span>}
                          </div>
                        </td>
                        <td className="hidden whitespace-nowrap px-4 py-3.5 align-top text-muted tabular-nums sm:table-cell">
                          {new Date(candidate.created_at).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
              {/* Only worth showing once there's more than one page. */}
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
