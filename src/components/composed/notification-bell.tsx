'use client';

import { useMutation, useQuery } from 'convex/react';
import { Notification01Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/icon';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import { CountBadge } from './count-badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { dateTime } from '@/lib/format';
import { useRun } from '@/lib/use-run';

export function NotificationBell() {
  const data = useQuery(api.notifications.list);
  const markRead = useMutation(api.notifications.markRead);
  const markAll = useMutation(api.notifications.markAllRead);
  const [run, pending] = useRun();
  const [open, setOpen] = useState(false);
  const unread = data?.unread ?? 0;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications, ${unread} unread`}>
          <Icon icon={Notification01Icon} className="size-6" />
          <CountBadge count={unread} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b p-2 pl-4">
          <h2 className="font-medium">Notifications</h2>
          <Button variant="ghost" size="sm" disabled={!unread || pending} onClick={() => run(() => markAll({}))}>Mark all read</Button>
        </div>
        <ScrollArea className="h-80">
          {data === undefined && <p role="status" className="p-4 text-muted-foreground">Loading</p>}
          {data?.items.length === 0 && <p className="p-4 text-muted-foreground">No notifications yet.</p>}
          <ul>
            {data?.items.map((n) => (
              <li key={n.id} className="border-b">
                <Link
                  href={n.href}
                  className="block p-4 hover:bg-muted"
                  onClick={() => { setOpen(false); if (!n.read) void run(() => markRead({ id: n.id })); }}
                >
                  <span className={n.read ? 'text-sm text-muted-foreground' : 'text-sm font-medium'}>{n.title}</span>
                  <span className="block text-sm text-muted-foreground">{dateTime(n.at)}{n.read ? '' : ', unread'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
