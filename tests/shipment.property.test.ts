import { describe, expect, test } from 'bun:test';
import fc from 'fast-check';
import {
  canTransition, deriveOrderStatus, SHIPMENT_STATUSES, type Actor, type Method, type ShipmentStatus,
} from '../src/schema/shipment';

const actor = fc.constantFrom<Actor>('receiver', 'giver', 'admin', 'system');
const status = fc.constantFrom<ShipmentStatus>(...SHIPMENT_STATUSES);
const method = fc.constantFrom<Method>('ship', 'pickup');

describe('shipment state machine', () => {
  test('random walks never reach a stage that belongs to the other method', () => {
    fc.assert(fc.property(method, fc.array(fc.tuple(status, actor), { maxLength: 60 }), (m, steps) => {
      let s: ShipmentStatus = 'placed';
      const seen: ShipmentStatus[] = [s];
      for (const [to, by] of steps) if (canTransition(s, to, by, m)) seen.push((s = to));
      const banned = m === 'ship' ? ['pickup_scheduled', 'picked_up'] : ['awaiting_funding', 'packing', 'shipped'];
      expect(seen.some((x) => banned.includes(x))).toBe(false);
    }), { numRuns: 2000 });
  });

  test('cancelled and completed are terminal, so copies cannot be reserved or restocked twice', () => {
    fc.assert(fc.property(status, actor, method, (to, by, m) => {
      expect(canTransition('cancelled', to, by, m)).toBe(false);
      expect(canTransition('completed', to, by, m)).toBe(false);
    }));
  });

  test('nothing can be cancelled directly after the books left the giver, except by resolving a problem', () => {
    for (const from of ['shipped', 'delivered', 'picked_up'] as const) {
      for (const by of ['receiver', 'giver', 'system', 'admin'] as const) {
        expect(canTransition(from, 'cancelled', by, 'ship')).toBe(false);
      }
    }
  });

  test('order status derives from shipments', () => {
    expect(deriveOrderStatus(['completed', 'problem'])).toBe('problem');
    expect(deriveOrderStatus(['cancelled', 'cancelled'])).toBe('cancelled');
    expect(deriveOrderStatus(['completed', 'cancelled'])).toBe('completed');
    expect(deriveOrderStatus(['delivered', 'picked_up'])).toBe('delivered');
    expect(deriveOrderStatus(['delivered', 'packing'])).toBe('in_progress');
  });
});
