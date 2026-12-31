const collator = new Intl.Collator('en');

// Orders text as people expect. One collator is much faster than a new one for
// every comparison.
export const compareText = (a: string, b: string) => collator.compare(a, b);
