import type { ReactNode } from 'react';

export const PageHeader = ({
  aside,
  children,
  title,
}: {
  aside?: ReactNode;
  children?: ReactNode;
  title: ReactNode;
}) => (
  <header className="mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
    <div className="max-w-3xl">
      <h1 className="text-4xl leading-[1.05] sm:text-5xl">{title}</h1>
      {children !== undefined && (
        <div className="mt-4 max-w-[65ch] text-lg text-muted">{children}</div>
      )}
    </div>
    {aside}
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
  <section className="mt-16 min-w-0">
    <div className="mb-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-2xl">{title}</h2>
        {aside}
      </div>
      {intro !== undefined && (
        <p className="mt-1.5 max-w-[65ch] text-muted">{intro}</p>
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
    <div className="mt-5 flex min-w-0 flex-1 flex-col">{children}</div>
  </section>
);

export type Figure = { label: string; note?: ReactNode; value: ReactNode };

export const Figures = ({ items }: { items: Figure[] }) => (
  <dl className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:flex lg:flex-wrap lg:gap-x-14">
    {items.map(({ label, note, value }) => (
      <div key={label}>
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="narrow mt-1 text-4xl font-extrabold leading-none tracking-tight">
          {value}
        </dd>
        {note !== undefined && (
          <dd className="mt-1.5 text-sm text-muted">{note}</dd>
        )}
      </div>
    ))}
  </dl>
);

export const Facts = ({ items }: { items: Array<[string, ReactNode]> }) => (
  <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
    {items.map(([label, value]) => (
      <div key={label}>
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="font-semibold">{value}</dd>
      </div>
    ))}
  </dl>
);
