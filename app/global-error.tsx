'use client';

import './styles/index.css';

import { FailureNotice } from '@/components/app-shell/failure-notice';
import { Button } from '@/components/ui/button';
import { DEFAULT_THEME } from '@/lib/ui/typography';

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en-GB" data-theme={DEFAULT_THEME}>
      <body className="bg-canvas text-primary">
        <FailureNotice
          fill="page"
          title="Safepoint stopped working."
          detail="Nothing was written or sent. Try again, or reload the page."
          action={
            <Button variant="primary" size="medium" onPress={reset}>
              Try again
            </Button>
          }
        />
      </body>
    </html>
  );
}
