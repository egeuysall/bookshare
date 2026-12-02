'use client';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  const message = 'data' in error && typeof error.data === 'string' ? error.data : 'This page could not load.';
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12">
      <Alert variant="destructive">
        <AlertTitle>Something went wrong</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
      <Button className="mt-4" variant="outline" onClick={() => unstable_retry()}>Retry</Button>
    </div>
  );
}
