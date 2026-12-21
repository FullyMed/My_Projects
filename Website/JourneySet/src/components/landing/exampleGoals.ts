export interface ExampleGoalData {
  id: string;
  /** what's written on its pane */
  label: string;
  title: string;
  value: number;
  target: number;
  /** "run", "runs" */
  unit: [one: string, many: string];
}

export const RUNS: ExampleGoalData = {
  id: 'runs', label: 'Runs', title: 'Go for a run', value: 6, target: 10, unit: ['run', 'runs'],
};
const CHAPTERS_READ: ExampleGoalData = {
  id: 'chapters', label: 'Chapters', title: 'Read a book', value: 3, target: 5, unit: ['chapter', 'chapters'],
};
const WORDS: ExampleGoalData = {
  id: 'words', label: 'Words', title: 'Learn Spanish', value: 14, target: 25, unit: ['word', 'words'],
};

/**
 * The goals stand in three neighbouring panes, and the runs always fill
 * today's. On a Monday that's the first of the three, on a Sunday the last.
 */
export const startingGoals = (today: number) => {
  const goals = [CHAPTERS_READ, WORDS];
  goals.splice(today === 0 ? 0 : today === 6 ? 2 : 1, 0, RUNS);
  return goals;
};
