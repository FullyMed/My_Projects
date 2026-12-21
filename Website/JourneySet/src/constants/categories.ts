import { Event } from '../types';

export interface CategoryConfig {
  value: Event['category'];
  label: string;
  /** class for the dot, defined in src/index.css so it stays readable on every surface */
  color: string;
}

export const EVENT_CATEGORIES: CategoryConfig[] = [
  { value: 'work', label: 'Work', color: 'cat-work' },
  { value: 'personal', label: 'Personal', color: 'cat-personal' },
  { value: 'health', label: 'Health', color: 'cat-health' },
  { value: 'social', label: 'Social', color: 'cat-social' },
  { value: 'other', label: 'Other', color: 'cat-other' }
];

export const getCategoryColor = (category: Event['category']): string => {
  return EVENT_CATEGORIES.find(cat => cat.value === category)?.color || 'cat-other';
};

export const getCategoryLabel = (category: Event['category']): string => {
  return EVENT_CATEGORIES.find(cat => cat.value === category)?.label || 'Other';
};
