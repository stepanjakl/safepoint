import type { ReactNode } from 'react';

export function SectionRow({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  children?: ReactNode;
}) {
  const heading = (
    <h2 id={id} className="sr-only">
      {count === undefined ? title : `${title} ${count}`}
    </h2>
  );
  if (!children) return heading;
  return (
    <div className="sheet-head">
      {heading}
      {children}
    </div>
  );
}
