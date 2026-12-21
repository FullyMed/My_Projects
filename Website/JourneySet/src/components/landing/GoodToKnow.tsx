import React from 'react';

const FACTS = [
  ['It prints', 'Print your week, your goals or a month of events, or save any of them as a PDF.'],
  ['It keeps a copy', "If the server can't be reached, you see the last copy this browser saved, and JourneySet tells you so."],
  ['Your plans stay yours', "Other people who use JourneySet can't see your tasks, goals or events."],
  ['You can leave', 'Delete your account in Settings, and your tasks, goals and events go with it.'],
  ['It costs nothing', "JourneySet is free. There's no paid plan."],
  ['Nothing to install', 'It works in the browser on your phone, tablet or computer.'],
];

/** The plain facts, on a solid colour. The 3D week rests while this covers it. */
const GoodToKnow: React.FC = () => (
  <section data-cover aria-labelledby="facts-title" className="land-solid">
    <div className="land-gutter py-20 lg:py-36 grid gap-y-12 gap-x-[6vw] lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
      <h2 id="facts-title" className="land-title">Good to know</h2>
      <dl className="grid sm:grid-cols-2 gap-x-[4vw] gap-y-10 lg:gap-y-16 lg:pt-3">
        {FACTS.map(([term, detail]) => (
          <div key={term}>
            <dt className="font-display text-2xl lg:text-3xl font-extrabold tracking-tight">{term}</dt>
            <dd className="mt-2 text-base lg:text-lg leading-relaxed max-w-[24rem]">{detail}</dd>
          </div>
        ))}
      </dl>
    </div>
  </section>
);

export default GoodToKnow;
