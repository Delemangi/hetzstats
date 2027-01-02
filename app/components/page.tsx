import type { ReactNode } from 'react';

export type Figure = {
  label: string;
  note?: ReactNode;
  tone?: 'good' | 'soon';
  value: ReactNode;
};

const TONES = { good: 'text-cheaper', soon: 'text-soon' };

export const Figures = ({ items }: { items: Figure[] }) => (
  <dl className="flex flex-wrap gap-x-5 gap-y-4 sm:gap-x-14">
    {items.map(({ label, note, tone, value }) => (
      <div
        className="min-w-28"
        key={label}
      >
        <dt className="text-sm text-muted">{label}</dt>
        <dd
          className={`mt-1.5 text-2xl sm:text-3xl font-medium leading-none ${tone === undefined ? '' : TONES[tone]}`}
        >
          <span className="num">{value}</span>
        </dd>
        {note !== undefined && (
          <dd className="mt-2 text-sm text-muted">{note}</dd>
        )}
      </div>
    ))}
  </dl>
);

export const PageHeader = ({
  children,
  figures,
  title,
}: {
  children?: ReactNode;
  figures?: Figure[];
  title: ReactNode;
}) => (
  <header className="band mb-5 py-5 sm:mb-10 sm:pb-8 sm:pt-10">
    <h1 className="max-w-4xl text-3xl leading-[1.08] sm:text-5xl">{title}</h1>
    {children !== undefined && (
      <div className="mt-2 max-w-[68ch] sm:mt-3.5 sm:text-lg leading-snug text-muted">
        {children}
      </div>
    )}
    {figures !== undefined && (
      <div className="mt-5 sm:mt-9">
        <Figures items={figures} />
      </div>
    )}
  </header>
);

export const Section = ({
  aside,
  children,
  intro,
  title,
}: {
  aside?: ReactNode;
  children: ReactNode;
  intro?: ReactNode;
  title: string;
}) => (
  <section className="mt-9 sm:mt-16 min-w-0">
    <div className="mb-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-2xl">{title}</h2>
        {aside}
      </div>
      {intro !== undefined && (
        <p className="mt-1 max-w-[68ch] text-muted">{intro}</p>
      )}
    </div>
    {children}
  </section>
);

// A chart with its title and one sentence on how to read it.
export const Panel = ({
  children,
  text,
  title,
}: {
  children: ReactNode;
  text?: ReactNode;
  title: string;
}) => (
  <section className="panel flex flex-col">
    <h3 className="text-lg">{title}</h3>
    {text !== undefined && (
      <p className="mt-1 max-w-[60ch] text-sm text-muted">{text}</p>
    )}
    <div className="mt-6 flex min-w-0 flex-1 flex-col">{children}</div>
  </section>
);

export const Facts = ({ items }: { items: Array<[string, ReactNode]> }) => (
  <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
    {items.map(([label, value]) => (
      <div
        className="border-t border-line pt-2.5"
        key={label}
      >
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="mt-0.5 font-medium">{value}</dd>
      </div>
    ))}
  </dl>
);
