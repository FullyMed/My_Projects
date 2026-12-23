import { Quote } from '../types';

/**
 * Four of these are often credited to Gandhi, Churchill, Theodore Roosevelt and
 * Walt Disney, but nobody has found them in anything they said or wrote.
 */
export const quotes: Quote[] = [
  { text: "The future depends on what you do today.", author: "Unknown" },
  { text: "Success is not final, failure is not fatal: it is the courage to continue that counts.", author: "Unknown" },
  { text: "The only impossible journey is the one you never begin.", author: "Tony Robbins" },
  { text: "Don't watch the clock; do what it does. Keep going.", author: "Sam Levenson" },
  { text: "Believe you can and you're halfway there.", author: "Unknown" },
  { text: "The way to get started is to quit talking and begin doing.", author: "Unknown" },
  { text: "Your limitation is only your imagination.", author: "Unknown" },
  { text: "Push yourself, because no one else is going to do it for you.", author: "Unknown" },
  { text: "Great things never come from comfort zones.", author: "Unknown" },
  { text: "Dream it. Wish it. Do it.", author: "Unknown" },
  { text: "Success doesn't just find you. You have to go out and get it.", author: "Unknown" },
  { text: "The harder you work for something, the greater you'll feel when you achieve it.", author: "Unknown" },
  { text: "Dream bigger. Do bigger.", author: "Unknown" },
  { text: "Don't stop when you're tired. Stop when you're done.", author: "Unknown" },
  { text: "Wake up with determination. Go to bed with satisfaction.", author: "Unknown" }
];

/** One quote a day, the same one on every device. */
export const quoteOfTheDay = (date: Date): Quote =>
  quotes[(date.getFullYear() * 372 + date.getMonth() * 31 + date.getDate()) % quotes.length];

/** A random quote, but never the one that's already on screen. */
export const anotherQuote = (current: Quote): Quote => {
  const others = quotes.filter(quote => quote !== current);
  return others[Math.floor(Math.random() * others.length)];
};
