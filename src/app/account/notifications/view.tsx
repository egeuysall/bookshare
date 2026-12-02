'use client';

import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { EVENT_TYPES } from '@/schema/events';
import { Loading, Page } from '@/components/composed/states';
import { Switch } from '@/components/ui/switch';
import { useRun } from '@/lib/use-run';

export function PreferencesView() {
  const me = useQuery(api.users.me);
  const set = useMutation(api.users.setPreference);
  const [run] = useRun();
  return (
    <Page title="Notification settings">
      {!me ? <Loading /> : (
        <ul className="divide-y rounded-xl border">
          {Object.entries(EVENT_TYPES).map(([type, text]) => (
            <li key={type} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <span className="font-medium">{text}</span>
              <span className="flex gap-6">
                {(['inApp', 'email'] as const).map((channel) => (
                  <label key={channel} className="flex min-h-11 items-center gap-2 text-sm">
                    <Switch
                      checked={!(channel === 'inApp' ? me.mutedInApp : me.mutedEmail).includes(type)}
                      onCheckedChange={(enabled) => run(() => set({ type, channel, enabled }), 'Saved.')}
                      aria-label={`${text}, ${channel === 'inApp' ? 'in app' : 'email'}`}
                    />
                    {channel === 'inApp' ? 'In app' : 'Email'}
                  </label>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
