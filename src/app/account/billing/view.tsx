'use client';

import { useClerk } from '@clerk/nextjs';
import Link from 'next/link';
import { Empty } from '@/components/composed/states';
import { Button } from '@/components/ui/button';

/** Card and plan changes happen in Clerk's own window. The app never sees card data. */
export function BillingView({ enabled }: { enabled: boolean }) {
  const clerk = useClerk();
  if (!enabled) {
    return (
      <Empty
        title="Support plans are not open yet"
        text="No monthly plan has been published yet, so there is no plan or card to manage."
        action={<Button asChild variant="outline"><Link href="/support">About supporting shipping</Link></Button>}
      />
    );
  }
  return (
    <Empty
      title="Your support plan"
      text="See your plan, change your card or cancel."
      action={<Button onClick={() => clerk.openUserProfile()}>Manage billing</Button>}
    />
  );
}
