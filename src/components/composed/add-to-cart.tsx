'use client';

import { useClerk } from '@clerk/nextjs';
import { useMutation } from 'convex/react';
import { useEffect, useRef } from 'react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { useSession } from '@/components/providers';
import { Button } from '@/components/ui/button';
import { useRun } from '@/lib/use-run';

type Props = {
  bookId: Id<'books'>; claimed: boolean; quantity?: number; method?: 'ship' | 'pickup';
  variant?: 'default' | 'outline'; className?: string;
};
type PendingAdd = { bookId: Id<'books'>; quantity: number; method?: 'ship' | 'pickup'; at: number };
const KEY = 'pending-add';

/**
 * Signed-out visitors get the sign-in modal. The choice is kept in sessionStorage so the
 * book is added right after sign in, even if sign up navigates away and back.
 */
export function AddToCart({ bookId, claimed, quantity = 1, method, variant = 'default', className }: Props) {
  const session = useSession();
  const clerk = useClerk();
  const add = useMutation(api.cart.add);
  const [run, pending] = useRun();
  const started = useRef(false);

  useEffect(() => {
    if (!session.ready || started.current) return;
    let saved: PendingAdd | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as PendingAdd | null;
    } catch {
      saved = null;
    }
    if (saved?.bookId !== bookId || Date.now() - saved.at > 15 * 60_000) return;
    started.current = true;
    sessionStorage.removeItem(KEY);
    void run(() => add({ bookId, quantity: saved.quantity, method: saved.method }), 'Added to cart. Held for 30 minutes.');
  }, [session.ready, bookId, add, run]);

  if (claimed) return <Button variant="outline" disabled className={className}>Claimed</Button>;
  return (
    <Button
      variant={variant}
      className={className}
      disabled={pending || session.loading}
      onClick={() => {
        if (!session.signedIn) {
          try {
            sessionStorage.setItem(KEY, JSON.stringify({ bookId, quantity, method, at: Date.now() } satisfies PendingAdd));
          } catch {
            // Private windows can block storage; the sign-in still works.
          }
          clerk.openSignIn({ forceRedirectUrl: window.location.href, signUpForceRedirectUrl: window.location.href });
          return;
        }
        void run(() => add({ bookId, quantity, method }), 'Added to cart. Held for 30 minutes.');
      }}
    >
      {pending ? 'Adding' : 'Add to cart'}
    </Button>
  );
}
