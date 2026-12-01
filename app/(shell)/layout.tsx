import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/app-shell';
import { currentVisitor, signedInAs } from '@/server/access/current';

export default async function ShellLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AppShell signedInAs={await signedInAs()} visitor={await currentVisitor()}>
      {children}
    </AppShell>
  );
}
