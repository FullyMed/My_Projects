import React, { useEffect, useRef, useState } from 'react';
import type { Quality, SceneState, WeekScene } from '../../three/weekScene';

interface WeekCanvasProps {
  date: Date;
  state: SceneState;
  /** 3D isn't available here, so the page has to draw plain panes instead */
  onFail: () => void;
}

/** Phones, tablets and small computers start with the lighter scene. */
const pickQuality = (): Quality => {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const weak =
    window.matchMedia('(pointer: coarse)').matches ||
    (nav.deviceMemory ?? 8) <= 4 ||
    (nav.hardwareConcurrency ?? 8) <= 4 ||
    nav.connection?.saveData === true;
  return weak ? 'lite' : 'full';
};

/**
 * Turns the scroll position into a place in the scene. Every section with
 * `data-chapter` holds one pose while it's pinned, and the scene moves to the
 * next pose while the page scrolls from one section to the next.
 */
const followPage = (page: HTMLElement, still: boolean) => {
  const chapters = [...page.querySelectorAll<HTMLElement>('[data-chapter]')].map(section => ({
    section,
    stage: section.querySelector<HTMLElement>('[data-stage]') ?? section,
    words: section.querySelector<HTMLElement>('.land-chapter .land-words'),
    start: 0,
    end: 0,
  }));
  const covers = [...page.querySelectorAll<HTMLElement>('[data-cover]')];

  const measure = () => {
    chapters.forEach(chapter => {
      const pin = chapter.section.querySelector<HTMLElement>('.land-pin') ?? chapter.section;
      chapter.start = chapter.section.getBoundingClientRect().top + window.scrollY;
      chapter.end = chapter.start + chapter.section.offsetHeight - pin.offsetHeight;
    });
    return chapters.map(({ stage }) => ({ width: stage.offsetWidth, height: stage.offsetHeight }));
  };

  const middleOf = (el: HTMLElement) => {
    const box = el.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  };

  const locate = () => {
    const y = window.scrollY;
    let i = 0;
    while (i < chapters.length - 1 && y >= chapters[i + 1].start) i++;
    const here = chapters[i];
    const next = chapters[i + 1];
    let t = 0;
    if (next) {
      const leave = Math.max(here.end, next.start - window.innerHeight);
      t = Math.min(1, Math.max(0, (y - leave) / Math.max(1, next.start - leave)));
      if (still) t = Math.round(t);
    }
    const a = middleOf(here.stage);
    const b = next && t > 0 ? middleOf(next.stage) : a;
    return { at: i + t, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };

  /**
   * A section's words fade in as it arrives, because the panes are still on
   * their way across the screen. (Not the cards: fading would undo their glass.)
   */
  const fadeWords = () =>
    chapters.forEach(({ words, start }) => {
      const away = (start - window.scrollY) / window.innerHeight;
      if (words) words.style.opacity = String(Math.min(1, Math.max(0, (0.6 - away) / 0.35)));
    });
  const showWords = () => chapters.forEach(({ words }) => words?.style.removeProperty('opacity'));

  /** Is a solid section hiding the whole canvas? */
  const isCovered = () =>
    covers.some(el => {
      const box = el.getBoundingClientRect();
      return box.top <= 0 && box.bottom >= window.innerHeight;
    });

  return { stages: chapters.map(c => c.stage), measure, locate, isCovered, fadeWords, showWords };
};

/**
 * The 3D week behind the whole landing page. It loads after the text and
 * buttons are on screen, and rests while a solid section covers it.
 */
const WeekCanvas: React.FC<WeekCanvasProps> = ({ date, state, onFail }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<WeekScene | null>(null);
  const stateRef = useRef(state);
  const failRef = useRef(onFail);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    failRef.current = onFail;
  }, [onFail]);

  useEffect(() => {
    stateRef.current = state;
    sceneRef.current?.setState(state);
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const page = canvas?.parentElement;
    if (!canvas || !page) return;

    let cancelled = false;
    let scene: WeekScene | null = null;
    const cleanups: (() => void)[] = [];

    const begin = async () => {
      try {
        const [{ WeekScene: Week }] = await Promise.all([
          import('../../three/weekScene'),
          // The day names are drawn with the headline font, so wait for it (briefly).
          Promise.race([
            document.fonts.load("800 96px 'Funnel Display'"),
            new Promise(resolve => setTimeout(resolve, 1500)),
          ]),
        ]);
        if (cancelled) return;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const week = new Week(canvas, {
          date,
          state: stateRef.current,
          quality: pickQuality(),
          still,
          onFail: () => failRef.current(),
        });
        scene = week;
        sceneRef.current = week;

        const follow = followPage(page, still);
        const track = () => {
          const { at, x, y } = follow.locate();
          week.setView(at, x, y);
          if (!still) follow.fadeWords();
          if (follow.isCovered()) week.stop();
          else week.start();
        };
        const fit = () => {
          week.resize(canvas.clientWidth, canvas.clientHeight, follow.measure());
          track();
        };
        fit();
        cleanups.push(follow.showWords);
        const sizes = new ResizeObserver(fit);
        [canvas, page, ...follow.stages].forEach(el => sizes.observe(el));
        cleanups.push(() => sizes.disconnect());

        window.addEventListener('scroll', track, { passive: true });
        cleanups.push(() => window.removeEventListener('scroll', track));

        const themes = new MutationObserver(() => week.refreshTheme());
        themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        cleanups.push(() => themes.disconnect());

        if (import.meta.env.DEV) (window as unknown as { week: WeekScene }).week = week;
        setReady(true);
      } catch (error) {
        console.warn('The 3D week could not start, showing the plain one.', error);
        if (!cancelled) failRef.current();
      }
    };

    const timer = window.setTimeout(begin, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cleanups.forEach(run => run());
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [date]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`land-canvas fixed inset-x-0 top-0 -z-10 w-full pointer-events-none transition-opacity duration-500 ${ready ? 'opacity-100' : 'opacity-0'}`}
    />
  );
};

export default WeekCanvas;
