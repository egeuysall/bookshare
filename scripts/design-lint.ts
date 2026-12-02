/** Enforces the design rules. Exits 1 on any violation. Run: bun run design-lint */
import { Glob } from 'bun';

const problems: string[] = [];
const files = [...new Glob('{src,convex,seed,content,scripts}/**/*.{ts,tsx,css,md}').scanSync('.')]
  .filter((f) => !f.includes('_generated') && !f.endsWith('design-lint.ts'));

const COLOR_LITERAL = /(#[0-9a-fA-F]{3,8}\b(?![\w-])|\b(rgb|rgba|hsl|hsla|oklch|oklab)\()/;
const ARBITRARY = /(?<![\w-])-?(text|bg|border|ring|fill|stroke|p[xytrblse]?|m[xytrblse]?|gap(-[xy])?|space-[xy]|rounded(-\w+)?|leading|tracking)-\[[^\]]+\]/;
const OFF_GRID = /(?<![\w-])-?(p[xytrblse]?|m[xytrblse]?|gap(-[xy])?|space-[xy])-(0\.5|1\.5|2\.5|3\.5|5|7|9|11|14)(?![\w.\/-])/;
const BAD_TYPE = /(?<![\w-])(text-(7xl|8xl|9xl)|font-(thin|extralight|light|extrabold|black)|uppercase|bg-(linear|gradient|radial|conic)|shadow-(sm|md|lg|xl|2xl))(?![\w-])/;
const EMOJI = /\p{Extended_Pictographic}/u;
const UI_LIBS = /from ['"](@radix-ui\/|radix-ui|@base-ui|@mui\/|antd|@chakra-ui\/|@mantine\/|@headlessui\/|react-bootstrap)/;
const ICON_LIBS = /from ['"](lucide|react-icons|@heroicons\/|@tabler\/icons|phosphor-react|@phosphor-icons)/;
const INLINE_STYLE = /style=\{\{[^}]*(color|background|fontSize)/;

const LANDING_ROUTES = ['src/app/page.tsx', 'src/app/about/page.tsx', 'src/app/how-it-works/page.tsx', 'src/app/faq/page.tsx', 'src/app/support/page.tsx', 'src/app/sponsors/page.tsx'];
const LANDING_FILES = (f: string) => LANDING_ROUTES.includes(f) || /^src\/app\/(support|sponsors)\/view\.tsx$/.test(f) || f.startsWith('src/components/landing/');

for (const file of files) {
  const text = await Bun.file(file).text();
  const ui = file.startsWith('src/components/ui/');
  text.split('\n').forEach((line, i) => {
    const at = (rule: string) => problems.push(`${file}:${i + 1} ${rule}: ${line.trim().slice(0, 100)}`);
    if (EMOJI.test(line.replace(/[©®™]/g, ''))) at('emoji');
    if (ICON_LIBS.test(line)) at('only Hugeicons is allowed');
    // shadcn's own files are only adjusted for tokens; the class rules apply to app code.
    if (ui) return;
    if (file !== 'src/app/globals.css' && /\.(tsx?|css)$/.test(file) && COLOR_LITERAL.test(line)) at('color literal outside globals.css');
    if (!file.endsWith('.tsx')) return;
    if (UI_LIBS.test(line)) at('UI library other than shadcn');
    if (INLINE_STYLE.test(line)) at('inline style with color or font size');
    if (ARBITRARY.test(line)) at('arbitrary Tailwind value');
    if (OFF_GRID.test(line)) at('spacing off the 4px grid scale');
    // Shadows are allowed on popovers only.
    if (BAD_TYPE.test(line.includes('bg-popover') ? line.replace(/shadow-(sm|md|lg)/g, '') : line)) at('disallowed type, gradient or shadow');
    if (!LANDING_FILES(file) && /from ['"]@\/components\/landing\//.test(line) && file !== 'src/app/layout.tsx') at('Tailark import in an app page');
  });
}
for (const page of LANDING_ROUTES) {
  // The block may be imported by the page or by its client view.
  const view = Bun.file(page.replace(/page\.tsx$/, 'view.tsx'));
  const source = (await Bun.file(page).text()) + ((await view.exists()) ? await view.text() : '');
  if (!source.includes('@/components/landing/')) problems.push(`${page} landing page without Tailark blocks`);
}
const css = await Bun.file('src/app/globals.css').text();
for (const [, px] of css.matchAll(/--text-[a-z0-9]+: ([\d.]+)rem;/g)) {
  if (![12, 14, 16, 20, 24, 32, 48, 64].includes(Number(px) * 16)) problems.push(`globals.css font size ${Number(px) * 16}px is off the scale`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} design lint problems`);
  process.exit(1);
}
console.log(`design-lint passed on ${files.length} files`);
