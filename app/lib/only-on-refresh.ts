import type { ShouldRevalidateFunctionArgs } from 'react-router';

// Filters live in the address, but the page already holds all the data. Only a
// timed refresh or another page needs the server.
export const onlyOnRefresh = ({
  currentUrl,
  defaultShouldRevalidate,
  nextUrl,
}: ShouldRevalidateFunctionArgs) =>
  currentUrl.search === nextUrl.search && defaultShouldRevalidate;
