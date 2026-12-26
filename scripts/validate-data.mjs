import fs from 'node:fs';
import path from 'node:path';

/**
 * Automated Dataset & i18n Integrity Validator
 * Run via `npm run validate-data` (and enforced in GitHub Actions before deployment).
 */

const errors = [];

function assert(cond, msg) {
  if (!cond) errors.push(msg);
}

function isJapanCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 20 &&
    lat <= 47 &&
    lng >= 122 &&
    lng <= 154
  );
}

function isSafeHttpUrl(url) {
  if (!url) return true;
  if (typeof url !== 'string') return false;
  return /^https?:\/\/[^\s]+$/i.test(url.trim());
}

// 1. Validate public/data/japan-onsen.json
const onsenPath = path.resolve('public/data/japan-onsen.json');
assert(fs.existsSync(onsenPath), 'Missing public/data/japan-onsen.json');
if (fs.existsSync(onsenPath)) {
  const data = JSON.parse(fs.readFileSync(onsenPath, 'utf8'));
  assert(Array.isArray(data.prefs) && data.prefs.length === 47, `Expected 47 prefs, got ${data.prefs?.length}`);
  assert(Array.isArray(data.spots) && data.spots.length >= 5000, `Expected >= 5000 onsen spots, got ${data.spots?.length}`);
  assert(typeof data.generatedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.generatedAt), `Invalid generatedAt: ${data.generatedAt}`);

  const seenIds = new Set();
  const seenPrefs = new Set();
  let dupCount = 0;
  let badCoords = 0;
  let badUrls = 0;

  for (const row of data.spots) {
    const [id, nameJa, , prefIdx, , lat, lng, , , , , , , website, wiki] = row;
    if (!id || !nameJa) {
      errors.push(`Onsen row missing id or nameJa: ${JSON.stringify(row).slice(0, 80)}`);
      break;
    }
    if (seenIds.has(id)) dupCount++;
    seenIds.add(id);
    if (prefIdx >= 0 && prefIdx < data.prefs.length) seenPrefs.add(data.prefs[prefIdx]);
    if (!isJapanCoord(lat, lng)) badCoords++;
    if (!isSafeHttpUrl(website) || !isSafeHttpUrl(wiki)) badUrls++;
  }

  assert(dupCount === 0, `Found ${dupCount} duplicate IDs in japan-onsen.json`);
  assert(badCoords === 0, `Found ${badCoords} out-of-Japan coordinates in japan-onsen.json`);
  assert(badUrls === 0, `Found ${badUrls} non-http(s) URLs in japan-onsen.json`);
  assert(seenPrefs.size === 47, `Expected all 47 prefectures represented in japan-onsen.json, got ${seenPrefs.size}`);
  console.log(`[CHECK] japan-onsen.json: ${data.spots.length} spots, ${seenPrefs.size}/47 prefs, badUrls=${badUrls}, badCoords=${badCoords}`);
}

// 2. Validate public/data/japan-michinoeki.json
const michiPath = path.resolve('public/data/japan-michinoeki.json');
assert(fs.existsSync(michiPath), 'Missing public/data/japan-michinoeki.json');
if (fs.existsSync(michiPath)) {
  const michi = JSON.parse(fs.readFileSync(michiPath, 'utf8'));
  assert(Array.isArray(michi.stations) && michi.stations.length >= 800, `Expected >= 800 Michi-no-Eki, got ${michi.stations?.length}`);
  let badCoords = 0;
  let badUrls = 0;
  for (const row of michi.stations) {
    const [, lat, lng, , website] = row;
    if (!isJapanCoord(lat, lng)) badCoords++;
    if (!isSafeHttpUrl(website)) badUrls++;
  }
  assert(badCoords === 0, `Found ${badCoords} invalid coords in japan-michinoeki.json`);
  assert(badUrls === 0, `Found ${badUrls} non-http(s) URLs in japan-michinoeki.json`);
  console.log(`[CHECK] japan-michinoeki.json: ${michi.stations.length} stations, badUrls=${badUrls}, badCoords=${badCoords}`);
}

// 3. Validate all 4 locale modules exist & contain matching key coverage
const localeFiles = ['zhHant.ts', 'ja.ts', 'en.ts', 'ko.ts'];
const keySets = {};
for (const f of localeFiles) {
  const full = path.resolve('src/i18n/locales', f);
  assert(fs.existsSync(full), `Missing locale file: ${f}`);
  if (fs.existsSync(full)) {
    const content = fs.readFileSync(full, 'utf8');
    // Match top-level properties inside `export const XX_MESSAGES: Messages = { ... }` (4-space indent)
    const startIdx = content.indexOf(': Messages = {');
    assert(startIdx > 0, `Locale file ${f} missing ': Messages = {' declaration`);
    const body = content.slice(startIdx);
    const keys = new Set();
    for (const m of body.matchAll(/^    ([a-zA-Z0-9_]+)\s*:/gm)) {
      keys.add(m[1]);
    }
    keySets[f] = keys;
  }
}

const baseKeys = keySets['zhHant.ts'];
if (baseKeys) {
  for (const f of localeFiles.slice(1)) {
    const target = keySets[f];
    if (!target) continue;
    const missing = [...baseKeys].filter((k) => !target.has(k));
    const extra = [...target].filter((k) => !baseKeys.has(k));
    assert(missing.length === 0, `Locale ${f} missing keys: ${missing.join(', ')}`);
    assert(extra.length === 0, `Locale ${f} has extra keys: ${extra.join(', ')}`);
  }
  console.log(`[OK] i18n parity: all 4 locales aligned (${baseKeys.size} keys each)`);
}

// 4. Validate SEO & GEO discovery assets & index.html JSON-LD
const ogPath = path.resolve('public/og-cover.png');
assert(fs.existsSync(ogPath) && fs.statSync(ogPath).size > 20000, 'Missing or invalid public/og-cover.png');

const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
assert(indexHtml.includes('property="og:image"'), 'index.html missing og:image');
assert(indexHtml.includes('rel="canonical"'), 'index.html missing canonical link');
assert(indexHtml.includes('hreflang="en"'), 'index.html missing hreflang alternates');
const indexLdMatch = indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
assert(Boolean(indexLdMatch), 'index.html missing JSON-LD script');
if (indexLdMatch) {
  try {
    const parsedLd = JSON.parse(indexLdMatch[1]);
    assert(Array.isArray(parsedLd['@graph']) && parsedLd['@graph'].length >= 3, 'index.html JSON-LD @graph incomplete');
  } catch (err) {
    errors.push(`index.html JSON-LD syntax error: ${err.message}`);
  }
}

for (const pubFile of ['robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt']) {
  const full = path.resolve('public', pubFile);
  assert(fs.existsSync(full) && fs.statSync(full).size > 100, `Missing or empty public/${pubFile}`);
}
if (fs.existsSync(path.resolve('public/sitemap.xml'))) {
  const sm = fs.readFileSync(path.resolve('public/sitemap.xml'), 'utf8');
  const locCount = (sm.match(/<loc>/g) || []).length;
  assert(locCount === 52, `Expected 52 URLs in sitemap.xml (root + 4 guides + 47 prefs), got ${locCount}`);
  console.log(`[OK] SEO/GEO public files: og-cover.png, robots.txt, llms.txt, llms-full.txt, sitemap.xml (${locCount} URLs)`);
}

// 5. Optional post-build verification of all 51 generated static HTML pages in dist/
if (process.argv.includes('--check-dist-seo')) {
  const prefDir = path.resolve('dist/prefectures');
  const guideDir = path.resolve('dist/guides');
  const prefFiles = fs.existsSync(prefDir) ? fs.readdirSync(prefDir).filter((f) => f.endsWith('.html')) : [];
  const guideFiles = fs.existsSync(guideDir) ? fs.readdirSync(guideDir).filter((f) => f.endsWith('.html')) : [];
  assert(prefFiles.length === 47, `Expected 47 dist/prefectures/*.html, got ${prefFiles.length}`);
  assert(guideFiles.length === 4, `Expected 4 dist/guides/*.html, got ${guideFiles.length}`);

  let badLdPages = 0;
  for (const [dir, list] of [[prefDir, prefFiles], [guideDir, guideFiles]]) {
    for (const f of list) {
      const html = fs.readFileSync(path.join(dir, f), 'utf8');
      const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      if (!m) {
        badLdPages++;
        continue;
      }
      try {
        JSON.parse(m[1]);
      } catch {
        badLdPages++;
      }
    }
  }
  assert(badLdPages === 0, `Found ${badLdPages} static SEO pages with missing/invalid JSON-LD`);
  console.log(`[OK] dist/ static SEO pages: ${prefFiles.length} prefectures + ${guideFiles.length} guides, 0 JSON-LD errors`);
}

if (errors.length > 0) {
  console.error('\n[FAILED] Data validation errors:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log('\nAll dataset & i18n integrity checks passed!');
