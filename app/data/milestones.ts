const PRESS = 'https://www.hetzner.com/pressroom';

export type Milestone = {
  // Date the change took effect.
  date: string;
  text: string;
  title: string;
  url: string;
};

// Hetzner's own announcements from before this site started recording.
export const MILESTONES: Milestone[] = [
  {
    date: '2026-11-10',
    text: 'CPX and CCX cloud servers in Helsinki became 15% cheaper for new orders and rescales.',
    title: 'Helsinki price cut',
    url: `${PRESS}/price-reduction-cloud-servers-in-helsinki-now-15-percent-cheaper/`,
  },
  {
    date: '2026-06-15',
    text: 'Monthly prices rose for all cloud plans and dedicated servers on new orders. Setup fees fell for most dedicated servers, which moved to fixed configurations.',
    title: 'Cloud and dedicated price increase',
    url: `${PRESS}/standardization-and-price-adjustment-of-our-server-products/`,
  },
  {
    date: '2026-04-29',
    text: 'Setup fees for dedicated servers rose again. Hetzner blamed RAM and NVMe prices.',
    title: 'Second setup fee increase',
    url: `${PRESS}/statement-on%20the-latest-adjustment-to%20setup-fees/`,
  },
  {
    date: '2026-04-01',
    text: 'Prices rose for new orders and for existing products.',
    title: 'General price increase',
    url: `${PRESS}/statement-price-adjustment/`,
  },
  {
    date: '2026-02-02',
    text: 'Setup fees for dedicated servers rose because of hardware costs.',
    title: 'First setup fee increase',
    url: `${PRESS}/statement-setup-fees-adjustment/`,
  },
];
