import React, { useEffect, useRef } from 'react';

/** How far away (px) the pointer starts to pull, and how strongly. */
const REACH = 70;
const PULL = 0.32;

/**
 * Pulls whatever is inside towards a nearby mouse pointer. Mouse only: touch
 * screens and reduced motion get a plain, still button. The wrapper moves, not
 * the button, so the button keeps its own press effect.
 */
const Magnetic: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const allowed = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    let x = 0;
    let y = 0;
    let pulled = false;

    const move = (event: PointerEvent) => {
      if (!allowed.matches) return;
      const box = el.getBoundingClientRect();
      // The box already includes the current pull; take it off to get home.
      const dx = event.clientX - (box.left - x + box.width / 2);
      const dy = event.clientY - (box.top - y + box.height / 2);
      const near = Math.abs(dx) < box.width / 2 + REACH && Math.abs(dy) < box.height / 2 + REACH;
      if (!near && !pulled) return;
      pulled = near;
      x = near ? dx * PULL * 0.6 : 0;
      y = near ? dy * PULL : 0;
      el.style.transform = near ? `translate3d(${x}px, ${y}px, 0)` : '';
    };

    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);

  return (
    <span ref={ref} className={`magnetic inline-flex ${className}`}>
      {children}
    </span>
  );
};

export default Magnetic;
