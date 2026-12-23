/*
 * The longest text a field takes. The database checks the same limits
 * (migration 20261223090000), so change both together.
 */
export const MAX_TITLE = 200;
export const MAX_DESCRIPTION = 2000;
export const MAX_NAME = 80;
/** The highest goal target or progress. */
export const MAX_GOAL_VALUE = 1_000_000_000;

/** For `pattern` on a required field: at least one character that isn't a space. */
export const NOT_BLANK = '.*\\S.*';
