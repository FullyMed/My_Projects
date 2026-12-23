/** The example on the home page: five made-up resumes and three made-up jobs.
 *
 * The scores are real. On 2026-12-23 these exact texts went through the app's
 * own ranking (`embed_text` on each, then cosine similarity). So if you change
 * a word in a job or a resume, score them again; don't type in a number.
 * The highlighting is done by hand, and the page says so. */

export type ResumeId = "software" | "bookkeeper" | "analyst" | "supervisor" | "marketing";

/** Phrases to highlight, and which of the five pens (1 to 5) to use. */
type Marks = Record<string, number>;

export type ExampleJob = {
  title: string;
  text: string;
  marks: Marks;
  /** Best match first. */
  ranking: { id: ResumeId; score: number }[];
  evidence: Partial<Record<ResumeId, Marks>>;
};

export const RESUMES: Record<ResumeId, { role: string; past: string; font: string; lines: string[] }> = {
  software: {
    role: "Software developer",
    past: "Six years building web services for retailers.",
    font: "resume-sans",
    lines: [
      "Built the checkout and payment services in Python and PostgreSQL.",
      "Moved 14 services from our own servers to AWS.",
      "Led a team of five and ran the weekly design review.",
      "Wrote guides so support staff could answer technical questions.",
    ],
  },
  bookkeeper: {
    role: "Senior bookkeeper",
    past: "Nine years in manufacturing.",
    font: "resume-times",
    lines: [
      "Finished month-end in four days, down from nine.",
      "Wrote the yearly spending plan with six department heads.",
      "Rebuilt the cash forecast in Excel.",
      "Answered every question in three external audits.",
      "Mentored two juniors.",
    ],
  },
  analyst: {
    role: "Data analyst",
    past: "Four years at a travel company.",
    font: "resume-sans",
    lines: [
      "Wrote SQL to track bookings in 60 cities.",
      "Predicted weekly demand in Python.",
      "Built dashboards that the sales team checks every morning.",
      "Presented findings to the finance team each quarter.",
    ],
  },
  supervisor: {
    role: "Shift supervisor",
    past: "Seven years in supermarkets.",
    font: "resume-serif",
    lines: [
      "Ran a crew of 12 on the evening shift.",
      "Made the rota every week and covered gaps at short notice.",
      "Counted inventory nightly and cut food waste by a third.",
      "Coached 20 new starters.",
      "Beat the branch sales goal four quarters in a row.",
    ],
  },
  marketing: {
    role: "Marketing coordinator",
    past: "Three years at a museum.",
    font: "resume-serif",
    lines: [
      "Planned email campaigns for 40,000 subscribers.",
      "Organized two exhibitions a year.",
      "Wrote web pages and social posts.",
      "Kept the campaign budget in a shared spreadsheet.",
    ],
  },
};

export const JOBS: ExampleJob[] = [
  {
    title: "Backend engineer",
    text: "We're hiring a backend engineer to build and look after the Python services behind our online shop. You need strong Python and SQL, and experience running services on AWS. You'll guide other engineers and explain your decisions to people outside the team.",
    marks: {
      "Python services": 1,
      SQL: 2,
      "running services on AWS": 4,
      "guide other engineers": 3,
      "explain your decisions to people outside the team": 5,
    },
    ranking: [
      { id: "software", score: 65.9 },
      { id: "analyst", score: 33.9 },
      { id: "bookkeeper", score: 16.4 },
      { id: "supervisor", score: 16.3 },
      { id: "marketing", score: 15.2 },
    ],
    evidence: {
      software: {
        Python: 1,
        PostgreSQL: 2,
        "Moved 14 services from our own servers to AWS": 4,
        "Led a team of five": 3,
        "support staff could answer technical questions": 5,
      },
      analyst: { SQL: 2, Python: 1, "Presented findings to the finance team": 5 },
    },
  },
  {
    title: "Accountant",
    text: "We need an accountant who can close the books each month without surprises. You'll prepare budgets, keep the ledger clean and work with our auditors. Strong Excel is a must, and you'll train a junior colleague.",
    marks: {
      "close the books each month": 1,
      "prepare budgets": 2,
      "work with our auditors": 4,
      "Strong Excel": 3,
      "train a junior colleague": 5,
    },
    ranking: [
      { id: "bookkeeper", score: 53.7 },
      { id: "analyst", score: 38.2 },
      { id: "software", score: 26.7 },
      { id: "supervisor", score: 22.3 },
      { id: "marketing", score: 21.4 },
    ],
    evidence: {
      bookkeeper: {
        "Finished month-end in four days": 1,
        "Wrote the yearly spending plan": 2,
        Excel: 3,
        "three external audits": 4,
        "Mentored two juniors": 5,
      },
      supervisor: { "Coached 20 new starters": 5 },
      marketing: { "Kept the campaign budget": 2 },
    },
  },
  {
    title: "Events assistant",
    text: "We need someone to run our newsletter and public events. You'll write to subscribers every month, keep our website and social media up to date, and plan open days from invitations to clean-up. You'll look after a small budget and report on what worked.",
    marks: {
      "write to subscribers every month": 1,
      "website and social media": 2,
      "plan open days": 3,
      "look after a small budget": 4,
      "report on what worked": 5,
    },
    ranking: [
      { id: "marketing", score: 58.9 },
      { id: "software", score: 35.7 },
      { id: "bookkeeper", score: 31.9 },
      { id: "supervisor", score: 24.8 },
      { id: "analyst", score: 22.2 },
    ],
    evidence: {
      marketing: {
        "email campaigns for 40,000 subscribers": 1,
        "Organized two exhibitions a year": 3,
        "web pages and social posts": 2,
        "Kept the campaign budget": 4,
      },
      bookkeeper: { "Wrote the yearly spending plan": 4 },
      analyst: { "Presented findings": 5 },
    },
  },
];

/** The ranking model's best match for each of these job phrases, out of every
 * line in the resumes above (checked 2026-12-23). */
export const SAME_MEANING = [
  { job: "Manage a team", resume: "Led a team of five", pen: 3 },
  { job: "Prepare budgets", resume: "Wrote the yearly spending plan", pen: 2 },
  { job: "Close the books each month", resume: "Finished month-end in four days", pen: 1 },
  { job: "Train new people", resume: "Coached 20 new starters", pen: 4 },
];

/** Word for word from a review the app's AI wrote on 2026-12-23 for the
 * software developer and the backend engineer job. */
export const EXAMPLE_REVIEW = {
  strengths: [
    "Strong experience in Python, having built checkout and payment services.",
    "Leadership experience, having led a team of five and facilitated design reviews, which is beneficial for guiding other engineers.",
  ],
  gaps: ["No explicit mention of SQL experience, which is different from PostgreSQL; a broader SQL skill set may be required."],
  questions: ["How did you handle explaining technical decisions to non-technical stakeholders in your previous roles?"],
};
