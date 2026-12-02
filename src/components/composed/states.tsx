'use client';

import { useClerk } from '@clerk/nextjs';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useSession } from '@/components/providers';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-4">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-24 w-full" />)}
    </div>
  );
}

export function Empty({ title, text, action, href }: { title: string; text: string; action?: ReactNode; href?: { to: string; label: string } }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border px-4 py-12 text-center">
      <h2 className="text-xl font-medium">{title}</h2>
      <p className="max-w-md text-muted-foreground">{text}</p>
      <div className="mt-2">
        {action ?? (href && <Button asChild variant="outline"><Link href={href.to}>{href.label}</Link></Button>)}
      </div>
    </div>
  );
}

export function Page({ title, description, actions, children, narrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; narrow?: boolean }) {
  return (
    <div className={`mx-auto w-full px-4 py-8 md:px-6 md:py-12 ${narrow ? 'max-w-2xl' : 'max-w-6xl'}`}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold">{title}</h1>
          {description && <p className="text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

/** Renders children only once the signed-in profile exists. */
export function RequireUser({ children }: { children: ReactNode }) {
  const session = useSession();
  const clerk = useClerk();
  if (session.loading) return <Loading />;
  if (!session.signedIn) {
    return <Empty title="Sign in to continue" text="This page is for your own account." action={<Button onClick={() => clerk.openSignIn()}>Sign in</Button>} />;
  }
  return children;
}
