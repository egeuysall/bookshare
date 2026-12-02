'use client';

import { enUS } from '@clerk/localizations';
import { ClerkProvider, useAuth } from '@clerk/nextjs';
import { ConvexReactClient, useConvexAuth, useMutation } from 'convex/react';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { toast } from 'sonner';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../../convex/_generated/api';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { APP_NAME } from '@/config';

/** The app name is only editable on a claimed Clerk app, so it is written into every string here. */
function named<T>(value: T): T {
  if (typeof value === 'string') return value.replace(/\{\{\s*applicationName[^}]*\}\}/g, APP_NAME) as T;
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, named(v)])) as T;
}
const localization = named(enUS);

const convex = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

type Session = { loading: boolean; signedIn: boolean; ready: boolean };
const SessionContext = createContext<Session>({ loading: true, signedIn: false, ready: false });
export const useSession = () => useContext(SessionContext);

/** Creates the profile row before any signed-in query depends on it. */
function SessionProvider({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const ensure = useMutation(api.users.ensure);
  const { userId } = useAuth();
  // Which account has a profile row, so a second sign-in in the same tab waits for its own.
  const [ensuredFor, setEnsuredFor] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    void ensure({}).then(() => setEnsuredFor(userId), () => {
      if (attempt < 4) retry = setTimeout(() => setAttempt(attempt + 1), 1000 * 2 ** attempt);
      else toast.error('Your account did not load.', { duration: Infinity, action: { label: 'Reload', onClick: () => window.location.reload() } });
    });
    return () => clearTimeout(retry);
  }, [isAuthenticated, userId, ensure, attempt]);
  const signedIn = isAuthenticated;
  const ensured = !!userId && ensuredFor === userId;
  return (
    <SessionContext.Provider value={{ loading: isLoading || (signedIn && !ensured), signedIn, ready: signedIn && ensured }}>
      {children}
    </SessionContext.Provider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider localization={localization} appearance={{ variables: { colorPrimary: 'var(--primary)', fontFamily: 'var(--font-sans)' } }}>
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <SessionProvider>
          <TooltipProvider>{children}</TooltipProvider>
          <Toaster theme="light" position="bottom-right" />
        </SessionProvider>
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
