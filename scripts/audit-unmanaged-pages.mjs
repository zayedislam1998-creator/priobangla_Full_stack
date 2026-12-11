#!/usr/bin/env node
/**
 * Unmanaged Page Content Detector
 * Scans routes, Page Sections CMS categories, legacy sectionService blueprints,
 * App.tsx InfoLandingPage blocks, and getTxt(...) SiteText keys across components.
 *
 * Usage:
 *   node scripts/audit-unmanaged-pages.mjs
 *   node scripts/audit-unmanaged-pages.mjs --write   (writes snapshot to .agents/mobile-and-cms-architecture/LIVE_CONTENT_AUDIT_SNAPSHOT.md)
 */
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFile(path.join(ROOT, rel), 'utf8');

async function main() {
  const [constantsSrc, appSrc, sectionServiceSrc, aboutSrc] = await Promise.all([
    read('components/manager/pageSections/pageSectionConstants.tsx'),
    read('App.tsx'),
    read('services/sectionService.ts'),
    read('components/AboutPage.tsx'),
  ]);

  // 1. Extract Page Sections CMS categories
  const catMatch = constantsSrc.match(/export const PAGE_CATEGORIES = \[([\s\S]*?)\] as const;/);
  const categories = [];
  if (catMatch) {
    const blockRe = /\{\s*id:\s*'([^']+)',\s*label:\s*'([^']+)'[\s\S]*?pages:\s*\[([\s\S]*?)\]/g;
    for (const m of catMatch[1].matchAll(blockRe)) {
      const pages = [...m[3].matchAll(/'([^']+)'/g)].map(item => item[1]);
      categories.push({ id: m[1], label: m[2], pages });
    }
  }

  // 2. Scan all TSX components for getTxt('key', 'fallback') calls
  const componentFiles = (await readdir(path.join(ROOT, 'components')))
    .filter(name => name.endsWith('.tsx'))
    .sort();
  const siteTextsByFile = [];
  for (const file of componentFiles) {
    const src = await read(`components/${file}`);
    const keys = [];
    for (const m of src.matchAll(/getTxt\(\s*'([^']+)'\s*,\s*'([^']*)'\s*\)/g)) {
      keys.push({ key: m[1], fallback: m[2] });
    }
    if (keys.length) siteTextsByFile.push({ file: `components/${file}`, keys });
  }

  // 3. Extract hardcoded InfoLandingPage blocks in App.tsx
  const infoPages = [];
  for (const m of appSrc.matchAll(/case\s+Page\.([A-Z0-9_]+):\s*return\s*<InfoLandingPage\s+title="([^"]+)"\s+subtitle="([^"]+)"/g)) {
    infoPages.push({ pageEnum: m[1], title: m[2], subtitle: m[3] });
  }

  // 4. Extract AboutPage hardcoded variantCopy entries
  const aboutVariants = [];
  for (const m of aboutSrc.matchAll(/(\w+):\s*\{\s*title:\s*'([^']+)',\s*subtitle:\s*'([^']+)'/g)) {
    aboutVariants.push({ variant: m[1], title: m[2], subtitle: m[3] });
  }

  // 5. Extract defaultConfigs legacy page blueprints in sectionService.ts
  const legacyBlueprints = [];
  for (const m of sectionServiceSrc.matchAll(/pageId:\s*Page\.([A-Z0-9_]+),\s*pageName:\s*'([^']+)',\s*sections:\s*\[([\s\S]*?)\]\s*\}/g)) {
    const components = [...m[3].matchAll(/componentName:\s*'([^']+)'/g)].map(c => c[1]);
    legacyBlueprints.push({ pageEnum: m[1], pageName: m[2], components });
  }

  const totalPages = categories.reduce((sum, c) => sum + c.pages.length, 0);
  const totalSiteTextKeys = siteTextsByFile.reduce((sum, f) => sum + f.keys.length, 0);

  const lines = [
    '# Live Unmanaged Page Content Audit Snapshot',
    '',
    `**Generated:** ${new Date().toISOString().slice(0, 10)} by \`node scripts/audit-unmanaged-pages.mjs\``,
    '',
    '## Summary',
    `- **Categorized Pages in Page Sections CMS:** ${totalPages} across ${categories.length} Page Types`,
    `- **Legacy Blueprint Pages (\`sectionService.ts\`):** ${legacyBlueprints.length}`,
    `- **Hardcoded \`InfoLandingPage\` Routes (\`App.tsx\`):** ${infoPages.length}`,
    `- **Hardcoded \`AboutPage\` Variants:** ${aboutVariants.length}`,
    `- **Legacy \`SiteText\` (\`getTxt\`) References in Components:** ${totalSiteTextKeys} across ${siteTextsByFile.length} files`,
    '',
    '## 1. Page Sections CMS Categories',
    ...categories.map(c => `- **${c.label}** (\`${c.id}\`, ${c.pages.length}): ${c.pages.map(p => `\`${p}\``).join(', ')}`),
    '',
    '## 2. Hardcoded `InfoLandingPage` Routes (`App.tsx`)',
    '| Page Enum | Title | Subtitle |',
    '| --- | --- | --- |',
    ...infoPages.map(p => `| \`Page.${p.pageEnum}\` | ${p.title} | ${p.subtitle} |`),
    '',
    '## 3. Hardcoded `AboutPage` Variants (`components/AboutPage.tsx`)',
    '| Variant | Title | Subtitle |',
    '| --- | --- | --- |',
    ...aboutVariants.map(v => `| \`${v.variant}\` | ${v.title} | ${v.subtitle} |`),
    '',
    '## 4. Legacy Blueprints (`services/sectionService.ts`)',
    '| Page Enum | Page Name | Built-in Components |',
    '| --- | --- | --- |',
    ...legacyBlueprints.map(b => `| \`Page.${b.pageEnum}\` | ${b.pageName} | ${b.components.map(c => `\`${c}\``).join(', ')} |`),
    '',
    '## 5. `SiteText` (`getTxt`) Keys Outside CMS Gadgets',
    ...siteTextsByFile.flatMap(entry => [
      `### \`${entry.file}\``,
      ...entry.keys.map(k => `- \`${k.key}\`: "${k.fallback}"`),
    ]),
    '',
  ];

  const markdown = lines.join('\n');
  if (process.argv.includes('--write')) {
    const outPath = path.join(ROOT, '.agents', 'mobile-and-cms-architecture', 'LIVE_CONTENT_AUDIT_SNAPSHOT.md');
    await writeFile(outPath, markdown, 'utf8');
    console.log(`Wrote snapshot to ${path.relative(ROOT, outPath)} (${totalPages} pages, ${totalSiteTextKeys} SiteText keys, ${infoPages.length} InfoLandingPage routes).`);
  } else {
    console.log(markdown);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
