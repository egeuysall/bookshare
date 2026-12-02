import { Cancel01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/icon';
import { dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { nextStepText, PICKUP_FLOW, SHIP_FLOW, STAGE_LABEL, type Method, type ShipmentStatus } from '@/schema/shipment';

type Event = { to: ShipmentStatus; at: number };

/** Horizontal on desktop, vertical on mobile. State is carried by icon, text and weight, not color alone. */
export function Tracker({ status, method, events }: { status: ShipmentStatus; method: Method; events: Event[] }) {
  const reached = new Map<ShipmentStatus, number>();
  for (const e of events) if (!reached.has(e.to)) reached.set(e.to, e.at);
  const base = method === 'ship' ? SHIP_FLOW : PICKUP_FLOW;
  // The funding stage appears only when this shipment actually waited.
  const flow: ShipmentStatus[] = reached.has('awaiting_funding')
    ? base.flatMap((s) => (s === 'packing' ? ['awaiting_funding' as const, s] : [s]))
    : [...base];
  let steps = flow;
  if (status === 'cancelled' || status === 'problem') {
    steps = [...flow.filter((s) => reached.has(s)), status];
  }
  const current = steps.indexOf(status);

  return (
    <div>
      <ol aria-label="Shipment progress" className="flex flex-col md:flex-row">
        {steps.map((step, i) => {
          const isCurrent = i === current;
          const done = i < current || (isCurrent && step === 'completed');
          const bad = step === 'cancelled' || step === 'problem';
          return (
            <li key={step} aria-current={isCurrent ? 'step' : undefined} className="flex flex-1 gap-3 md:flex-col md:gap-2">
              <div className="flex flex-col items-center md:flex-row">
                <span
                  aria-hidden
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-medium',
                    done && 'border-primary bg-primary text-primary-foreground',
                    isCurrent && !done && 'border-primary text-primary',
                    !done && !isCurrent && 'text-muted-foreground',
                    bad && 'border-destructive text-destructive'
                  )}
                >
                  {bad ? <Icon icon={Cancel01Icon} /> : done ? <Icon icon={Tick02Icon} /> : i + 1}
                </span>
                {i < steps.length - 1 && <span aria-hidden className={cn('min-h-4 w-0.5 flex-1 md:h-0.5 md:min-h-0 md:w-auto', i < current ? 'bg-primary' : 'bg-border')} />}
              </div>
              <div className="pb-4 md:pr-2 md:pb-0">
                <p className={cn('text-sm', isCurrent ? 'font-semibold' : done ? '' : 'text-muted-foreground')}>
                  {STAGE_LABEL[step]}
                  <span className="sr-only">{done ? ', done' : isCurrent ? ', current stage' : ', not started'}</span>
                </p>
                {reached.has(step) && <p className="text-sm text-muted-foreground">{dateTime(reached.get(step)!)}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-sm text-muted-foreground">{nextStepText(status, method)}</p>
    </div>
  );
}

export function EventList({ events }: { events: Array<{ from: ShipmentStatus | null; to: ShipmentStatus; who: string; note: string | null; at: number }> }) {
  return (
    <ul className="divide-y rounded-lg border">
      {[...events].reverse().map((e, i) => (
        <li key={i} className="flex flex-col gap-1 p-3 text-sm">
          <span className="font-medium">{STAGE_LABEL[e.to]}</span>
          <span className="text-muted-foreground">{e.who}, {dateTime(e.at)}{e.note ? `. ${e.note}` : ''}</span>
        </li>
      ))}
    </ul>
  );
}
