import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

// No m or w: they're too wide for the other letters' places.
const LETTERS = 'abcdefghiknoprstuvxyz';
const STEP_MS = 38;

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface LetterBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where each letter of the real headline stands, measured from its own box. */
const measure = (element: HTMLElement): LetterBox[] => {
  const node = element.firstChild;
  if (!node) return [];
  const origin = element.getBoundingClientRect();
  const range = document.createRange();
  return Array.from({ length: node.textContent?.length ?? 0 }, (_, i) => {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const { left, top, width, height } = range.getBoundingClientRect();
    return { left: left - origin.left, top: top - origin.top, width, height };
  });
};

/**
 * The headline's letters shuffle and settle from left to right, once, on load.
 * The real headline stays underneath in one piece, invisible, and the letters
 * are laid over it. Wrapping its own letters would drop the kerning and make
 * the line wider. Screen readers and search engines only ever get the words.
 */
const ScrambleText: React.FC<{ text: string }> = ({ text }) => {
  const [settled, setSettled] = useState(() => (prefersStill() ? text.length : 0));
  const [boxes, setBoxes] = useState<LetterBox[]>([]);
  const real = useRef<HTMLSpanElement>(null);
  const done = settled >= text.length;

  useLayoutEffect(() => {
    if (real.current) setBoxes(measure(real.current));
  }, []);

  useEffect(() => {
    if (done) return;
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      // Measured every time, because the font may arrive or the window may change.
      if (real.current) setBoxes(measure(real.current));
      // Hold for a moment, then lock in one letter about every tick.
      if (ticks > 5) setSettled(n => n + 1);
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [done]);

  if (done) return <>{text}</>;

  return (
    <span className="relative block">
      <span ref={real} className="block opacity-0">{text}</span>
      <span aria-hidden="true">
        {boxes.map(({ left, top, width, height }, i) => (
          <span
            key={i}
            className={`absolute flex whitespace-pre ${i < settled ? '' : 'justify-center'}`}
            style={{ left, top, width, height, lineHeight: `${height}px` }}
          >
            {i < settled || text[i] === ' ' ? text[i] : LETTERS[Math.floor(Math.random() * LETTERS.length)]}
          </span>
        ))}
      </span>
    </span>
  );
};

export default ScrambleText;
