'use client';

import { FailureNotice } from '@/components/app-shell/failure-notice';
import { Button } from '@/components/ui/button';

export default function ShellError({ reset }: { reset: () => void }) {
  return (
    <FailureNotice
      title="This screen stopped working."
      detail="Nothing was written or sent. Try again, or reload the page."
      action={
        <Button variant="primary" size="medium" onPress={reset}>
          Try again
        </Button>
      }
    />
  );
}
