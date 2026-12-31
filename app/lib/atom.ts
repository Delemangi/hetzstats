export type FeedEntry = {
  at: number;
  id: string;
  link: string;
  summary: string;
  title: string;
};

const ENTITIES: Record<string, string> = {
  '"': '&quot;',
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
};

export const escapeXml = (text: string) =>
  text.replaceAll(/["&<>]/gu, (character) => ENTITIES[character] ?? '');

const iso = (at: number) => new Date(at * 1_000).toISOString();

export const buildAtom = (options: {
  entries: FeedEntry[];
  now: number;
  self: string;
  title: string;
}) => {
  const { entries, now, self, title } = options;

  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeXml(title)}</title>
  <id>${escapeXml(self)}</id>
  <link rel="self" href="${escapeXml(self)}"/>
  <updated>${iso(entries[0]?.at ?? now)}</updated>
  <author><name>Hetzstats</name></author>
${entries
  .map(
    (entry) => `  <entry>
    <title>${escapeXml(entry.title)}</title>
    <id>${escapeXml(entry.id)}</id>
    <link href="${escapeXml(entry.link)}"/>
    <updated>${iso(entry.at)}</updated>
    <summary>${escapeXml(entry.summary)}</summary>
  </entry>`,
  )
  .join('\n')}
</feed>
`;
};
