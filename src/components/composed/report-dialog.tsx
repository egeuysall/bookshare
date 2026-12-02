'use client';

import { useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { useSession } from '@/components/providers';
import { Button } from '@/components/ui/button';
import { ReasonDialog } from './reason-dialog';

export function ReportDialog({ targetType, targetId, text = 'Report' }: { targetType: 'book' | 'user' | 'review'; targetId: string; text?: string }) {
  const report = useMutation(api.community.report);
  const session = useSession();
  if (!session.ready) return null;
  return (
    <ReasonDialog
      trigger={<Button variant="ghost" size="sm">{text}</Button>}
      title="Report to an admin" description="Tell us what is wrong. An admin reviews every report." fieldLabel="What is wrong"
      confirm="Send report" success="Report sent." onConfirm={(reason) => report({ targetType, targetId, reason })}
    />
  );
}
