import fs from 'node:fs';
import path from 'node:path';

const SPARQL_P2 = `
SELECT ?item ?jaLabel ?zhHantLabel ?zhLabel ?coord ?website ?jaWiki WHERE {
  ?item wdt:P17 wd:Q17 .
  { ?item wdt:P31/wdt:P279* wd:Q1125292 . }
  UNION
  { ?item wdt:P31/wdt:P279* wd:Q11509195 . }
  UNION
  { ?item wdt:P31/wdt:P279* wd:Q11391750 . }
  UNION
  { ?item wdt:P31/wdt:P279* wd:Q11635129 . }
  UNION
  { ?item wdt:P31/wdt:P279* wd:Q13424303 . }
  ?item wdt:P625 ?coord .
  OPTIONAL { ?item rdfs:label ?jaLabel FILTER(LANG(?jaLabel) = "ja") }
  OPTIONAL { ?item rdfs:label ?zhHantLabel FILTER(LANG(?zhHantLabel) = "zh-hant") }
  OPTIONAL { ?item rdfs:label ?zhLabel FILTER(LANG(?zhLabel) = "zh") }
  OPTIONAL { ?item wdt:P856 ?website }
  OPTIONAL {
    ?jaWiki schema:about ?item ;
            schema:isPartOf <https://ja.wikipedia.org/> .
  }
}
LIMIT 5000
`;

async function main() {
  const outPath = path.resolve('scripts/raw-osm/wikidata-onsen.json');
  const prev = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : [];
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(SPARQL_P2)}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/sparql-results+json',
      'User-Agent': 'YuchoJapanOnsenMap/2.0',
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const seen = new Set(prev.map((x) => `${x.ja}_${x.lat}`));
  let added = 0;
  for (const b of json.results?.bindings || []) {
    const m = /Point\(([-\d.]+)\s+([-\d.]+)\)/.exec(b.coord?.value || '');
    const lat = m ? parseFloat(m[2]) : null;
    const lng = m ? parseFloat(m[1]) : null;
    const ja = b.jaLabel?.value || '';
    if (!lat || !lng || !ja) continue;
    const k = `${ja}_${lat}`;
    if (seen.has(k)) continue;
    seen.add(k);
    prev.push({
      ja,
      zh: b.zhHantLabel?.value || b.zhLabel?.value || '',
      lng,
      lat,
      website: b.website?.value || '',
      wiki: b.jaWiki?.value || '',
    });
    added++;
  }
  fs.writeFileSync(outPath, JSON.stringify(prev));
  console.log(`Wikidata P2 added: ${added}, Total Wikidata rows: ${prev.length}`);
}

main().catch((e) => console.warn('Wikidata P2 note:', e.message));
