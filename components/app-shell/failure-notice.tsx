import type { ReactNode } from 'react';

export function FailureNotice({
  title,
  detail,
  action,
  fill = 'pane',
}: {
  title: string;
  detail: string;
  action: ReactNode;
  fill?: 'pane' | 'page';
}) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className={`grid place-items-center px-6 py-16 max-sm:px-4 ${fill === 'page' ? 'min-h-dvh' : 'min-h-full'}`}
    >
      <div className="grid max-w-88 justify-items-center gap-5 text-center">
        <div className="grid gap-2">
          <h1 className="text-title text-primary font-medium text-balance">
            {title}
          </h1>
          <p className="text-dense text-muted-strong text-balance">{detail}</p>
        </div>
        {action}
      </div>
    </main>
  );
}
