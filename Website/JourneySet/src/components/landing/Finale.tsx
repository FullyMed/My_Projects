import React from 'react';
import { ArrowRight } from 'lucide-react';
import { FlatWeek } from './FlatWeek';
import Magnetic from './Magnetic';

interface FinaleProps {
  today: number;
  onShowAuth: (mode: 'login' | 'register') => void;
  flat: boolean;
}

/** The end of the page: every pane fills to the top. */
const Finale: React.FC<FinaleProps> = ({ today, onShowAuth, flat }) => (
  <section data-chapter aria-labelledby="finale-title">
    <div className="land-pin land-finale">
      <div className="land-words">
        <h2 id="finale-title" className="land-title">Start with this week</h2>
        <p className="land-text">It's free, and you can delete your account at any time.</p>
        <Magnetic className="mt-6">
          <button
            onClick={() => onShowAuth('register')}
            className="group inline-flex items-center justify-center gap-2 px-6 xs:px-9 min-h-[60px] rounded-full bg-land-ink text-land-bg font-bold text-base xs:text-lg whitespace-nowrap cursor-pointer transition duration-200"
          >
            Create your free account
            <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform duration-200" aria-hidden="true" />
          </button>
        </Magnetic>
      </div>
      <div data-stage className="land-stage">{flat && <FlatWeek today={today} fill={1} />}</div>
    </div>
  </section>
);

export default Finale;
