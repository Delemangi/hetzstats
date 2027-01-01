import { PageHeader, Section } from '@/components/page.tsx';
import { formatDuration } from '@/lib/format.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { sources } from '~/db/schema.ts';
import { SCHEDULE } from '~/jobs/schedule.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/about';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'About the data',
    'Where Hetzstats gets its Hetzner prices, how often it checks them, and what the numbers do not tell you.',
  );

export const loader = async ({ context }: Route.LoaderArgs) => ({
  now: currentTime(),
  sources: await databaseOf(context)
    .select({
      failures: sources.failures,
      items: sources.items,
      lastOkAt: sources.lastOkAt,
      name: sources.name,
    })
    .from(sources),
});

const NAMES: Record<string, string> = {
  addons: 'Cloud extras',
  auction: 'Server auction',
  cloud: 'Cloud prices and stock',
  dedicated: 'Dedicated servers',
  tax: 'VAT rates',
};
const MINUTE = 60;

const About = ({ loaderData }: Route.ComponentProps) => (
  <>
    <PageHeader title="About the data">
      Hetzstats records Hetzner&apos;s public prices and keeps them. It is free,
      open source and needs no account.
    </PageHeader>
    <Section title="Sources right now">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col">Checked every</th>
              <th scope="col">Last success</th>
              <th scope="col">Items</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {loaderData.sources.map(({ failures, items, lastOkAt, name }) => (
              <tr key={name}>
                <td className="font-semibold">{NAMES[name] ?? name}</td>
                <td>
                  {Object.hasOwn(SCHEDULE, name)
                    ? formatDuration(
                        SCHEDULE[name as keyof typeof SCHEDULE] * MINUTE,
                      )
                    : ''}
                </td>
                <td>
                  {lastOkAt === null
                    ? 'Never'
                    : `${formatDuration(loaderData.now - lastOkAt)} ago`}
                </td>
                <td>{items}</td>
                <td className={failures === 0 ? 'text-cheaper' : 'text-dearer'}>
                  {failures === 0 ? 'Working' : `${failures} failed checks`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
    <Section title="How to read the numbers">
      <ul className="max-w-prose list-disc space-y-3 ps-5">
        <li>
          Prices are in euros without VAT and without an IPv4 address, unless
          you change that with the button at the top right. An IPv4 address
          costs €0.50 a month for cloud servers and €1.70 for dedicated and
          auction servers.
        </li>
        <li>
          Cloud stock comes from Hetzner&apos;s API, which calls it an
          indicator. Your own account can have different limits.
        </li>
        <li>
          A server that leaves the auction was probably rented, but Hetzner can
          also withdraw it. The two look the same from outside.
        </li>
        <li>
          The usual price is the median of similar auction servers from the last
          30 days. A good price is in the cheapest quarter and at least 5% below
          usual, or 15% below usual wherever it falls. If a CPU is too rare,
          servers with the same number of cores are used, and the page says so.
        </li>
        <li>
          When a source could not be read, stock charts show a hatched gap
          instead of guessing.
        </li>
      </ul>
    </Section>
    <Section title="Where the numbers come from">
      <div className="max-w-prose space-y-3">
        <p>
          Hetzstats reads Hetzner's public price lists itself, once a minute,
          and has done so since 31 Dec 2026. Auction figures from before that go
          back to October 2026 and are coarser: they know the day a server was
          listed, not the minute.
        </p>
        <p>
          CPU benchmark scores are Geekbench 6 multi-core results from the{' '}
          <a
            className="text-link"
            href="https://github.com/r59q/geekbench-cpu-specs"
          >
            geekbench-cpu-specs
          </a>{' '}
          list.
        </p>
      </div>
    </Section>

    <Section title="Privacy">
      <p className="max-w-prose">
        There are no accounts, cookies or adverts. Visits are counted with
        Cloudflare Web Analytics, which sets no cookie and keeps nothing in your
        browser to recognise you by. Your VAT, IPv4 and theme choices and the
        auction servers you star stay in your browser. If you switch on an
        alert, the address your browser gives for notifications is stored with
        the search, and deleted when you switch it off. It names neither you nor
        your device.
      </p>
    </Section>
    <Section title="Source code">
      <p className="max-w-prose">
        The code is on{' '}
        <a
          className="text-link"
          href="https://github.com/Delemangi/hetzstats"
        >
          GitHub
        </a>{' '}
        under the MIT licence. Hetzner is a trademark of Hetzner Online GmbH,
        which has nothing to do with this site.
      </p>
    </Section>
  </>
);

export default About;
