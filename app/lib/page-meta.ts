export const pageMeta = (title: string, description: string) => [
  { title: `${title} | Hetzstats` },
  { content: description, name: 'description' },
  { content: title, property: 'og:title' },
  { content: description, property: 'og:description' },
];
