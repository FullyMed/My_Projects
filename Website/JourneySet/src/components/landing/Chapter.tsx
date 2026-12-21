import React from 'react';

interface ChapterProps {
  id: string;
  /** adds the section's own layout, `.land-<layout>` in index.css */
  layout: string;
  headingId: string;
  children: React.ReactNode;
}

/**
 * One section of the landing page. On screens tall enough it stays pinned for
 * a while, so there's time to try the example before the 3D week moves on.
 */
const Chapter: React.FC<ChapterProps> = ({ id, layout, headingId, children }) => (
  <section id={id} data-chapter aria-labelledby={headingId} className="land-chapter">
    <div className={`land-pin land-${layout}`}>{children}</div>
  </section>
);

export default Chapter;
