import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

/** The mark: a T whose crossbar is a highlighter stroke. The same drawing is
 * in app/_lib/icon-badge.tsx for the favicons; change both together. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap font-bold tracking-tight ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 32 32" className="h-7 w-7 shrink-0">
        <rect x="0.5" y="0.5" width="31" height="31" rx="6" className="fill-ink dark:stroke-border-strong" />
        <path d="M13.4 12h5.2v14h-5.2z" fill="#fff" />
        <path d="M5.6 7.4 26 6l.8 6.2L6.2 13.6z" className="fill-pen-1" />
      </svg>
      Talent AI
    </span>
  );
}

/** Loading indicator. Standalone it's announced as "Loading" to screen
 * readers; inside something that already says what's happening (a button
 * reading "Uploading..."), pass `decorative` so it isn't announced twice. */
export function Spinner({
  className = "h-4 w-4",
  decorative = false,
}: {
  className?: string;
  decorative?: boolean;
}) {
  return (
    <svg
      className={`animate-[spin_0.7s_linear_infinite] ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      {...(decorative ? { "aria-hidden": true } : { role: "status", "aria-label": "Loading" })}
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.2" />
      <path
        d="M22 12a10 10 0 0 0-10-10"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** A sheet of paper. Don't put one inside another; use a line instead. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-sheet bg-surface shadow-sheet ${className}`}>{children}</div>;
}

/** The page's title, with an optional way back above it and buttons beside it. */
export function PageHeader({
  title,
  description,
  back,
  children,
}: {
  title: string;
  description?: ReactNode;
  back?: { href: string; label: string };
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && (
          <a
            href={back.href}
            className="-ml-1 mb-1 inline-flex min-h-8 items-center gap-1.5 rounded-control px-1 text-sm text-muted hover:text-foreground"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M13 8H3m4-4L3 8l4 4" />
            </svg>
            {back.label}
          </a>
        )}
        <h1 className="display text-2xl break-words sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-prose text-muted">{description}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

/** The look of a button, also for links that act like one. min-h-10 keeps even
 * the compact ones a comfortable tap target. The press scale is skipped for
 * reduced motion and for disabled buttons. */
export function buttonClass(variant: ButtonVariant = "primary", className = "") {
  const base =
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-control px-4 py-2 text-sm font-semibold whitespace-nowrap transition-[background-color,color,border-color,transform] duration-150 ease-snappy motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";
  const variants = {
    primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
    secondary: "border border-border-strong bg-surface text-foreground hover:bg-surface-hover",
    ghost: "text-muted hover:text-foreground hover:bg-surface-hover",
    danger: "border border-danger/50 bg-surface text-danger hover:bg-danger/10",
  };
  return `${base} ${variants[variant]} ${className}`;
}

export function Button({
  loading,
  variant = "primary",
  className = "",
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; variant?: ButtonVariant }) {
  return (
    <button className={buttonClass(variant, className)} disabled={disabled || loading} {...props}>
      {loading && <Spinner className="h-4 w-4" decorative />}
      {children}
    </button>
  );
}

// 16px text on phones: iOS zooms the page when you focus a field with
// anything smaller. 14px from the sm breakpoint up.
const fieldClass =
  "w-full rounded-control border border-border-strong bg-surface px-3.5 py-2.5 text-base text-foreground placeholder:text-muted transition-colors hover:border-foreground focus:border-accent sm:text-sm";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${fieldClass} ${className}`} {...props} />;
}

export function Textarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${fieldClass} ${className}`} {...props} />;
}

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative block">
      <select className={`${fieldClass} appearance-none truncate pr-9 ${className}`} {...props} />
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-muted"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m4 6 4 4 4-4" />
      </svg>
    </span>
  );
}

/** A visible label above a form control, with optional help text under it.
 * Placeholders only show an example; the label is what names the field. */
export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-foreground">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs leading-relaxed text-muted">{hint}</p>}
    </div>
  );
}

/** A skill. Pass `pen` (1 to 5, from lib/marks.ts) when the job asks for it. */
export function Badge({ children, pen }: { children: ReactNode; pen?: number }) {
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 text-xs font-medium ${
        pen
          ? `mark mark-${pen} !m-0 !px-1.5 !py-0.5`
          : "rounded-sheet border border-border text-foreground"
      }`}
    >
      {children}
    </span>
  );
}

/** How far a score or a limit has got, drawn as one highlighter stroke. The
 * number always stands next to it in text, so it's hidden from screen readers. */
export function Meter({
  value,
  tone = "pen",
  className = "h-2",
}: {
  value: number;
  tone?: "pen" | "danger";
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={`stroke block w-full overflow-hidden bg-surface-hover ring-1 ring-border ring-inset ${className}`}>
      <span
        className={`stroke grow-bar block h-full ${tone === "danger" ? "bg-danger" : "bg-pen-1"}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </span>
  );
}

/** role="alert" so screen readers announce the error as soon as it appears. */
export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-sheet border border-danger/50 bg-surface px-3 py-2.5 text-sm text-danger"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="10" cy="10" r="8" />
        <path d="M10 6v4.5M10 14h.01" />
      </svg>
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** For a page or list that couldn't load: says why, and offers another try. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <ErrorText>{message}</ErrorText>
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/** The empty desk: a few blank sheets, and what to do next. */
export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 rounded-sheet border border-dashed border-border-strong px-6 py-12 text-center">
      <svg aria-hidden="true" viewBox="0 0 88 72" className="mb-4 h-18 w-22" fill="none" strokeWidth="1.5">
        <g className="fill-surface stroke-border-strong">
          <path d="m12 16 34-6 9 50-34 6z" />
          <path d="m35 9 35 4-6 51-35-4z" />
          <path d="M26 6h36v52H26z" />
        </g>
        <path d="M32 24h20M32 32h24M32 40h16" className="stroke-border-strong" strokeLinecap="round" />
        <path d="M32 14h14" className="stroke-pen-1" strokeWidth="6" />
      </svg>
      <p className="font-semibold text-foreground">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted">{description}</p>}
    </div>
  );
}
