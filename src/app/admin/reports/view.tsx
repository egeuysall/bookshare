'use client';

import { useMutation, useQuery } from 'convex/react';
import Link from 'next/link';
import { api } from '../../../../convex/_generated/api';
import { ReasonDialog } from '@/components/composed/reason-dialog';
import { Empty, Loading, Page } from '@/components/composed/states';
import { Button } from '@/components/ui/button';
import { date } from '@/lib/format';
import { label } from '@/schema/enums';

export function Reports() {
  const rows = useQuery(api.admin.reports);
  const resolve = useMutation(api.admin.resolveReport);
  return (
    <Page title="Reports">
      {!rows ? <Loading /> : rows.length === 0 ? <Empty title="No open reports" text="Reports about books, people and reviews show up here." href={{ to: '/admin', label: 'Dashboard' }} /> : (
        <ul className="grid items-start gap-4 lg:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 rounded-xl border p-4">
              <p className="font-medium">{label(r.targetType)} report by {r.reporter}, {date(r.at)}</p>
              <p>{r.reason}</p>
              <div className="flex flex-wrap gap-2">
                {r.targetType === 'book' && <Button asChild variant="ghost"><Link href={`/books/${r.targetId}`}>Open book</Link></Button>}
                {r.targetType === 'user' && <Button asChild variant="ghost"><Link href={`/u/${r.targetId}`}>Open profile</Link></Button>}
                {r.targetType === 'review' && <Button asChild variant="ghost"><Link href="/admin/reviews">Open review moderation</Link></Button>}
                <ReasonDialog trigger={<Button>Resolve</Button>} title="Resolve report" description="Record what you did." fieldLabel="Resolution" confirm="Resolve" success="Report resolved." onConfirm={(resolution) => resolve({ id: r.id, resolution })} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
