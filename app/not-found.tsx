import type { Metadata } from 'next';
import Link from 'next/link';

import { FailureNotice } from '@/components/app-shell/failure-notice';

export const metadata: Metadata = { title: 'Not found · Safepoint' };

export default function NotFound() {
  return (
    <FailureNotice
      fill="page"
      title="There is no page here."
      detail="The address may be mistyped, or the page has moved."
      action={
        <Link
          href="/workspace"
          className="text-dense text-primary rounded-control font-semibold underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Go to the workspace
        </Link>
      }
    />
  );
}
