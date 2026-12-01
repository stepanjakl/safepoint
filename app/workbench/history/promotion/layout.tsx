import type { ReactNode } from 'react';

import { AppShell } from '@/components/app-shell/app-shell';
import { QuietQueries } from '@/components/prototype/promotion/quiet-queries';
import { currentVisitor, signedInAs } from '@/server/access/current';

export default async function PromotionLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <QuietQueries>
      <AppShell
        signedInAs={await signedInAs()}
        visitor={await currentVisitor()}
      >
        {children}
      </AppShell>
    </QuietQueries>
  );
}
