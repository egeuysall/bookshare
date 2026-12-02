'use client';

import { SignInButton, SignUpButton, UserButton } from '@clerk/nextjs';
import { useQuery } from 'convex/react';
import { GiftIcon, PackageIcon, Shield01Icon, ShoppingCart01Icon, StarIcon, UserIcon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/icon';
import Link from 'next/link';
import { Suspense } from 'react';
import { api } from '../../../convex/_generated/api';
import { useSession } from '@/components/providers';
import { CountBadge } from './count-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { APP_NAME } from '@/config';
import { LogoMark } from './logo';
import { NotificationBell } from './notification-bell';
import { SearchBox } from './search-box';

function SignedInControls() {
  const count = useQuery(api.cart.count) ?? 0;
  const me = useQuery(api.users.me);
  return (
    <>
      <Button asChild variant="ghost" size="icon" className="relative">
        <Link href="/cart" aria-label={`Cart, ${count} books`}>
          <Icon icon={ShoppingCart01Icon} className="size-6" />
          <CountBadge count={count} />
        </Link>
      </Button>
      <NotificationBell />
      <UserButton>
        <UserButton.MenuItems>
          <UserButton.Link label="Orders" labelIcon={<Icon icon={PackageIcon} />} href="/orders" />
          <UserButton.Link label="Give books" labelIcon={<Icon icon={GiftIcon} />} href="/give" />
          <UserButton.Link label="Reviews" labelIcon={<Icon icon={StarIcon} />} href="/reviews" />
          <UserButton.Link label="Account" labelIcon={<Icon icon={UserIcon} />} href="/account" />
          {me?.isAdmin ? <UserButton.Link label="Admin" labelIcon={<Icon icon={Shield01Icon} />} href="/admin" /> : null}
        </UserButton.MenuItems>
      </UserButton>
    </>
  );
}

function Controls() {
  const session = useSession();
  if (session.loading) return <Skeleton className="h-11 w-24" />;
  if (session.ready) return <SignedInControls />;
  return (
    <>
      <Button asChild variant="ghost" size="icon">
        <Link href="/cart" aria-label="Cart"><Icon icon={ShoppingCart01Icon} className="size-6" /></Link>
      </Button>
      <SignInButton mode="modal"><Button variant="ghost" className="px-2 sm:px-4">Sign in</Button></SignInButton>
      <SignUpButton mode="modal"><Button className="px-3 sm:px-4">Sign up</Button></SignUpButton>
    </>
  );
}

export function Header() {
  return (
    <header data-print-hidden className="sticky top-0 z-40 border-b bg-background">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-[auto_1fr] items-center gap-x-2 gap-y-2 sm:gap-x-4 px-4 py-2 md:grid-cols-[auto_1fr_auto] md:px-6 md:py-3">
        <Link href="/" className="flex min-h-11 items-center" aria-label={`${APP_NAME} home`}>
          <LogoMark className="size-8" />
        </Link>
        <div className="flex items-center justify-end gap-1 sm:gap-2 md:order-3"><Controls /></div>
        <div className="col-span-2 flex items-center gap-4 md:order-2 md:col-span-1 md:mx-auto md:w-full md:max-w-xl">
          <Suspense fallback={<Skeleton className="h-11 w-full" />}><SearchBox /></Suspense>
        </div>
      </div>
    </header>
  );
}
