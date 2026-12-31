import type { ReactNode } from 'react';

export const PageHeader = ({
  children,
  title,
}: {
  children?: ReactNode;
  title: string;
}) => (
  <header className="mb-8 max-w-3xl">
    <h1 className="text-3xl sm:text-4xl">{title}</h1>
    {children !== undefined && (
      <div className="mt-3 text-lg text-muted">{children}</div>
    )}
  </header>
);

export const Section = ({
  aside,
  children,
  title,
}: {
  aside?: ReactNode;
  children: ReactNode;
  title: string;
}) => (
  <section className="mt-12 min-w-0">
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <h2 className="text-xl">{title}</h2>
      {aside}
    </div>
    {children}
  </section>
);

export const Facts = ({ items }: { items: Array<[string, ReactNode]> }) => (
  <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-md border border-line bg-surface p-5 sm:grid-cols-3 lg:grid-cols-4">
    {items.map(([label, value]) => (
      <div key={label}>
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="font-semibold">{value}</dd>
      </div>
    ))}
  </dl>
);
