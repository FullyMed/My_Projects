---
name: Talent AI
description: A pile of resumes, marked up with highlighters and sorted.
colors:
  desk: "#E9ECF0"
  sheet: "#FFFFFF"
  sheet-hover: "#F2F4F7"
  ink: "#15171C"
  muted: "#535A66"
  border: "#D2D7DF"
  border-strong: "#8D95A3"
  pen-blue: "#1746D1"
  danger: "#B91C1C"
  success: "#146C37"
  field: "#F7EC32"
  field-mark: "#DDCF00"
  desk-dark: "#121418"
  sheet-dark: "#1C1F25"
  sheet-hover-dark: "#262A32"
  foreground-dark: "#F1F2F4"
  muted-dark: "#A8AFBB"
  border-dark: "#333842"
  border-strong-dark: "#6D7584"
  pen-blue-dark: "#9AB8FF"
  danger-dark: "#FF938A"
  success-dark: "#6FDC97"
  field-dark: "#16191E"
  highlighter-1-yellow: "#F8EC3E"
  highlighter-2-pink: "#FFAFD0"
  highlighter-3-green: "#9FECB0"
  highlighter-4-blue: "#A3DCFF"
  highlighter-5-orange: "#FFC68A"
typography:
  display:
    fontFamily: "Special Gothic"
    fontSize: "clamp(2.75rem, 1.6rem + 4.4vw, 5.25rem)"
    fontWeight: 700
    fontStretch: "112%"
    lineHeight: 1.02
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Special Gothic"
    fontSize: "1.875rem"
    fontWeight: 700
  body:
    fontFamily: "Special Gothic"
    fontSize: "1rem"
    fontWeight: 400
  resume:
    fontFamily: "Georgia, Times New Roman or Arial"
    fontSize: "0.9375rem"
rounded:
  sheet: "3px"
  control: "7px"
---

# Design: the marked-up pile

Before software, a recruiter printed the resumes, went through them with a
highlighter and sorted the pile. The interface is that desk: white sheets on
gray, black ink, one blue pen, five highlighters. Tokens are in
`apps/web/app/globals.css`; shared parts are in `apps/web/components/ui.tsx`.

## Color, and what each one means

- **Highlighters** mean "the job asks for this, and here it is". One color per
  required skill, the same on the ranking, the job ad and the resume
  (`lib/marks.tsx`). Always ink text on top, in both themes. Yellow alone also
  marks "you're here" (the page tabs, the ranking method) and fills meters.
- **Blue pen** is for text links, focus rings and form focus. Nothing else.
- **Ink** is the one main button. In dark mode ink would vanish, so the main
  button turns yellow.
- **Red** is for errors, deleting and what's missing.
- **The yellow field** belongs to the home page's opening and closing, the
  login pages, the 404 and the top of the legal pages. In dark mode it goes
  dark and the yellow stays in the marks. It never appears in the dashboard.

## Type

Special Gothic, self-hosted by `next/font`, with its width axis: `.display`
sets it wide and bold for page titles, rank numbers and headlines. Text that
comes from a resume is set in the fonts people really use for resumes
(`.resume-serif`, `.resume-times`, `.resume-sans`); all are system fonts. Job
ads and everything we write stay in Special Gothic. Scores, dates and amounts
use `tabular-nums`.

## Shape and depth

Paper has square corners (`rounded-sheet`); only things you press are rounded
(`rounded-control`). A `Card` is a sheet with one soft shadow. Never put a
sheet inside a sheet: divide it with lines (`divide-y divide-border`). No
one-sided colored borders, gradients or small headings above headings.

## Layout

- Dashboard pages are 72rem wide, two columns from `lg`: the work in the wide
  one, the context in the narrow one. The order in the page is the order on a
  phone: ranking before job ad, AI review before resume text.
- The base grid needs `grid-cols-1`, or a wide table pushes phones sideways.
- The home page is 80rem wide. On large screens the example's sheets hang
  lower the worse they match; on phones they stack, and only the first ones
  show their lines in full.

## Motion

1. **The pile re-sorts** when you pick another job on the home page. The
   sheets really change order; the movement is played back afterwards.
2. **Highlighter strokes draw** on the home page, on load, on a job change and
   on scroll.
3. **Match bars draw** like a marker stroke when a ranking appears.

Plus 150ms press feedback on buttons and a 200ms `.reveal` for something you
asked for. Reduced motion keeps only fades. The scroll-drawn highlights are
light mode only: stopping halfway would leave ink text on a dark page.

## The mark

A T whose crossbar is a highlighter stroke, on an ink square. It's drawn twice:
`Logo` in `components/ui.tsx` and `app/_lib/icon-badge.tsx`. Change both.
