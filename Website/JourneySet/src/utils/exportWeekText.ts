import { format } from 'date-fns';
import { PlannerTask } from '../types';
import { DAYS, byTime } from './sorting';
import { weekKeyToMonday } from './weekKey';
import { downloadFile } from './downloadFile';

/** One week of tasks as plain text. */
export const weekAsText = (tasks: PlannerTask[], weekKey: string): string => {
  const weekTasks = tasks.filter(task => task.weekKey === weekKey);
  const content = DAYS.map(day => {
    const lines = weekTasks
      .filter(task => task.dayKey === day)
      .sort(byTime)
      .map(
        task =>
          `  ${task.completed ? '✓' : '○'} ${task.title}${task.time ? ` (${task.time})` : ''}${task.recurring === 'weekly' ? ' [weekly]' : ''}`
      )
      .join('\n');
    return `${day}:\n${lines || '  No tasks'}`;
  }).join('\n\n');

  const heading = `Weekly plan, week of ${format(weekKeyToMonday(weekKey), 'MMMM d, yyyy')} (${weekKey})`;
  return `${heading}\n\n${content}\n`;
};

/** Export → Download as text. */
export const downloadWeekAsText = (tasks: PlannerTask[], weekKey: string) =>
  downloadFile(`weekly-plan-${weekKey}.txt`, weekAsText(tasks, weekKey), 'text/plain;charset=utf-8');
