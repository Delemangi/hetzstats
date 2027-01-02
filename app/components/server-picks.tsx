import { Link } from 'react-router';

import type { JudgedServer } from '~/queries/auction.ts';

import { cpuSpec } from '@/data/cpus.ts';
import { cityOf } from '@/data/locations.ts';
import { drivesOf } from '@/lib/drives.ts';

import { Price, VerdictLabel } from './price.tsx';

export const MAX_PICKS = 4;
export type Selection = { ids: number[]; toggle: (id: number) => void };

export const ServerPicks = ({
  count,
  selection,
  servers,
}: {
  count: number;
  selection: Selection;
  servers: JudgedServer[];
}) =>
  selection.ids.length === 0 ? (
    <span className="ms-auto text-sm text-muted">
      {count} {count === 1 ? 'match' : 'matches'}
    </span>
  ) : (
    <>
      <button
        className="button button-main ms-auto text-sm"
        popoverTarget="compare-picks"
        type="button"
      >
        Compare ({selection.ids.length})
      </button>
      <section
        className="fixed inset-0 m-auto w-[min(95vw,52rem)] max-h-[85dvh] rounded-lg border border-line bg-surface p-4 text-ink backdrop:bg-black/50 overscroll-contain"
        id="compare-picks"
        popover="auto"
      >
        <button
          className="text-link float-right"
          popoverTarget="compare-picks"
          popoverTargetAction="hide"
          type="button"
        >
          Close
        </button>
        <h2>
          Compare servers · {selection.ids.length} of {MAX_PICKS}
        </h2>
        <p className="text-sm text-muted mb-3">
          Select up to four listings. Share this page’s address to share your
          selection.
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {selection.ids.map((id) => {
            const server = servers.find((item) => item.id === id);
            return (
              <div
                className="min-w-0 text-sm"
                key={id}
              >
                <Link
                  className="text-link font-semibold"
                  to={`/auction/${id}`}
                >
                  {server?.cpu ?? 'Left auction'} #{id}
                </Link>
                {server && (
                  <>
                    <p className="mt-2 text-base font-semibold">
                      <Price
                        ipv4={server.ipv4Price}
                        net={server.price}
                      />{' '}
                      / mo
                    </p>
                    <p>{cityOf(server.location)}</p>
                    <p>
                      {cpuSpec(server.cpuSlug, server.cpuCount)?.cores ?? '?'}{' '}
                      cores
                    </p>
                    <p>
                      {server.ramGb} GB {server.ecc === 1 && 'ECC'}
                    </p>
                    <p>{drivesOf(server)}</p>
                    {server.gpu && <p>{server.gpu}</p>}
                    {server.guidance && (
                      <VerdictLabel verdict={server.guidance.verdict} />
                    )}
                  </>
                )}
                <button
                  aria-label={`Remove server ${id}`}
                  className="block text-link mt-2 min-h-8"
                  onClick={() => {
                    selection.toggle(id);
                  }}
                  type="button"
                >
                  Remove
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
