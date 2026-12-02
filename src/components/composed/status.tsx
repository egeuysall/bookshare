import { Badge } from '@/components/ui/badge';
import { STAGE_LABEL, type ShipmentStatus } from '@/schema/shipment';
import { label } from '@/schema/enums';
import { cn } from '@/lib/utils';

const TONE: Record<string, string> = {
  delivered: 'text-success', completed: 'text-success', picked_up: 'text-success', available: 'text-success',
  cancelled: 'text-destructive', problem: 'text-destructive', rejected: 'text-destructive',
  awaiting_funding: 'text-warning', pending: 'text-warning', held: 'text-warning',
};

export function StatusBadge({ status }: { status: string }) {
  const text = STAGE_LABEL[status as ShipmentStatus] ?? label(status);
  return <Badge variant="outline" className={cn(TONE[status])}>{text}</Badge>;
}
