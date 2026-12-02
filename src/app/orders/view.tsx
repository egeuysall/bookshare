'use client';

import { useQuery } from 'convex/react';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import { Cover } from '@/components/composed/book-card';
import { Empty, Loading, Page } from '@/components/composed/states';
import { StatusBadge } from '@/components/composed/status';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { date } from '@/lib/format';

const TABS = [
  { value: 'all', label: 'All', match: () => true },
  { value: 'progress', label: 'In progress', match: (s: string) => s === 'in_progress' || s === 'problem' },
  { value: 'delivered', label: 'Delivered', match: (s: string) => s === 'delivered' || s === 'completed' },
  { value: 'cancelled', label: 'Cancelled', match: (s: string) => s === 'cancelled' },
];

export function OrdersView() {
  const orders = useQuery(api.orders.list);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  return (
    <Page title="Orders">
      {orders === undefined ? <Loading /> : orders.length === 0 ? (
        <Empty title="No orders yet" text="Books you order show up here with tracking." href={{ to: '/books', label: 'Browse books' }} />
      ) : (
        <Tabs value={tab} onValueChange={setTab} className="gap-4">
          <TabsList className="h-auto! w-full flex-wrap justify-start">
            {TABS.map((t) => <TabsTrigger key={t.value} value={t.value} className="min-h-11 md:min-h-8">{t.label}</TabsTrigger>)}
          </TabsList>
          <Field>
            <FieldLabel htmlFor="order-search">Search by order number or title</FieldLabel>
            <Input id="order-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </Field>
          {TABS.map((t) => {
            const rows = orders.filter((o) => t.match(o.status) && (!term || o.number.toLowerCase().includes(term) || o.searchTitles.includes(term)));
            return (
              <TabsContent key={t.value} value={t.value}>
                {rows.length === 0 ? (
                  <Empty title="Nothing here" text="No orders match this tab and search." action={<Button variant="outline" onClick={() => { setTab('all'); setSearch(''); }}>Show all orders</Button>} />
                ) : (
                  <ul className="grid items-start gap-4 lg:grid-cols-2">
                    {rows.map((o) => (
                      <li key={o.number} className="flex flex-col gap-3 rounded-xl border p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div><p className="font-mono font-medium">{o.number}</p><p className="text-sm text-muted-foreground">{date(o.createdAt)}</p></div>
                          <StatusBadge status={o.status} />
                        </div>
                        <div className="flex gap-2 overflow-x-auto">
                          {o.items.map((b) => <Cover key={b.bookId} src={b.cover} title={b.title} className="w-16 shrink-0" />)}
                        </div>
                        <Button asChild className="self-start"><Link href={`/orders/${o.number}`}>Track</Link></Button>
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      )}
    </Page>
  );
}
