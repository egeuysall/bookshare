'use client';

import { useQuery } from 'convex/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { api } from '../../../convex/_generated/api';
import { Empty, Loading, RequireUser } from '@/components/composed/states';
import { Button } from '@/components/ui/button';

const TABS = [['', 'Dashboard'], ['listings', 'Listings'], ['orders', 'Orders'], ['reports', 'Reports'], ['reviews', 'Reviews'], ['users', 'Users'], ['fund', 'Fund'], ['sponsors', 'Sponsors'], ['audit', 'Audit']];

function Gate({ children }: { children: ReactNode }) {
  const me = useQuery(api.users.me);
  const path = usePathname();
  if (!me) return <Loading />;
  // The server rejects every admin function for non-admins; this only explains it.
  if (!me.isAdmin) return <div className="mx-auto max-w-3xl px-4 py-12"><Empty title="Admins only" text="Your account does not have admin access." href={{ to: '/books', label: 'Browse books' }} /></div>;
  return (
    <>
      <nav aria-label="Admin" className="mx-auto flex w-full max-w-6xl flex-wrap gap-1 px-4 pt-4 md:px-6">
        {TABS.map(([slug, text]) => {
          const href = slug ? `/admin/${slug}` : '/admin';
          return <Button key={text} asChild variant={path === href ? 'secondary' : 'ghost'} size="sm"><Link href={href} aria-current={path === href ? 'page' : undefined}>{text}</Link></Button>;
        })}
      </nav>
      {children}
    </>
  );
}

export function AdminGate({ children }: { children: ReactNode }) {
  return <RequireUser><Gate>{children}</Gate></RequireUser>;
}
