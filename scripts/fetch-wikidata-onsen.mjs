import fs from 'node:fs';
import path from 'node:path';

/**
 * Fetches structured Japanese Onsen & Sento metadata from Wikidata SPARQL:
 * - Japanese label, Traditional Chinese (zh-hant / zh-tw) label, coordinates, official website, Japanese Wikipedia link
 * Used to enrich OSM onsen points with authentic zh-Hant names & Wikipedia references.
 */
const SPARQL = `
SELECT ?item ?jaLabel ?zhHantLabel ?zhLabel ?coord ?website ?jaWiki WHERE {
  ?item wdt:P17 wd:Q17 .
  { ?item wdt:P31/wdt:P279* wd:Q655311 . }
  UNION
  { ?item wdt:P31/wdt:P279* wd:Q177380 . }
  UNION
  { ?item wdt:P31/wdt:P279* wd:Q28031854 . }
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
LIMIT 6000
`;

async function main() {
  const outPath = path.resolve('scripts/raw-osm/wikidata-onsen.json');
  if (fs.existsSync(outPath)) {
    const data = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    console.log(`[CACHE] Wikidata onsen rows: ${data.length}`);
    return;
  }

  console.log('[FETCH] Querying Wikidata SPARQL for Japan onsen & sento...');
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(SPARQL)}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/sparql-results+json',
      'User-Agent': 'YuchoJapanOnsenMap/2.0 (https://localhost; educational project)',
    },
  });
  if (!res.ok) {
    throw new Error(`Wikidata HTTP ${res.status}`);
  }
  const json = await res.json();
  const rows = (json.results?.bindings || []).map((b) => {
    const m = /Point\(([-\d.]+)\s+([-\d.]+)\)/.exec(b.coord?.value || '');
    return {
      ja: b.jaLabel?.value || '',
      zh: b.zhHantLabel?.value || b.zhLabel?.value || '',
      lng: m ? parseFloat(m[1]) : null,
      lat: m ? parseFloat(m[2]) : null,
      website: b.website?.value || '',
      wiki: b.jaWiki?.value || '',
    };
  }).filter((r) => r.lat && r.lng && r.ja);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(rows));
  console.log(`OK: Wikidata enriched rows saved: ${rows.length}`);
}

main().catch((err) => {
  console.warn('Wikidata fetch optional warning:', err.message);
});
