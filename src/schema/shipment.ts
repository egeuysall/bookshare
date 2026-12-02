/** The single definition of legal shipment transitions. Convex and tests both use it. */
export const SHIPMENT_STATUSES = [
  'placed', 'accepted', 'awaiting_funding', 'packing', 'shipped', 'delivered',
  'pickup_scheduled', 'picked_up', 'completed', 'cancelled', 'problem',
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];
export type Method = 'ship' | 'pickup';
export type Actor = 'receiver' | 'giver' | 'admin' | 'system';

type Rule = { from: ShipmentStatus; to: ShipmentStatus; by: Actor[]; method?: Method };

export const RULES: Rule[] = [
  { from: 'placed', to: 'accepted', by: ['giver', 'system'] },
  { from: 'accepted', to: 'awaiting_funding', by: ['system'], method: 'ship' },
  { from: 'accepted', to: 'packing', by: ['system'], method: 'ship' },
  { from: 'awaiting_funding', to: 'packing', by: ['system'], method: 'ship' },
  { from: 'packing', to: 'shipped', by: ['giver'], method: 'ship' },
  { from: 'shipped', to: 'delivered', by: ['receiver', 'system'], method: 'ship' },
  { from: 'accepted', to: 'pickup_scheduled', by: ['receiver'], method: 'pickup' },
  { from: 'pickup_scheduled', to: 'picked_up', by: ['giver'], method: 'pickup' },
  { from: 'delivered', to: 'completed', by: ['system'] },
  { from: 'picked_up', to: 'completed', by: ['system'] },
  // Manual handoff recorded by an admin.
  { from: 'accepted', to: 'delivered', by: ['admin'], method: 'ship' },
  { from: 'awaiting_funding', to: 'delivered', by: ['admin'], method: 'ship' },
  { from: 'packing', to: 'delivered', by: ['admin'], method: 'ship' },
  // Cancellation, only before the books have left the giver.
  ...(['placed', 'accepted', 'awaiting_funding', 'packing', 'pickup_scheduled'] as const).map(
    (from): Rule => ({ from, to: 'cancelled', by: ['receiver', 'giver', 'system', 'admin'] })
  ),
  // Problems, only after the books have left the giver.
  ...(['shipped', 'delivered', 'picked_up'] as const).map(
    (from): Rule => ({ from, to: 'problem', by: ['receiver'] })
  ),
  { from: 'problem', to: 'delivered', by: ['admin'] },
  { from: 'problem', to: 'cancelled', by: ['admin'] },
];

export function canTransition(from: ShipmentStatus, to: ShipmentStatus, actor: Actor, method: Method): boolean {
  return RULES.some(
    (r) => r.from === from && r.to === to && r.by.includes(actor) && (!r.method || r.method === method)
  );
}

export function assertTransition(from: ShipmentStatus, to: ShipmentStatus, actor: Actor, method: Method): void {
  if (!canTransition(from, to, actor, method)) {
    throw new Error(`Illegal transition ${from} -> ${to} by ${actor} (${method})`);
  }
}

export const SHIP_FLOW: ShipmentStatus[] = ['placed', 'accepted', 'packing', 'shipped', 'delivered', 'completed'];
export const PICKUP_FLOW: ShipmentStatus[] = ['placed', 'accepted', 'pickup_scheduled', 'picked_up', 'completed'];

export const STAGE_LABEL: Record<ShipmentStatus, string> = {
  placed: 'Order placed',
  accepted: 'Accepted by giver',
  awaiting_funding: 'Waiting for shipping funds',
  packing: 'Being packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  pickup_scheduled: 'Pickup scheduled',
  picked_up: 'Picked up',
  completed: 'Completed',
  cancelled: 'Cancelled',
  problem: 'Problem reported',
};

export function nextStepText(status: ShipmentStatus, method: Method): string {
  switch (status) {
    case 'placed': return 'The giver has 3 days to accept. If they do not, the order is cancelled automatically.';
    case 'accepted': return method === 'pickup'
      ? 'The giver will propose pickup times. Choose one here.'
      : 'The shipment moves to packing next.';
    case 'awaiting_funding': return 'The shipping fund cannot cover postage yet. This moves on by itself when the fund is credited.';
    case 'packing': return 'The giver is packing your books and will add tracking.';
    case 'shipped': return 'Confirm delivery when the books arrive. We mark it delivered after 10 days.';
    case 'pickup_scheduled': return 'Meet at the agreed place and give the giver your pickup code.';
    case 'delivered':
    case 'picked_up': return 'Leave a review. The shipment completes when both reviews are in or after 14 days.';
    case 'completed': return 'This shipment is complete.';
    case 'cancelled': return 'This shipment was cancelled. The books are back in the catalog.';
    case 'problem': return 'An admin is looking into the problem and will update this shipment.';
  }
}

export type OrderStatus = 'in_progress' | 'delivered' | 'completed' | 'cancelled' | 'problem';

export function deriveOrderStatus(statuses: ShipmentStatus[]): OrderStatus {
  if (statuses.includes('problem')) return 'problem';
  const live = statuses.filter((s) => s !== 'cancelled');
  if (live.length === 0) return 'cancelled';
  if (live.every((s) => s === 'completed')) return 'completed';
  if (live.every((s) => s === 'completed' || s === 'delivered' || s === 'picked_up')) return 'delivered';
  return 'in_progress';
}
