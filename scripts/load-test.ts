/**
 * Concurrency check against the local Convex deployment. Read load on catalog search and
 * write contention on checkout are measured separately. Usage: bun scripts/load-test.ts
 */
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';

const url = process.argv[2] ?? 'http://127.0.0.1:3210';
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('Run load tests against a local deployment only.');
const client = new ConvexHttpClient(url);
const words = ['a', 'the', 'prince', 'love', 'guide', 'fiction', 'children', 'history', 'zzzz', ''];

async function measure(name: string, total: number, concurrency: number, call: (i: number) => Promise<unknown>) {
  const times: number[] = [];
  let failed = 0;
  let next = 0;
  const started = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < total) {
      const i = next++;
      const t = performance.now();
      try {
        await call(i);
      } catch {
        failed++;
      }
      times.push(performance.now() - t);
    }
  }));
  times.sort((a, b) => a - b);
  const at = (p: number) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * p))]!);
  const seconds = (performance.now() - started) / 1000;
  console.log(`${name}: ${total} calls at ${concurrency} concurrent, ${failed} failed, p50 ${at(0.5)} ms, p95 ${at(0.95)} ms, p99 ${at(0.99)} ms, ${Math.round(total / seconds)} req/s`);
  if (failed) process.exitCode = 1;
}

// A unique page size per call defeats the query cache.
await measure('catalog search', 600, 30, (i) => client.query(api.books.catalog, { q: words[i % words.length], limit: 1 + (i % 240), sort: i % 3 === 0 ? 'rating' : 'newest' }));
await measure('suggestions', 600, 30, (i) => client.query(api.books.suggest, { q: `${words[i % words.length]}${i % 7}` }));
