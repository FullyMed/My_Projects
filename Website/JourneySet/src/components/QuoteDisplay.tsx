import React, { useState, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { getRandomQuote } from '../data/quotes';
import { Quote as QuoteType } from '../types';
import { storage } from '../utils/storage';

interface QuoteDisplayProps {
  compact?: boolean;
}

const QuoteDisplay: React.FC<QuoteDisplayProps> = ({ compact = false }) => {
  const [quote, setQuote] = useState<QuoteType>(getRandomQuote());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshQuote = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setQuote(getRandomQuote());
      setIsRefreshing(false);
    }, 200);
  };

  useEffect(() => {
    const lastQuoteDate = storage.load<string>('journeyset:v1:lastQuoteDate', '');
    const today = new Date().toDateString();
    if (lastQuoteDate !== today) {
      setQuote(getRandomQuote());
      storage.save('journeyset:v1:lastQuoteDate', today);
    }
  }, []);

  // The narrow sidebar has no room for it.
  if (compact) return null;

  return (
    <figure className="mt-auto pt-8 px-4 [@media(max-height:760px)]:hidden">
      <blockquote className={`text-sm font-medium leading-relaxed transition-opacity duration-200 ${isRefreshing ? 'opacity-0' : ''}`}>
        "{quote.text}"
      </blockquote>
      <figcaption className="flex items-center justify-between gap-2 mt-1 text-[0.8125rem] text-fg/80">
        <span className="min-w-0">{quote.author !== 'Unknown' && quote.author}</span>
        <button onClick={refreshQuote} className="icon-btn icon-btn-sm -mr-2" title="New quote" aria-label="Show another quote">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
        </button>
      </figcaption>
    </figure>
  );
};

export default QuoteDisplay;
