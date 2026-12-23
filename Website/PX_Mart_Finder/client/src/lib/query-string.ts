import { useMemo } from "react";
import { useLocationProperty } from "wouter/use-browser-location";

/**
 * The page's query string, re-rendering whenever it changes. Use this instead of wouter's own
 * useSearch(): that one decodes the string before it's parsed, so "100%beef" came back broken and
 * a search with "&" in it lost its second half. Reading window.location.search alone doesn't
 * re-render, because wouter's useLocation only follows the path.
 */
export function useQueryString(): string {
  return useLocationProperty(
    () => window.location.search,
    () => ""
  );
}

export function useQueryParams(): URLSearchParams {
  const search = useQueryString();
  return useMemo(() => new URLSearchParams(search), [search]);
}
