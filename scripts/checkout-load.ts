/**
 * Checkout contention against the local deployment: many receivers race for a few copies.
 * Passes only if exactly COPIES holds and orders succeed and stock ends at zero.
 * Each call is a separate `convex run`, so latency includes CLI start-up. Usage: bun scripts/checkout-load.ts
 */
const PEOPLE = 24;
const COPIES = 5;
const run = Date.now().toString(36);

async function call<T>(fn: string, args: object, who?: string): Promise<T> {
  const identity = who
    ? ['--identity', JSON.stringify({ subject: `load_${run}_${who}`, issuer: 'https://load.test', name: `Load ${who}`, email: `load-${who}-${run}+clerk_test@example.com`, ...(who === 'admin' ? { metadata: { role: 'admin' } } : {}) })]
    : [];
  const proc = Bun.spawn(['npx', 'convex', 'run', fn, JSON.stringify(args), ...identity], { env: { ...process.env, CONVEX_AGENT_MODE: 'anonymous' }, stdout: 'pipe', stderr: 'pipe' });
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(err.match(/ConvexError: .*/)?.[0] ?? err.slice(0, 300));
  return (out.trim() ? JSON.parse(out) : null) as T;
}

const started = Date.now();
let failed = false;
try {
  for (const who of ['giver', 'admin']) await call('users:ensure', {}, who);
  await call('users:updateProfile', { displayName: 'Load Giver', area: { city: 'Evanston', state: 'IL' }, supporterPublic: false }, 'giver');
  const { id } = await call<{ id: string }>('books:create', {
    photoIds: [],
    listing: { isbn: '', title: `Load test ${run}`, author: 'Load Author', language: 'English', categories: ['fiction'], ageLevel: 'adult', condition: 'good', description: '', size: 'paperback', weightOz: 10, canShip: false, canPickup: true, meetingPlaces: 'Library lobby', pickupCity: 'Evanston', pickupState: 'IL', giverPaysPostage: false, quantity: COPIES },
  }, 'giver');
  await call('admin:moderateListing', { id, approve: true }, 'admin');
  const people = Array.from({ length: PEOPLE }, (_, i) => `r${i}`);
  for (let i = 0; i < people.length; i += 6) await Promise.all(people.slice(i, i + 6).map((p) => call('users:ensure', {}, p)));

  const holds = await Promise.allSettled(people.map((p) => call('cart:add', { bookId: id, quantity: 1, method: 'pickup' }, p)));
  const holders = people.filter((_, i) => holds[i]!.status === 'fulfilled');
  const reasons = new Set(holds.flatMap((h) => (h.status === 'rejected' ? [String((h.reason as Error).message)] : [])));
  console.log(`hold: ${PEOPLE} at once for ${COPIES} copies, ${holders.length} held. Refusals: ${[...reasons].join(' | ')}`);

  // Every holder submits twice with one key: a double click must still make one order.
  const placed = await Promise.all(holders.map(async (p) => {
    const cart = await call<{ lines: Array<{ id: string }> }>('cart:get', { since: 0 }, p);
    const args = { idempotencyKey: `load-${run}-${p}`, methods: cart.lines.map((l) => ({ cartItemId: l.id, method: 'pickup' })) };
    const both = await Promise.all([call<{ orderNumber: string }>('orders:place', args, p), call<{ orderNumber: string }>('orders:place', args, p)]);
    if (both[0].orderNumber !== both[1].orderNumber) throw new Error('A double submit made two orders.');
    return both[0].orderNumber;
  }));
  const book = await call<{ quantityAvailable: number }>('books:get', { id });
  console.log(`place: ${placed.length * 2} submits, ${new Set(placed).size} orders, ${book.quantityAvailable} copies left, ${Math.round((Date.now() - started) / 1000)} s total`);
  if (holders.length !== COPIES || new Set(placed).size !== COPIES || book.quantityAvailable !== 0) throw new Error('Stock did not add up.');
  console.log('PASS');
} catch (error) {
  failed = true;
  console.error('FAIL', (error as Error).message);
} finally {
  await call('seed:removeTestListings', {});
}
process.exit(failed ? 1 : 0);

export {};
