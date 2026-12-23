import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { anotherQuote, quoteOfTheDay } from '../data/quotes';
import { useToday } from '../hooks/useToday';
import { Quote } from '../types';

const QuoteDisplay: React.FC = () => {
  const today = useToday();
  /** Set by the button. The next day starts with that day's quote again. */
  const [picked, setPicked] = useState<{ quote: Quote; day: Date } | null>(null);
  const quote = picked?.day === today ? picked.quote : quoteOfTheDay(today);

  return (
    <figure className="mt-auto pt-8 px-4 [@media(max-height:760px)]:hidden">
      <blockquote key={quote.text} className={`text-sm font-medium leading-relaxed ${picked ? 'quote-enter' : ''}`}>
        "{quote.text}"
      </blockquote>
      <figcaption className="flex items-center justify-between gap-2 mt-1 text-[0.8125rem] text-fg/80">
        <span className="min-w-0">{quote.author !== 'Unknown' && quote.author}</span>
        <button
          onClick={() => setPicked({ quote: anotherQuote(quote), day: today })}
          className="icon-btn icon-btn-sm -mr-2"
          title="New quote"
          aria-label="Show another quote"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
        </button>
      </figcaption>
    </figure>
  );
};

export default QuoteDisplay;
