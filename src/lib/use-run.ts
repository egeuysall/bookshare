'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage } from './format';

/** Runs a mutation with a pending flag, a success toast and a plain-words error toast. */
export function useRun() {
  const [pending, setPending] = useState(false);
  const run = useCallback(async (fn: () => Promise<unknown>, success?: string): Promise<boolean> => {
    setPending(true);
    try {
      await fn();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setPending(false);
    }
  }, []);
  return [run, pending] as const;
}
