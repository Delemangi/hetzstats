import { Link } from 'react-router';

import { PageHeader, Section } from '@/components/page.tsx';
import { pageMeta } from '@/lib/page-meta.ts';

import type { Route } from './+types/auction-guide';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'How the Hetzner server auction works',
    'What the Hetzner server auction is, how its prices move, what the hardware is like and how to get a good server from it.',
  );

const STEPS: Array<[title: string, text: string]> = [
  [
    'Decide what you need',
    'Cores, memory and drives. The auction has many near-identical servers, so the cheapest one that is large enough is usually the right one.',
  ],
  [
    'Check the price against what is usual',
    'Every server here shows whether its price is low or high for that kind of machine. Once a week of history exists, a small line shows where the price has been.',
  ],
  [
    'Do not wait for a euro',
    'A price that falls saves little. A bargain that someone else takes costs you the server.',
  ],
  [
    'Order on hetzner.com',
    "The order button on each server page opens that exact server in Hetzner's auction. We never take orders or payments.",
  ],
];

const AuctionGuide = () => (
  <>
    <PageHeader title="How the Hetzner server auction works">
      Used dedicated servers at a lower price, with no setup fee. Here is what
      you get, how the prices move and how to pick well.
    </PageHeader>

    <div className="grid gap-x-14 lg:grid-cols-2">
      <Section title="What it is">
        <div className="max-w-prose space-y-3">
          <p>
            When a customer cancels a dedicated server, Hetzner offers it again
            in its server auction, the Serverbörse. The hardware stays as it is:
            you rent that exact machine in that datacenter, with the CPU, memory
            and drives listed.
          </p>
          <p>
            There is no setup fee and no minimum term beyond the month. Prices
            are per month without VAT, and an IPv4 address costs extra. Use the
            menu at the top right to see prices the way you will pay them.
          </p>
        </div>
      </Section>
      <Section title="How prices move">
        <div className="max-w-prose space-y-3">
          <p>
            Despite the name, nobody bids. Each server has a price that Hetzner
            lowers step by step until someone rents it. The first to order gets
            it at the price shown.
          </p>
          <p>
            The steps are small, often a euro. The large differences are between
            servers: now and then one is listed far below the rest, and those
            are gone within minutes.{' '}
            <Link
              className="text-link"
              to="/auction/timing"
            >
              See when to buy
            </Link>
            .
          </p>
        </div>
      </Section>
      <Section title="What to watch out for">
        <ul className="max-w-prose list-disc space-y-2 ps-5">
          <li>
            The hardware is used and often several years old. A newer CPU with
            fewer cores can be faster than an old one with many.{' '}
            <Link
              className="text-link"
              to="/cpus"
            >
              Compare CPUs by benchmark
            </Link>
            .
          </li>
          <li>
            Drives are used too. Plan for a mirror, and check their health when
            you get the server.
          </li>
          <li>
            ECC memory matters for databases and storage. Not every server has
            it.
          </li>
          <li>
            A new dedicated or cloud server is sometimes cheaper for the same
            size.{' '}
            <Link
              className="text-link"
              to="/compare"
            >
              Compare all three
            </Link>
            .
          </li>
        </ul>
      </Section>
      <Section title="How to get a good one">
        <ol className="max-w-prose space-y-4">
          {STEPS.map(([title, text], index) => (
            <li
              className="grid grid-cols-[2rem_1fr] gap-x-2"
              key={title}
            >
              <span className="num text-lg text-muted">{index + 1}</span>
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="text-muted">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>
    </div>

    <p className="mt-14">
      <Link
        className="button button-main"
        to="/auction"
      >
        See the servers on offer
      </Link>
    </p>
  </>
);

export default AuctionGuide;
