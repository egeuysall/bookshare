import { internalMutation } from './_generated/server';

const SOURCE = 'USPS Notice 123 Media Mail retail, https://www.usps.com/business/prices/2026/m-media-mail-retail-and-comm.csv';
// Cents for 1 lb through 70 lb, effective 2026-10-04, looked up 2026-11-26.
const CENTS = [439,513,586,660,734,808,881,955,1029,1102,1176,1250,1323,1397,1471,1544,1618,1692,1765,1839,1913,1986,2060,2134,2207,2281,2355,2429,2502,2576,2650,2723,2797,2871,2944,3018,3092,3165,3239,3313,3386,3460,3534,3607,3681,3755,3828,3902,3976,4049,4123,4197,4271,4344,4418,4492,4565,4639,4713,4786,4860,4934,5007,5081,5155,5228,5302,5376,5449,5523];

/** Fills the rate table once. Admins edit it afterwards. Safe in production. */
export const install = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (await ctx.db.query('postageRates').first()) return 0;
    for (const [i, cents] of CENTS.entries()) {
      await ctx.db.insert('postageRates', { maxOz: (i + 1) * 16, cents, source: SOURCE, effectiveFrom: '2026-10-04' });
    }
    return CENTS.length;
  },
});
