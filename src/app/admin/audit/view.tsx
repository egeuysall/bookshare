'use client';

import { useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { Empty, Loading, Page } from '@/components/composed/states';
import { dateTime } from '@/lib/format';

export function Audit() {
  const rows = useQuery(api.admin.auditEntries);
  return (
    <Page title="Audit log">
      {!rows ? <Loading /> : rows.length === 0 ? <Empty title="No admin actions yet" text="Every admin change is recorded here." href={{ to: '/admin', label: 'Dashboard' }} /> : (
        <ul className="divide-y rounded-lg border">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-1 p-3 text-sm">
              <span className="font-medium">{r.action} by {r.actor}, {dateTime(r.at)}</span>
              <span className="font-mono break-all text-muted-foreground">target {r.target}</span>
              {r.before && <span className="font-mono break-all">before {r.before}</span>}
              {r.after && <span className="font-mono break-all">after {r.after}</span>}
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
