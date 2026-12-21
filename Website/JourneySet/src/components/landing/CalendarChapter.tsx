import React from 'react';
import { AlertCircle, Check } from 'lucide-react';
import Chapter from './Chapter';
import { FlatMonth } from './FlatWeek';

const TIMES = ['13:00', '14:00', '15:00'];

interface CalendarChapterProps {
  date: Date;
  dentistTime: string;
  coffeeTime: string;
  onCoffeeTime: (time: string) => void;
  flat: boolean;
}

/** Two events to try. At the same time they bump, and the app's warning shows. */
const CalendarChapter: React.FC<CalendarChapterProps> = ({ date, dentistTime, coffeeTime, onCoffeeTime, flat }) => (
  <Chapter id="calendar" layout="calendar" headingId="calendar-title">
    <div className="land-words">
      <h2 id="calendar-title" className="land-title">See the whole month</h2>
      <p className="land-text">
        Keep appointments and plans on one calendar. JourneySet warns you when two events land on the same time.
      </p>
    </div>
    <div data-stage className="land-stage">{flat && <FlatMonth date={date} />}</div>
    <section aria-label="Two example events" className="land-example land-glass rounded-3xl p-4 xs:p-5">
      <h3 className="text-base font-bold">Two example events today</h3>
      <p className="mt-2 flex justify-between text-base font-medium">
        Dentist <span className="font-normal tabular-nums">{dentistTime}</span>
      </p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
        <span id="coffee-label" className="text-base font-medium py-2">Coffee with Sam</span>
        <div role="group" aria-labelledby="coffee-label" className="flex gap-1.5">
          {TIMES.map(time => (
            <button
              key={time}
              type="button"
              onClick={() => onCoffeeTime(time)}
              aria-pressed={time === coffeeTime}
              className={`px-3 xs:px-3.5 min-h-[44px] rounded-full text-sm font-semibold tabular-nums transition duration-200 cursor-pointer ${
                time === coffeeTime ? 'bg-land-ink text-land-bg' : 'bg-land-ink/10 hover:bg-land-ink/20'
              }`}
            >
              {time}
            </button>
          ))}
        </div>
      </div>
      <p role="status" className="mt-3 flex items-start gap-2 text-sm font-medium min-h-[2.5rem]">
        {coffeeTime === dentistTime ? (
          <>
            <AlertCircle className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
            <span>You already have &quot;Dentist&quot; at this time. Pick another time for coffee.</span>
          </>
        ) : (
          <>
            <Check className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
            <span>Both events fit.</span>
          </>
        )}
      </p>
    </section>
  </Chapter>
);

export default CalendarChapter;
