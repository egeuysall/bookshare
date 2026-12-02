/**
 * Capture screenshots through Aside and write them into the repo.
 * Aside's REPL cannot write outside its session folder, so the PNG is
 * printed as base64 and decoded here.
 * Usage: bun scripts/shot.ts <outDir> <name=url>... [--widths=375,768,1440] [--full]
 */
const args = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith('--'));
const [outDir, ...pairs] = args.filter((a) => !a.startsWith('--'));
if (!outDir || pairs.length === 0) throw new Error('usage: shot.ts <outDir> <name=url>...');
const widths = (flags.find((f) => f.startsWith('--widths='))?.split('=')[1] ?? '375,768,1440')
  .split(',')
  .map(Number);
const full = flags.includes('--full');
const targets = pairs.map((p) => {
  const i = p.indexOf('=');
  return { name: p.slice(0, i), url: p.slice(i + 1) };
});

const code = `
const targets = ${JSON.stringify(targets)};
const p = await openTab('about:blank');
const errors = [];
for (const t of targets) for (const w of ${JSON.stringify(widths)}) {
  await p.setViewportSize({ width: w, height: 900 });
  await p.goto(t.url);
  await sleep(1800);
  const metrics = await p.evaluate(() => {
    const small = [...document.querySelectorAll('body *')].filter((e) => e.getClientRects().length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14 && !e.closest('[data-allow-small],nextjs-portal')).map((e) => e.textContent.trim().slice(0, 30)).slice(0, 5);
    return { overflow: document.documentElement.scrollWidth - window.innerWidth, small, primary: [...document.querySelectorAll('[data-slot=button][data-variant=default]')].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()) };
  });
  console.log('METRICS ' + t.name + ' ' + w + ' ' + JSON.stringify(metrics));
  const png = await p.screenshot({ fullPage: ${full} });
  console.log('PNG ' + t.name + '-' + w + ' ' + Buffer.from(png).toString('base64'));
}
const logs = await p.console.logs(); console.log('ERRORS ' + JSON.stringify(logs.filter((l) => l.type === 'error').map((l) => String(l.text).slice(0, 300)).slice(0, 8)));
await closeTab(p);
`;
const proc = Bun.spawn(['aside', 'repl', code], { stdout: 'pipe', stderr: 'pipe' });
const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
await Bun.$`mkdir -p ${outDir}`;
let saved = 0;
for (const line of out.split('\n')) {
  const png = line.match(/^PNG (\S+) (\S+)$/);
  if (png) {
    await Bun.write(`${outDir}/${png[1]}.png`, Buffer.from(png[2]!, 'base64'));
    saved++;
  } else if (line.startsWith('METRICS') || line.startsWith('ERRORS') || /error/i.test(line)) {
    console.log(line.slice(0, 600));
  }
}
console.log(`saved ${saved} screenshots to ${outDir}`);

export {};
