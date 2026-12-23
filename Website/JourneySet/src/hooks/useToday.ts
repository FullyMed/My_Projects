import { useEffect, useState } from 'react';
import { isSameDay, startOfDay } from 'date-fns';

/** Today's date (at midnight). It moves on by itself in a tab that stays open overnight. */
export const useToday = (): Date => {
  const [today, setToday] = useState(() => startOfDay(new Date()));

  useEffect(() => {
    const check = () => {
      const now = new Date();
      setToday(prev => (isSameDay(prev, now) ? prev : startOfDay(now)));
    };
    // Checking every minute also works after the computer was asleep at midnight.
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  return today;
};
