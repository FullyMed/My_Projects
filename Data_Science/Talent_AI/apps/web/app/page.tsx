import type { Metadata } from "next";
import { PileDemo } from "@/components/PileDemo";
import { buttonClass, Logo } from "@/components/ui";
import { EXAMPLE_REVIEW, SAME_MEANING } from "@/lib/example";
import { SITE_DESCRIPTION, SITE_URL } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Talent AI",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Any",
};

// Ink on the yellow field. The app's own primary button turns yellow in dark
// mode, where the field is dark, so the same class works in both.
const signUp = buttonClass("primary", "min-h-12 px-6 text-base");

function ReviewList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="text-sm font-bold">{title}</h3>
      <ul className="mt-1.5 flex flex-col gap-2">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** Made-up details that get blacked out as you scroll to them. */
function BlackedOut({ children }: { children: string }) {
  return (
    <span className="relative inline-block">
      {children}
      <span className="redacted scroll-redact absolute -inset-x-1 inset-y-0" />
    </span>
  );
}

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-sheet"
      >
        Skip to main content
      </a>

      <div className="overflow-hidden bg-field text-field-foreground">
        <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Logo className="text-lg" />
          <nav aria-label="Account" className="flex items-center gap-1 sm:gap-3">
            <a
              href="/login"
              className="inline-flex min-h-11 items-center rounded-control px-3 text-sm font-semibold underline-offset-4 hover:underline"
            >
              Log in
            </a>
            <a href="/signup" className={buttonClass("primary", "min-h-11")}>
              Sign up
            </a>
          </nav>
        </header>

        <main id="main" tabIndex={-1} className="outline-none">
          <PileDemo>
            <h1 className="display text-[clamp(2.75rem,1.6rem+4.4vw,5.25rem)]">
              See which candidates <mark className="mark mark-field draw-mark">fit the job</mark>
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-field-muted">
              Upload resumes and paste a job description. Talent AI ranks them by what they mean,
              not just the words they share.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              <a href="/signup" className={signUp}>
                Sign up free
              </a>
              <p className="text-sm text-field-muted">Up to 10 resumes and 3 jobs on the Trial plan.</p>
            </div>
          </PileDemo>
        </main>
      </div>

      <section className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:py-32">
        <h2 className="display max-w-[16ch] text-[clamp(2rem,1.4rem+2.4vw,3.5rem)]">
          People rarely use your words
        </h2>
        <p className="mt-5 max-w-[60ch] text-lg text-muted">
          A keyword search for &quot;prepare budgets&quot; skips the person who wrote a spending
          plan. These are the lines our ranking model picked as the closest match.
        </p>
        <table className="mt-12 w-full border-collapse text-left lg:mt-16">
          <thead className="text-sm text-muted">
            <tr>
              <th scope="col" className="w-1/2 pr-4 pb-3 font-medium">The job ad says</th>
              <th scope="col" className="pb-3 pl-4 font-medium">The resume says</th>
            </tr>
          </thead>
          <tbody className="text-[clamp(1.125rem,0.8rem+1.35vw,2rem)] leading-tight">
            {SAME_MEANING.map(({ job, resume, pen }) => (
              <tr key={job} className="border-t border-border-strong">
                <td className="py-5 pr-4 align-baseline font-semibold lg:py-7">
                  <mark className={`mark mark-${pen} scroll-mark`}>{job}</mark>
                </td>
                <td className="resume-serif py-5 pl-4 align-baseline lg:py-7">
                  <mark className={`mark mark-${pen} scroll-mark`}>{resume}</mark>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="border-y border-border bg-surface">
        <div className="mx-auto grid w-full max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20 lg:py-28">
          <div>
            <h2 className="display text-[clamp(2rem,1.5rem+1.8vw,3rem)]">
              A second reader for your shortlist
            </h2>
            <p className="mt-5 max-w-[48ch] text-lg text-muted">
              Ask for an AI review of any candidate. You get their strengths, their gaps and
              questions for the interview. It can be wrong, so the decision stays with you.
            </p>
          </div>
          <figure>
            <div className="grid gap-6 border-t-2 border-foreground pt-6 leading-relaxed sm:grid-cols-2 sm:gap-x-10">
              <ReviewList title="Strengths" items={EXAMPLE_REVIEW.strengths} />
              <div className="flex flex-col gap-6">
                <ReviewList title="Gaps" items={EXAMPLE_REVIEW.gaps} />
                <ReviewList title="Ask in the interview" items={EXAMPLE_REVIEW.questions} />
              </div>
            </div>
            <figcaption className="mt-6 text-sm text-muted">
              Part of a real AI review of the made-up software developer above. It wonders whether
              PostgreSQL counts as SQL. It does, which is why you check.
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20 lg:py-32">
        <div
          role="img"
          aria-label="The top of a resume with the name, email address and phone number blacked out"
          className="resume-times order-last rounded-sheet bg-surface px-6 pt-8 pb-10 shadow-sheet sm:px-10 lg:order-none"
        >
          <p className="text-3xl font-bold">
            <BlackedOut>Mei-Ling Chen</BlackedOut>
          </p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <BlackedOut>mei.ling@example.com</BlackedOut>
            <BlackedOut>0912-345-678</BlackedOut>
          </p>
          <p className="mt-6 border-t border-border pt-5 text-xl font-bold">Senior bookkeeper</p>
          <p className="mt-1 text-lg leading-relaxed">
            Nine years in manufacturing. Finished month-end in four days, down from nine.
          </p>
        </div>
        <div>
          <h2 className="display text-[clamp(2rem,1.5rem+1.8vw,3rem)]">The work counts, not the name</h2>
          <p className="mt-5 max-w-[48ch] text-lg text-muted">
            Before ranking or an AI review, we black out the names, email addresses and phone
            numbers we can find. We can miss some, especially unusual name formats.
          </p>
          <p className="mt-4 max-w-[48ch] text-lg text-muted">
            Your candidates stay yours. Other companies on Talent AI can&apos;t see them.
          </p>
        </div>
      </section>

      <section className="bg-field text-field-foreground">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-start gap-8 px-4 py-16 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:py-24">
          <h2 className="display max-w-[14ch] text-[clamp(2.25rem,1.5rem+3.2vw,4.25rem)]">
            Try it on your own pile
          </h2>
          <a href="/signup" className={signUp}>
            Sign up free
          </a>
        </div>
        <footer className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-field-line px-4 py-6 text-sm sm:px-6">
          <Logo />
          <nav aria-label="Legal" className="flex gap-6">
            <a href="/terms" className="inline-flex min-h-10 items-center rounded-sm underline-offset-4 hover:underline">
              Terms of Use
            </a>
            <a href="/privacy" className="inline-flex min-h-10 items-center rounded-sm underline-offset-4 hover:underline">
              Privacy Policy
            </a>
          </nav>
        </footer>
      </section>
    </>
  );
}
