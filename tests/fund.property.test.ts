import { describe, expect, test } from 'bun:test';
import fc from 'fast-check';
import { balanceOf, estimatePostage, settlePostage, signedAmount, type Entry } from '../src/schema/fund';
import { containsPersonalInfo, holdExpiry, limitError, orderNumber } from '../src/schema/rules';

const cents = fc.integer({ min: 0, max: 100_000 });

describe('fund ledger', () => {
  test('settling never drives the balance below zero and balance equals the sum', () => {
    fc.assert(fc.property(fc.array(fc.tuple(cents, cents, cents), { maxLength: 40 }), (ops) => {
      const ledger: Entry[] = [];
      for (const [credit, reserve, actual] of ops) {
        ledger.push({ kind: 'credit_manual', amountCents: signedAmount('credit_manual', credit) });
        if (reserve > balanceOf(ledger)) continue;
        ledger.push({ kind: 'reserve_postage', amountCents: signedAmount('reserve_postage', reserve) });
        try {
          ledger.push(...settlePostage(balanceOf(ledger), reserve, actual));
        } catch {
          ledger.push({ kind: 'release_postage', amountCents: reserve });
        }
        expect(balanceOf(ledger)).toBeGreaterThanOrEqual(0);
      }
      expect(balanceOf(ledger)).toBe(ledger.reduce((n, e) => n + e.amountCents, 0));
    }), { numRuns: 500 });
  });

  test('negative and fractional amounts are rejected', () => {
    expect(() => signedAmount('credit_manual', -1)).toThrow();
    expect(() => signedAmount('credit_manual', 1.5)).toThrow();
  });

  test('postage uses the first band that fits', () => {
    const bands = [{ maxOz: 32, cents: 513 }, { maxOz: 16, cents: 439 }];
    expect(estimatePostage(bands, 12)).toBe(439);
    expect(estimatePostage(bands, 17)).toBe(513);
    expect(estimatePostage(bands, 999)).toBe(513);
  });
});

describe('rules', () => {
  test('holds extend by 30 minutes and cap at 2 hours', () => {
    expect(holdExpiry(0, 0)).toBe(30 * 60_000);
    expect(holdExpiry(110 * 60_000, 0)).toBe(120 * 60_000);
  });
  test('limits explain themselves', () => {
    expect(limitError({ inCart: 5, claimed30d: 0, cartLimit: 5, monthLimit: 15 })).toBeNull();
    expect(limitError({ inCart: 6, claimed30d: 0, cartLimit: 5, monthLimit: 15 })).toContain('5 books');
    expect(limitError({ inCart: 2, claimed30d: 14, cartLimit: 5, monthLimit: 15 })).toContain('1 left');
  });
  test('personal info is detected', () => {
    for (const t of ['mail me a@b.co', 'call 847-555-0134', 'I live at 12 North Oak Street']) {
      expect(containsPersonalInfo(t)).toBe(true);
    }
    expect(containsPersonalInfo('Great packaging, arrived in 4 days.')).toBe(false);
  });
  test('order numbers have the BK format', () => {
    expect(orderNumber()).toMatch(/^BK-[A-Z2-9]{6}$/);
  });
});
