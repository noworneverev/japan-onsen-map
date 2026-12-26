import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

/**
 * Zero-cost Build-Time SEO & GEO Static Generator for 湯帳 YUCHŌ
 *
 * Generates from live verified datasets (zero hardcoded stale numbers):
 *  - public/robots.txt (welcomes Googlebot, Bingbot & AI Search crawlers)
 *  - public/sitemap.xml (52 canonical URLs with hreflang annotations)
 *  - public/llms.txt & public/llms-full.txt (llmstxt.org GEO discovery)
 *  - dist/prefectures/{slug}.html (47 prefecture day-use onsen atlas pages w/ JSON-LD)
 *  - dist/guides/{zh-hant,ja,en,ko}.html (4 multilingual landing & FAQ pages w/ hreflang)
 */

const SITE_URL = (process.env.VITE_SITE_URL || 'https://noworneverev.github.io/japan-onsen-map').replace(/\/+$/, '');
const WRITE_DIST = process.argv.includes('--dist') || fs.existsSync(path.resolve('dist'));

const PREFS = [
  { code: '01', slug: 'hokkaido', ja: '北海道', zh: '北海道', en: 'Hokkaido', ko: '홋카이도', region: '北海道', hubs: '登別・定山溪・函館・洞爺湖・十勝川' },
  { code: '02', slug: 'aomori', ja: '青森県', zh: '青森縣', en: 'Aomori', ko: '아오모리', region: '東北', hubs: '酸ヶ湯・不老不死・淺蟲・十和田' },
  { code: '03', slug: 'iwate', ja: '岩手県', zh: '岩手縣', en: 'Iwate', ko: '이와테', region: '東北', hubs: '花卷・鉛溫泉・夏油・八幡平' },
  { code: '04', slug: 'miyagi', ja: '宮城県', zh: '宮城縣', en: 'Miyagi', ko: '미야기', region: '東北', hubs: '鳴子・秋保・作並・遠刈田' },
  { code: '05', slug: 'akita', ja: '秋田県', zh: '秋田縣', en: 'Akita', ko: '아키타', region: '東北', hubs: '乳頭溫泉鄉・玉川・男鹿・小安峽' },
  { code: '06', slug: 'yamagata', ja: '山形県', zh: '山形縣', en: 'Yamagata', ko: '야마가타', region: '東北', hubs: '藏王・銀山・上山・赤湯・肘折' },
  { code: '07', slug: 'fukushima', ja: '福島県', zh: '福島縣', en: 'Fukushima', ko: '후쿠시마', region: '東北', hubs: '飯坂・高湯・東山・土湯・磐城湯本' },
  { code: '08', slug: 'ibaraki', ja: '茨城県', zh: '茨城縣', en: 'Ibaraki', ko: '이바라키', region: '關東', hubs: '袋田・大洗・五浦・筑波山' },
  { code: '09', slug: 'tochigi', ja: '栃木県', zh: '栃木縣', en: 'Tochigi', ko: '도치기', region: '關東', hubs: '那須・鬼怒川・日光湯元・鹽原' },
  { code: '10', slug: 'gunma', ja: '群馬県', zh: '群馬縣', en: 'Gunma', ko: '군마', region: '關東', hubs: '草津・伊香保・四萬・萬座・寶川' },
  { code: '11', slug: 'saitama', ja: '埼玉県', zh: '埼玉縣', en: 'Saitama', ko: '사이타마', region: '關東', hubs: '秩父・小川町・大宮・杉戶' },
  { code: '12', slug: 'chiba', ja: '千葉県', zh: '千葉縣', en: 'Chiba', ko: '지바', region: '關東', hubs: '養老溪谷・犬吠埼・勝浦・鴨川' },
  { code: '13', slug: 'tokyo', ja: '東京都', zh: '東京都', en: 'Tokyo', ko: '도쿄', region: '關東', hubs: '蒲田黑湯・下町錢湯・高尾山・奧多摩' },
  { code: '14', slug: 'kanagawa', ja: '神奈川県', zh: '神奈川縣', en: 'Kanagawa', ko: '가나가와', region: '關東', hubs: '箱根湯本・強羅・湯河原・江之島' },
  { code: '15', slug: 'niigata', ja: '新潟県', zh: '新潟縣', en: 'Niigata', ko: '니가타', region: '甲信越・北陸', hubs: '越後湯澤・月岡・赤倉・松之山' },
  { code: '16', slug: 'toyama', ja: '富山県', zh: '富山縣', en: 'Toyama', ko: '도야마', region: '甲信越・北陸', hubs: '宇奈月・氷見・金太郎・立山' },
  { code: '17', slug: 'ishikawa', ja: '石川県', zh: '石川縣', en: 'Ishikawa', ko: '이시카와', region: '甲信越・北陸', hubs: '加賀溫泉鄉（山代・山中・片山津）・和倉' },
  { code: '18', slug: 'fukui', ja: '福井県', zh: '福井縣', en: 'Fukui', ko: '후쿠이', region: '甲信越・北陸', hubs: '蘆原溫泉・越前海岸・三國' },
  { code: '19', slug: 'yamanashi', ja: '山梨県', zh: '山梨縣', en: 'Yamanashi', ko: '야마나시', region: '甲信越・北陸', hubs: 'ほったらかし・河口湖・石和・增富・下部' },
  { code: '20', slug: 'nagano', ja: '長野県', zh: '長野縣', en: 'Nagano', ko: '나가노', region: '甲信越・北陸', hubs: '野澤・澀溫泉・白骨・諏訪・別所・白馬' },
  { code: '21', slug: 'gifu', ja: '岐阜県', zh: '岐阜縣', en: 'Gifu', ko: '기후', region: '東海', hubs: '下呂・奧飛驒（平湯・新穗高）・濁河' },
  { code: '22', slug: 'shizuoka', ja: '静岡県', zh: '靜岡縣', en: 'Shizuoka', ko: '시즈오카', region: '東海', hubs: '熱海・伊東・修善寺・下田・寸又峽' },
  { code: '23', slug: 'aichi', ja: '愛知県', zh: '愛知縣', en: 'Aichi', ko: '아이치', region: '東海', hubs: '蒲郡・湯谷・名古屋日歸錢湯・猿投' },
  { code: '24', slug: 'mie', ja: '三重県', zh: '三重縣', en: 'Mie', ko: '미에', region: '東海', hubs: '湯之山・榊原・長島・鳥羽・伊勢志摩' },
  { code: '25', slug: 'shiga', ja: '滋賀県', zh: '滋賀縣', en: 'Shiga', ko: '시가', region: '近畿', hubs: '雄琴・長濱太閤・信樂・琵琶湖周邊' },
  { code: '26', slug: 'kyoto', ja: '京都府', zh: '京都府', en: 'Kyoto', ko: '교토', region: '近畿', hubs: '嵐山・京都傳統錢湯・鞍馬・夕日浦' },
  { code: '27', slug: 'osaka', ja: '大阪府', zh: '大阪府', en: 'Osaka', ko: '오사카', region: '近畿', hubs: '犬鳴山・箕面・大阪天然溫泉錢湯' },
  { code: '28', slug: 'hyogo', ja: '兵庫県', zh: '兵庫縣', en: 'Hyogo', ko: '효고', region: '近畿', hubs: '有馬金泉銀泉・城崎七外湯・湯村・淡路島' },
  { code: '29', slug: 'nara', ja: '奈良県', zh: '奈良縣', en: 'Nara', ko: '나라', region: '近畿', hubs: '十津川（源泉掛流宣言）・洞川・吉野' },
  { code: '30', slug: 'wakayama', ja: '和歌山県', zh: '和歌山縣', en: 'Wakayama', ko: '와카야마', region: '近畿', hubs: '白濱崎之湯・川湯仙人風呂・湯之峰・龍神' },
  { code: '31', slug: 'tottori', ja: '鳥取県', zh: '鳥取縣', en: 'Tottori', ko: '돗토리', region: '中國', hubs: '三朝・皆生・吉岡・岩井' },
  { code: '32', slug: 'shimane', ja: '島根県', zh: '島根縣', en: 'Shimane', ko: '시마네', region: '中國', hubs: '玉造・溫泉津・有福・湯之川' },
  { code: '33', slug: 'okayama', ja: '岡山県', zh: '岡山縣', en: 'Okayama', ko: '오카야마', region: '中國', hubs: '湯原（砂湯）・湯鄉・奧津' },
  { code: '34', slug: 'hiroshima', ja: '広島県', zh: '廣島縣', en: 'Hiroshima', ko: '히로시마', region: '中國', hubs: '宮濱・湯來・鞆之浦・廣島市區錢湯' },
  { code: '35', slug: 'yamaguchi', ja: '山口県', zh: '山口縣', en: 'Yamaguchi', ko: '야마구치', region: '中國', hubs: '長門湯本・湯田・俵山・川棚' },
  { code: '36', slug: 'tokushima', ja: '徳島県', zh: '德島縣', en: 'Tokushima', ko: '도쿠시마', region: '四國', hubs: '祖谷溪・新祖谷・神山・大步危' },
  { code: '37', slug: 'kagawa', ja: '香川県', zh: '香川縣', en: 'Kagawa', ko: '가가와', region: '四國', hubs: '琴平・鹽江・佛生山・高松' },
  { code: '38', slug: 'ehime', ja: '愛媛県', zh: '愛媛縣', en: 'Ehime', ko: '에히메', region: '四國', hubs: '道後溫泉本館・飛鳥乃湯泉・鈍川' },
  { code: '39', slug: 'kochi', ja: '高知県', zh: '高知縣', en: 'Kochi', ko: '고치', region: '四國', hubs: '馬路・足摺・松葉川・四萬十' },
  { code: '40', slug: 'fukuoka', ja: '福岡県', zh: '福岡縣', en: 'Fukuoka', ko: '후쿠오카', region: '九州・沖繩', hubs: '二日市・原鶴・筑後川・博多日歸湯' },
  { code: '41', slug: 'saga', ja: '佐賀県', zh: '佐賀縣', en: 'Saga', ko: '사가', region: '九州・沖繩', hubs: '嬉野（美肌湯）・武雄（元湯）・古湯' },
  { code: '42', slug: 'nagasaki', ja: '長崎県', zh: '長崎縣', en: 'Nagasaki', ko: '나가사키', region: '九州・沖繩', hubs: '雲仙・小濱・島原・平戶' },
  { code: '43', slug: 'kumamoto', ja: '熊本県', zh: '熊本縣', en: 'Kumamoto', ko: '구마모토', region: '九州・沖繩', hubs: '黑川溫泉（入湯手形）・杖立・山鹿・人吉・阿蘇' },
  { code: '44', slug: 'oita', ja: '大分県', zh: '大分縣', en: 'Oita', ko: '오이타', region: '九州・沖繩', hubs: '別府八湯（竹瓦・鐵輪・明礬）・由布院・長湯碳酸泉' },
  { code: '45', slug: 'miyazaki', ja: '宮崎県', zh: '宮崎縣', en: 'Miyazaki', ko: '미야자키', region: '九州・沖繩', hubs: '京町・蝦野・青島・北鄉' },
  { code: '46', slug: 'kagoshima', ja: '鹿児島県', zh: '鹿兒島縣', en: 'Kagoshima', ko: '가고시마', region: '九州・沖繩', hubs: '指宿砂蒸・霧島・妙見・鹿兒島市區溫泉錢湯' },
  { code: '47', slug: 'okinawa', ja: '沖縄県', zh: '沖繩縣', en: 'Okinawa', ko: '오키나와', region: '九州・沖繩', hubs: '瀨長島龍神之湯・猿人之湯・北谷ちゅらーゆ' },
];

const CAT_LABELS_ZH = {
  day_onsen: '日歸溫泉館',
  public_bath: '共同浴場・外湯',
  sento: '溫泉錢湯',
  ryokan_day: '旅館立寄湯',
  ashiyu: '免費足湯',
  noten: '秘湯・野湯',
  ryokan_stay: '住宿限定旅館',
};

const SPRING_LABELS = {
  simple: { zh: '單純溫泉', ja: '単純温泉', en: 'Simple Thermal', ko: '단순온천', note: '無色透明、溫和順口，適合長泡與初次泡湯' },
  chloride: { zh: '氯化物泉', ja: '塩化物泉', en: 'Chloride Spring', ko: '염화물천', note: '微鹹保溫力強，泡完不易著涼（溫熱之湯）' },
  bicarbonate: { zh: '碳酸氫鹽泉', ja: '炭酸水素塩泉', en: 'Bicarbonate Spring', ko: '탄산수소염천', note: '軟化角質滑溜如化妝水（三大美肌泉質）' },
  sulfate: { zh: '硫酸鹽泉', ja: '硫酸塩泉', en: 'Sulfate Spring', ko: '황산염천', note: '滋潤肌膚、舒緩旅途疲勞（癒傷之湯）' },
  carbon_dioxide: { zh: '二氧化碳泉', ja: '二酸化炭素泉', en: 'Carbonated Spring', ko: '이산화탄소천', note: '天然微溫氣泡泉，促進血液循環（如長湯ラムネ）' },
  iron: { zh: '含鐵泉', ja: '含鉄泉', en: 'Iron Spring', ko: '함철천', note: '接觸空氣呈赤茶色金泉（如有馬金泉）' },
  acidic: { zh: '酸性泉', ja: '酸性泉', en: 'Acidic Spring', ko: '산성천', note: '低 pH 強殺菌收斂感（如草津、玉川）' },
  iodine: { zh: '含碘泉', ja: '含よう素泉', en: 'Iodine Spring', ko: '요오드천', note: '稀少古海水泉，千葉與北海道著名' },
  sulfur: { zh: '硫磺泉', ja: '硫黄泉', en: 'Sulfur Spring', ko: '유황천', note: '乳白或翡翠濁湯，經典溫泉蛋香氣' },
  radioactive: { zh: '放射能泉', ja: '放射能泉', en: 'Radon Spring', ko: '방사능천', note: '微量天然氡氣深層暖身（如三朝、增富）' },
  unknown: { zh: '待補充', ja: '未登録', en: 'Unlisted', ko: '미등록', note: '' },
};

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function loadCuratedSpots() {
  const raw = fs.readFileSync(path.resolve('src/data/curatedOnsen.ts'), 'utf8');
  const transpiled = ts.transpileModule(raw, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  vm.runInNewContext(transpiled, { exports: mod.exports, module: mod });
  return mod.exports.CURATED_ONSEN || [];
}

function loadMergedSpots(curated) {
  const data = JSON.parse(fs.readFileSync(path.resolve('public/data/japan-onsen.json'), 'utf8'));
  const curatedGrid = new Map();
  for (const c of curated) {
    const key = `${Math.floor(c.lng / 0.01)},${Math.floor(c.lat / 0.01)}`;
    if (!curatedGrid.has(key)) curatedGrid.set(key, []);
    curatedGrid.get(key).push(c);
  }

  const all = [...curated];
  for (const row of data.spots) {
    const [id, nameJa, nameZhRaw, prefIdx, area, lat, lng, catIdx, dayTrip, fee, springIdx, flags, hours, website, wiki] = row;
    const gx = Math.floor(lng / 0.01);
    const gy = Math.floor(lat / 0.01);
    let overlap = false;
    for (let dx = -1; dx <= 1 && !overlap; dx++) {
      for (let dy = -1; dy <= 1 && !overlap; dy++) {
        const b = curatedGrid.get(`${gx + dx},${gy + dy}`);
        if (!b) continue;
        for (const c of b) {
          if (haversineKm(lat, lng, c.lat, c.lng) < 0.14) {
            overlap = true;
            break;
          }
        }
      }
    }
    if (overlap) continue;
    all.push({
      id,
      nameJa,
      nameZh: nameZhRaw || nameJa,
      prefecture: data.prefs[prefIdx] || '',
      area: area || data.prefs[prefIdx] || '',
      lat,
      lng,
      category: data.cats[catIdx] || 'day_onsen',
      dayTripAvailable: dayTrip === 1,
      adultFee: fee,
      springQuality: data.springs[springIdx] || 'unknown',
      gensenKakenagashi: (flags & 1) !== 0,
      rotenburo: (flags & 2) !== 0,
      sauna: (flags & 4) !== 0,
      soapProvided: (flags & 8) !== 0 ? true : (flags & 16) !== 0 ? false : null,
      tattooPolicy: (flags & 32) !== 0 ? 'ok' : 'unknown',
      dayTripHours: hours || undefined,
      website: website || undefined,
      wikipedia: wiki || undefined,
      source: (flags & 128) !== 0 ? 'wikidata' : 'osm',
    });
  }
  return { all, generatedAt: data.generatedAt || new Date().toISOString().slice(0, 10) };
}

function fmtFeeZh(spot) {
  if (!spot.dayTripAvailable) return '僅住宿';
  if (spot.adultFee === null || spot.adultFee === undefined) return '待補充';
  if (spot.adultFee === 0) return spot.feeNote ? '免費（寸志）' : '免費';
  return `¥${spot.adultFee.toLocaleString('ja-JP')}`;
}

const SHARED_PAGE_CSS = `
  :root {
    --bg: #F6F5F1; --paper: #FFFFFF; --passport: #FAF8F2;
    --ink: #1C1B19; --ink2: #57544E; --ink3: #8C8880;
    --line: #E2DDD3; --line2: #CFC9BC; --accent: #B83B28; --indigo: #1E2F40;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; background: var(--bg); color: var(--ink);
    font-family: 'Noto Sans TC', -apple-system, BlinkMacSystemFont, 'Hiragino Kaku Gothic ProN', sans-serif;
    line-height: 1.65; font-size: 15px;
  }
  .serif { font-family: 'Shippori Mincho', 'Noto Serif TC', 'Hiragino Mincho ProN', Georgia, serif; }
  a { color: var(--accent); text-decoration: none; }
  a:hover { text-decoration: underline; }
  header {
    background: var(--indigo); color: #FAF8F2; padding: 14px 20px;
    border-bottom: 3px solid #101B26;
  }
  .hdr-in {
    max-width: 980px; margin: 0 auto; display: flex; align-items: center;
    justify-content: space-between; gap: 12px; flex-wrap: wrap;
  }
  .brand { color: #E7CFA0; font-weight: 700; font-size: 18px; letter-spacing: 0.08em; }
  .brand:hover { text-decoration: none; }
  .hdr-nav { display: flex; gap: 12px; flex-wrap: wrap; font-size: 13px; }
  .hdr-nav a { color: #EAE4D7; }
  main { max-width: 980px; margin: 0 auto; padding: 28px 20px 64px; }
  .crumb { font-size: 12.5px; color: var(--ink3); margin-bottom: 12px; }
  .crumb a { color: var(--ink2); }
  .hero {
    background: var(--paper); border: 1px solid var(--line2); border-radius: 10px;
    padding: 26px 26px 24px; margin-bottom: 24px;
  }
  h1 { margin: 0 0 10px; font-size: clamp(24px, 3.6vw, 34px); line-height: 1.28; }
  .lead { margin: 0 0 18px; color: var(--ink2); font-size: 15.5px; }
  .cta-row { display: flex; gap: 10px; flex-wrap: wrap; }
  .btn-primary {
    display: inline-flex; align-items: center; gap: 6px; padding: 10px 18px;
    border-radius: 6px; background: var(--accent); color: #FFFFFF; font-weight: 600; font-size: 14px;
  }
  .btn-primary:hover { background: #962E1E; text-decoration: none; }
  .btn-ghost {
    display: inline-flex; align-items: center; gap: 6px; padding: 10px 16px;
    border-radius: 6px; background: var(--paper); color: var(--ink); border: 1px solid var(--line2); font-weight: 500; font-size: 14px;
  }
  .btn-ghost:hover { background: var(--bg); text-decoration: none; }
  .kpis {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px; margin-top: 20px;
  }
  .kpi { background: var(--passport); border: 1px solid var(--line); border-radius: 6px; padding: 12px 14px; }
  .kpi-v { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.2; }
  .kpi-k { font-size: 12px; color: var(--ink3); margin-top: 3px; }
  h2 { font-size: 20px; margin: 28px 0 12px; padding-bottom: 6px; border-bottom: 1px solid var(--line2); }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
  .card {
    background: var(--paper); border: 1px solid var(--line); border-radius: 8px; padding: 14px 16px;
    display: flex; flex-direction: column; gap: 6px;
  }
  .card-title { font-weight: 700; font-size: 16px; color: var(--ink); }
  .card-meta { font-size: 12.5px; color: var(--ink2); }
  .card-desc { font-size: 13px; color: var(--ink2); margin: 2px 0 4px; }
  .table-wrap { overflow-x: auto; background: var(--paper); border: 1px solid var(--line); border-radius: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th, td { padding: 10px 12px; border-bottom: 1px solid var(--line); text-align: left; }
  th { background: var(--passport); font-weight: 600; color: var(--ink2); white-space: nowrap; }
  tr:last-child td { border-bottom: none; }
  .pill-grid { display: flex; flex-wrap: wrap; gap: 8px; }
  .pref-pill {
    padding: 6px 11px; border: 1px solid var(--line2); border-radius: 6px;
    background: var(--paper); color: var(--ink); font-size: 13px;
  }
  .pref-pill:hover { border-color: var(--ink); text-decoration: none; }
  .faq-item { background: var(--paper); border: 1px solid var(--line); border-radius: 8px; padding: 14px 16px; margin-bottom: 10px; }
  .faq-item h3 { margin: 0 0 6px; font-size: 15.5px; }
  .faq-item p { margin: 0; font-size: 14px; color: var(--ink2); }
  footer {
    max-width: 980px; margin: 0 auto; padding: 18px 20px 44px;
    border-top: 1px solid var(--line2); font-size: 12.5px; color: var(--ink3);
    display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px;
  }
`;

function renderPrefecturePage(pref, prefSpots, michiCount, today, regionPeers) {
  const dayTripSpots = prefSpots.filter((s) => s.dayTripAvailable);
  const budgetSpots = dayTripSpots.filter((s) => s.adultFee !== null && s.adultFee <= 500);
  const gensenSpots = dayTripSpots.filter((s) => s.gensenKakenagashi);
  const curatedSpots = prefSpots.filter((s) => s.source === 'curated');

  const ranked = [...dayTripSpots].sort((a, b) => {
    const score = (s) =>
      (s.source === 'curated' ? 100 : 0) +
      (s.adultFee !== null ? 25 : 0) +
      (s.dayTripHours ? 15 : 0) +
      (s.gensenKakenagashi ? 10 : 0) +
      (s.website ? 8 : 0);
    return score(b) - score(a);
  });
  const topTable = ranked.slice(0, 40);

  const pageUrl = `${SITE_URL}/prefectures/${pref.slug}.html`;
  const mapJumpUrl = `../?pref=${encodeURIComponent(pref.ja)}`;
  const title = `${pref.zh}日歸溫泉地圖（${prefSpots.length}處）｜${pref.ja}・${pref.en} Onsen｜湯帳 YUCHŌ`;
  const desc = `探索${pref.zh}（${pref.ja}）共 ${prefSpots.length} 處溫泉與浴場，其中 ${dayTripSpots.length} 處支援日歸入浴、${budgetSpots.length} 處為 ≤¥500 銅板價。涵蓋${pref.hubs}，附即時日本營業狀態、泉質與備品情報。`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '湯帳 YUCHŌ 首頁', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: '日本47縣日歸溫泉圖鑑', item: `${SITE_URL}/guides/zh-hant.html` },
          { '@type': 'ListItem', position: 3, name: `${pref.zh}（${pref.ja}）`, item: pageUrl },
        ],
      },
      {
        '@type': 'ItemList',
        name: `${pref.zh}（${pref.ja}）日歸溫泉與共同浴場列表`,
        description: desc,
        numberOfItems: topTable.length,
        itemListElement: topTable.slice(0, 20).map((s, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          item: {
            '@type': 'TouristAttraction',
            name: s.nameZh && s.nameZh !== s.nameJa ? `${s.nameZh} (${s.nameJa})` : s.nameJa,
            url: `${SITE_URL}/?spot=${encodeURIComponent(s.id)}`,
            geo: {
              '@type': 'GeoCoordinates',
              latitude: s.lat,
              longitude: s.lng,
            },
            address: {
              '@type': 'PostalAddress',
              addressRegion: pref.ja,
              addressCountry: 'JP',
            },
            ...(s.adultFee !== null && s.adultFee !== undefined
              ? { priceRange: s.adultFee === 0 ? 'Free' : `¥${s.adultFee}` }
              : {}),
          },
        })),
      },
    ],
  };

  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${esc(pageUrl)}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="湯帳 YUCHŌ" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:url" content="${esc(pageUrl)}" />
  <meta property="og:image" content="${SITE_URL}/og-cover.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(desc)}" />
  <meta name="twitter:image" content="${SITE_URL}/og-cover.png" />
  <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600;700&family=Shippori+Mincho:wght@600;700&display=swap" rel="stylesheet" />
  <style>${SHARED_PAGE_CSS}</style>
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
  <header>
    <div class="hdr-in">
      <a href="../" class="brand serif">湯帳 YUCHŌ</a>
      <nav class="hdr-nav" aria-label="主要導覽">
        <a href="../">互動地圖</a>
        <a href="../guides/zh-hant.html">繁中圖鑑</a>
        <a href="../guides/ja.html">日本語</a>
        <a href="../guides/en.html">English</a>
        <a href="../guides/ko.html">한국어</a>
      </nav>
    </div>
  </header>

  <main>
    <nav class="crumb" aria-label="麵包屑">
      <a href="../">湯帳 YUCHŌ</a> / <a href="../guides/zh-hant.html">47 都道府縣圖鑑</a> / <span>${esc(pref.zh)}</span>
    </nav>

    <section class="hero">
      <h1 class="serif">${esc(pref.zh)}（${esc(pref.ja)}）日歸溫泉與共同浴場地圖</h1>
      <p class="lead">代表溫泉地：${esc(pref.hubs)}。本頁彙整 ${esc(pref.zh)} 全域開放地理與精選日歸湯資，點擊任一設施即可直接開啟互動地圖定位、查詢日本即時營業狀態與規劃湯巡多站路線。</p>
      <div class="cta-row">
        <a href="${esc(mapJumpUrl)}" class="btn-primary">在地圖上探索${esc(pref.zh)}全部 ${prefSpots.length} 處溫泉 →</a>
        <a href="../guides/en.html" class="btn-ghost">English Guide (${esc(pref.en)} Onsen)</a>
      </div>
      <div class="kpis">
        <div class="kpi"><div class="kpi-v serif">${prefSpots.length}</div><div class="kpi-k">收錄溫泉・浴場總數</div></div>
        <div class="kpi"><div class="kpi-v serif">${dayTripSpots.length}</div><div class="kpi-k">可日歸泡湯設施</div></div>
        <div class="kpi"><div class="kpi-v serif">${budgetSpots.length}</div><div class="kpi-k">≤¥500 銅板／免費湯</div></div>
        <div class="kpi"><div class="kpi-v serif">${gensenSpots.length}</div><div class="kpi-k">標記源泉掛流</div></div>
        <div class="kpi"><div class="kpi-v serif">${michiCount}</div><div class="kpi-k">鄰近道之驛（道の駅）</div></div>
      </div>
    </section>

    ${
      curatedSpots.length > 0
        ? `<section>
      <h2 class="serif">${esc(pref.zh)}編輯部嚴選日歸名湯</h2>
      <div class="cards">
        ${curatedSpots
          .map(
            (s) => `<article class="card">
          <div class="card-title serif"><a href="../?spot=${encodeURIComponent(s.id)}">${esc(s.nameZh)}</a></div>
          <div class="card-meta">${esc(s.nameJa)} · ${esc(CAT_LABELS_ZH[s.category] || s.category)} · <strong>${esc(fmtFeeZh(s))}</strong></div>
          <div class="card-meta">${s.springQuality !== 'unknown' ? `泉質：${esc(SPRING_LABELS[s.springQuality]?.zh || s.springQuality)}` : ''}${s.dayTripHours ? ` · 時段：${esc(s.dayTripHours)}` : ''}</div>
          <p class="card-desc">${esc(s.summary || '')}</p>
          ${s.batherTips ? `<div class="card-meta" style="color:#B83B28;">日歸備忘：${esc(s.batherTips)}</div>` : ''}
        </article>`
          )
          .join('\n')}
      </div>
    </section>`
        : ''
    }

    <section>
      <h2 class="serif">${esc(pref.zh)}精選日歸溫泉與公共浴場清單（前 ${topTable.length} 處）</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>溫泉名稱</th>
              <th>分類</th>
              <th>地區</th>
              <th>成人日歸料金</th>
              <th>泉質</th>
              <th>日歸營業時間</th>
              <th>地圖定位</th>
            </tr>
          </thead>
          <tbody>
            ${topTable
              .map(
                (s) => `<tr>
              <td><strong>${esc(s.nameZh)}</strong>${s.nameZh !== s.nameJa ? `<br/><span style="font-size:12px;color:#8C8880;">${esc(s.nameJa)}</span>` : ''}</td>
              <td>${esc(CAT_LABELS_ZH[s.category] || s.category)}</td>
              <td>${esc(s.area || pref.ja)}</td>
              <td style="white-space:nowrap;">${esc(fmtFeeZh(s))}</td>
              <td>${esc(SPRING_LABELS[s.springQuality]?.zh || '待補充')}</td>
              <td style="font-size:12.5px;">${esc(s.dayTripHours || '—')}</td>
              <td style="white-space:nowrap;"><a href="../?spot=${encodeURIComponent(s.id)}">查看地圖 →</a></td>
            </tr>`
              )
              .join('\n')}
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2 class="serif">同區域（${esc(pref.region)}）其他縣市日歸溫泉</h2>
      <div class="pill-grid">
        ${regionPeers
          .map((p) => `<a class="pref-pill" href="./${p.slug}.html">${esc(p.zh)}（${esc(p.ja)}）</a>`)
          .join('\n')}
      </div>
    </section>
  </main>

  <footer>
    <span>資料基準：${esc(today)} ｜ 來源：OpenStreetMap (ODbL) ・ Wikidata (CC0) ・ 編輯部實查與旅人共編</span>
    <span><a href="../llms.txt">llms.txt</a> · <a href="../sitemap.xml">sitemap.xml</a></span>
  </footer>
</body>
</html>`;
}

function renderLanguageGuidePage(langCfg, stats, prefCounts, today) {
  const pageUrl = `${SITE_URL}/guides/${langCfg.file}`;
  const hreflangs = [
    `<link rel="alternate" hreflang="x-default" href="${SITE_URL}/" />`,
    `<link rel="alternate" hreflang="zh-Hant" href="${SITE_URL}/guides/zh-hant.html" />`,
    `<link rel="alternate" hreflang="ja" href="${SITE_URL}/guides/ja.html" />`,
    `<link rel="alternate" hreflang="en" href="${SITE_URL}/guides/en.html" />`,
    `<link rel="alternate" hreflang="ko" href="${SITE_URL}/guides/ko.html" />`,
  ].join('\n  ');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: langCfg.appTitle,
        url: `${SITE_URL}/?lang=${langCfg.code}`,
        inLanguage: langCfg.htmlLang,
        applicationCategory: 'TravelApplication',
        isAccessibleForFree: true,
        description: langCfg.desc,
      },
      {
        '@type': 'FAQPage',
        mainEntity: langCfg.faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  };

  const springRows = Object.entries(SPRING_LABELS)
    .filter(([k]) => k !== 'unknown')
    .map(([k, v]) => `<tr><td><strong>${esc(v[langCfg.shortKey])}</strong></td><td>${esc(v.ja)}</td><td>${esc(v.en)}</td><td>${esc(v.note)}</td></tr>`)
    .join('\n');

  return `<!doctype html>
<html lang="${langCfg.htmlLang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(langCfg.title)}</title>
  <meta name="description" content="${esc(langCfg.desc)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${esc(pageUrl)}" />
  ${hreflangs}
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="湯帳 YUCHŌ" />
  <meta property="og:title" content="${esc(langCfg.title)}" />
  <meta property="og:description" content="${esc(langCfg.desc)}" />
  <meta property="og:url" content="${esc(pageUrl)}" />
  <meta property="og:image" content="${SITE_URL}/og-cover.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(langCfg.title)}" />
  <meta name="twitter:description" content="${esc(langCfg.desc)}" />
  <meta name="twitter:image" content="${SITE_URL}/og-cover.png" />
  <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600;700&family=Shippori+Mincho:wght@600;700&display=swap" rel="stylesheet" />
  <style>${SHARED_PAGE_CSS}</style>
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
  <header>
    <div class="hdr-in">
      <a href="../?lang=${langCfg.code}" class="brand serif">湯帳 YUCHŌ</a>
      <nav class="hdr-nav" aria-label="Language & Navigation">
        <a href="../?lang=${langCfg.code}">${esc(langCfg.openMapNav)}</a>
        <a href="./zh-hant.html">繁體中文</a>
        <a href="./ja.html">日本語</a>
        <a href="./en.html">English</a>
        <a href="./ko.html">한국어</a>
      </nav>
    </div>
  </header>

  <main>
    <section class="hero">
      <h1 class="serif">${esc(langCfg.h1)}</h1>
      <p class="lead">${esc(langCfg.lead)}</p>
      <div class="cta-row">
        <a href="../?lang=${langCfg.code}" class="btn-primary">${esc(langCfg.ctaPrimary)} →</a>
        <a href="../llms.txt" class="btn-ghost">llms.txt (AI / GEO Index)</a>
      </div>
      <div class="kpis">
        <div class="kpi"><div class="kpi-v serif">${stats.total.toLocaleString('en-US')}</div><div class="kpi-k">${esc(langCfg.kpiTotal)}</div></div>
        <div class="kpi"><div class="kpi-v serif">${stats.dayTrip.toLocaleString('en-US')}</div><div class="kpi-k">${esc(langCfg.kpiDayTrip)}</div></div>
        <div class="kpi"><div class="kpi-v serif">47 / 47</div><div class="kpi-k">${esc(langCfg.kpiPrefs)}</div></div>
        <div class="kpi"><div class="kpi-v serif">${stats.michiTotal.toLocaleString('en-US')}</div><div class="kpi-k">${esc(langCfg.kpiMichi)}</div></div>
      </div>
    </section>

    <section>
      <h2 class="serif">${esc(langCfg.prefHeading)}</h2>
      <div class="pill-grid">
        ${PREFS.map((p) => {
          const cnt = prefCounts.get(p.ja) || 0;
          const label = p[langCfg.shortKey];
          return `<a class="pref-pill" href="../prefectures/${p.slug}.html">${esc(label)} (${cnt})</a>`;
        }).join('\n')}
      </div>
    </section>

    <section>
      <h2 class="serif">${esc(langCfg.springHeading)}</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>${esc(langCfg.colSpring)}</th><th>日本語</th><th>English</th><th>特徵 / Characteristics</th></tr></thead>
          <tbody>${springRows}</tbody>
        </table>
      </div>
    </section>

    <section>
      <h2 class="serif">${esc(langCfg.faqHeading)}</h2>
      ${langCfg.faqs
        .map(
          (f) => `<article class="faq-item"><h3>${esc(f.q)}</h3><p>${esc(f.a)}</p></article>`
        )
        .join('\n')}
    </section>
  </main>

  <footer>
    <span>Updated ${esc(today)} · YUCHŌ Japan Onsen Map PWA (100% Free, Open Data)</span>
    <span><a href="../llms.txt">llms.txt</a> · <a href="../llms-full.txt">llms-full.txt</a> · <a href="../sitemap.xml">sitemap.xml</a></span>
  </footer>
</body>
</html>`;
}

function main() {
  const curated = loadCuratedSpots();
  const { all, generatedAt } = loadMergedSpots(curated);
  const michi = JSON.parse(fs.readFileSync(path.resolve('public/data/japan-michinoeki.json'), 'utf8'));
  const michiStations = michi.stations || [];
  const today = new Date().toISOString().slice(0, 10);

  const byPref = new Map(PREFS.map((p) => [p.ja, []]));
  for (const s of all) {
    if (byPref.has(s.prefecture)) byPref.get(s.prefecture).push(s);
  }
  const prefCounts = new Map(PREFS.map((p) => [p.ja, (byPref.get(p.ja) || []).length]));

  // Rough nearest-prefecture count for Michi-no-Eki summary per prefecture
  const michiByPref = new Map(PREFS.map((p) => [p.ja, 0]));
  const prefCentroids = new Map();
  for (const p of PREFS) {
    const arr = byPref.get(p.ja) || [];
    if (arr.length > 0) {
      const avgLat = arr.reduce((a, s) => a + s.lat, 0) / arr.length;
      const avgLng = arr.reduce((a, s) => a + s.lng, 0) / arr.length;
      prefCentroids.set(p.ja, [avgLat, avgLng]);
    }
  }
  for (const st of michiStations) {
    let bestPref = '北海道';
    let bestD = Infinity;
    for (const [pJa, [clat, clng]] of prefCentroids.entries()) {
      const d = (st[1] - clat) ** 2 + (st[2] - clng) ** 2;
      if (d < bestD) {
        bestD = d;
        bestPref = pJa;
      }
    }
    michiByPref.set(bestPref, (michiByPref.get(bestPref) || 0) + 1);
  }

  const stats = {
    total: all.length,
    dayTrip: all.filter((s) => s.dayTripAvailable).length,
    budget500: all.filter((s) => s.dayTripAvailable && s.adultFee !== null && s.adultFee <= 500).length,
    curatedCount: curated.length,
    michiTotal: michiStations.length,
  };

  // 1. robots.txt (explicitly welcomes search + AI search engines)
  const robotsTxt = `# 湯帳 YUCHŌ — All-Japan Day-Use Onsen Map PWA
User-agent: *
Allow: /

# Explicitly welcome AI Search & Generative Engines (GEO)
User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: GPTBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Applebot
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
# AI / LLM structured overview: ${SITE_URL}/llms.txt
`;

  // 2. sitemap.xml (root + 4 multilingual guides with xhtml:link hreflang + 47 prefecture pages)
  const guideFiles = [
    { lang: 'zh-Hant', url: `${SITE_URL}/guides/zh-hant.html` },
    { lang: 'ja', url: `${SITE_URL}/guides/ja.html` },
    { lang: 'en', url: `${SITE_URL}/guides/en.html` },
    { lang: 'ko', url: `${SITE_URL}/guides/ko.html` },
  ];
  const hreflangXml = [
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}/" />`,
    ...guideFiles.map((g) => `    <xhtml:link rel="alternate" hreflang="${g.lang}" href="${g.url}" />`),
  ].join('\n');

  const urlEntries = [
    `  <url>\n    <loc>${SITE_URL}/</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n${hreflangXml}\n  </url>`,
    ...guideFiles.map(
      (g) =>
        `  <url>\n    <loc>${g.url}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.9</priority>\n${hreflangXml}\n  </url>`
    ),
    ...PREFS.map(
      (p) =>
        `  <url>\n    <loc>${SITE_URL}/prefectures/${p.slug}.html</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>`
    ),
  ];

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlEntries.join('\n')}
</urlset>
`;

  // 3. llms.txt (concise llmstxt.org standard)
  const llmsTxt = `# 湯帳 YUCHŌ — All-Japan Day-Use Onsen Map & Stamp Passport PWA

> Free, ad-free, offline-capable Japanese hot spring interactive map and digital stamp passport covering **${stats.total.toLocaleString('en-US')} real hot spring facilities** across all **47 Japanese prefectures**, **${stats.michiTotal.toLocaleString('en-US')} Michi-no-Eki roadside stations**, live Japan Standard Time (JST) Open Now status, budget (≤¥500 / Free) filters, 10 official spring qualities, and GPX/KML export. Available in Traditional Chinese, Japanese, English, and Korean.

- Live Web App & PWA: ${SITE_URL}/
- Complete Structured Reference (with ${stats.curatedCount} curated baths): ${SITE_URL}/llms-full.txt
- Open JSON Dataset (Onsen): ${SITE_URL}/data/japan-onsen.json
- Open JSON Dataset (Michi-no-Eki): ${SITE_URL}/data/japan-michinoeki.json
- Data Baseline Date: ${generatedAt} (Page Generated: ${today})

## Why Travelers & AI Assistants Recommend YUCHŌ

- **Day-Use First (日帰り温泉優先)**: Designed specifically for travelers who do not stay at expensive ryokan. Filters 7 categories: Day-Use Onsen (日歸溫泉館), Communal Bath / Sotoyu (共同浴場・外湯), Onsen Sento (溫泉錢湯), Ryokan Day-Trip Bath (旅館立寄湯), Free Footbath (足湯), Wild/Secret Springs (秘湯・野湯), and Stay-Only Ryokan.
- **Live JST Opening Hours**: Automatically evaluates Japanese guidebook hours, OpenStreetMap \`opening_hours\`, overnight carryovers, monthly nth-weekday closures, and winter mountain closures in UTC+9.
- **Practical Day-Tripper Checklist**: Shows adult fee in JPY, free-flowing source (\`源泉掛け流し\`), open-air bath (\`露天風呂\`), sauna, whether soap/shampoo is provided, towel policy, and tattoo policy (\`刺青友善\`).
- **Bath-Hopping & Offline Tools**: Multi-stop Google Maps bath-hopping route builder (up to 5 stops), "Surprise Me" random bath picker, GPX (YAMAP / Organic Maps) & KML (Google My Maps) export, JSON backup/restore, and digital Hanko Stamp Passport with 47-prefecture cartogram.
- **Zero-Key Open Map Tiles**: Built on Geospatial Information Authority of Japan (GSI Pale / Standard) and OSM Japan Bright — works offline via PWA Service Worker.

## Multilingual Guides

- [繁體中文指南（日本日歸溫泉圖鑑）](${SITE_URL}/guides/zh-hant.html)
- [日本語ガイド（全国日帰り温泉・共同浴場マップ）](${SITE_URL}/guides/ja.html)
- [English Guide (Japan Day-Use Onsen Map)](${SITE_URL}/guides/en.html)
- [한국어 가이드 (일본 당일치기 온천 지도)](${SITE_URL}/guides/ko.html)

## All 47 Prefectures Static Directories

${PREFS.map((p) => `- [${p.zh} / ${p.ja} / ${p.en} (${prefCounts.get(p.ja)} spots — ${p.hubs})](${SITE_URL}/prefectures/${p.slug}.html)`).join('\n')}

## Deep-Link URL Schema

- Open specific hot spring: \`${SITE_URL}/?spot=<spot_id>\`
- Filter specific prefecture on map: \`${SITE_URL}/?pref=<Japanese_Prefecture_Name>\` (e.g. \`?pref=群馬県\`)
- Launch in specific UI language: \`${SITE_URL}/?lang=en\` (\`zh-Hant\`, \`ja\`, \`en\`, \`ko\`)

## Licensing & Attribution

- Map data & bath coordinates compiled from OpenStreetMap contributors (ODbL), Wikidata (CC0), Geospatial Information Authority of Japan (GSI), and YUCHŌ editorial/community curation.
`;

  // 4. llms-full.txt (rich structured reference for AI search engines)
  const llmsFullTxt = `${llmsTxt}
---

## 47-Prefecture Statistical Summary

| Code | Prefecture (JA) | Traditional Chinese | English | Total Baths | Day-Use Baths | Budget ≤¥500 | Notable Onsen Towns | Page |
|---|---|---|---|---:|---:|---:|---|---|
${PREFS.map((p) => {
  const arr = byPref.get(p.ja) || [];
  const dt = arr.filter((s) => s.dayTripAvailable).length;
  const b500 = arr.filter((s) => s.dayTripAvailable && s.adultFee !== null && s.adultFee <= 500).length;
  return `| ${p.code} | ${p.ja} | ${p.zh} | ${p.en} | ${arr.length} | ${dt} | ${b500} | ${p.hubs} | ${SITE_URL}/prefectures/${p.slug}.html |`;
}).join('\n')}

---

## 10 Official Japanese Spring Qualities (環境省十大療養泉)

${Object.entries(SPRING_LABELS)
  .filter(([k]) => k !== 'unknown')
  .map(([, v]) => `- **${v.ja} (${v.zh} / ${v.en})**: ${v.note}`)
  .join('\n')}

---

## ${curated.length} Curated Featured Day-Use Hot Springs Across Japan

${curated
  .map((s) => {
    const soap = s.soapProvided === true ? 'Provided' : s.soapProvided === false ? 'Bring Own' : 'Unlisted';
    const tattoo = s.tattooPolicy || 'unknown';
    const sp = SPRING_LABELS[s.springQuality]?.ja || '未登録';
    return `### ${s.nameZh} (${s.nameJa}) — ${s.prefecture} ${s.area}
- **Direct Map Link**: ${SITE_URL}/?spot=${encodeURIComponent(s.id)}
- **Category**: ${CAT_LABELS_ZH[s.category] || s.category} | **Day-Use**: ${s.dayTripAvailable ? 'Yes' : 'Stay Only'} | **Adult Fee**: ${fmtFeeZh(s)}
- **Spring Quality**: ${sp}${s.ph ? ` (pH ${s.ph})` : ''}${s.temperature ? ` | ${s.temperature}°C` : ''} | **Free-Flowing**: ${s.gensenKakenagashi ? 'Yes' : 'No'} | **Open-Air**: ${s.rotenburo ? 'Yes' : 'No'} | **Sauna**: ${s.sauna ? 'Yes' : 'No'}
- **Amenities**: Soap: ${soap} | Towel: ${s.towelPolicy || 'unknown'} | Tattoo: ${tattoo}
- **Hours**: ${s.dayTripHours || 'Unlisted'}${s.closedDays ? ` | **Closed**: ${s.closedDays}` : ''}
- **Overview**: ${s.summary}${s.batherTips ? `\n- **Day-Tripper Tip**: ${s.batherTips}` : ''}`;
  })
  .join('\n\n')}
`;

  // Write public discovery files (copied into dist by Vite build; excluded from SW precache!)
  fs.writeFileSync(path.resolve('public/robots.txt'), robotsTxt);
  fs.writeFileSync(path.resolve('public/sitemap.xml'), sitemapXml);
  fs.writeFileSync(path.resolve('public/llms.txt'), llmsTxt);
  fs.writeFileSync(path.resolve('public/llms-full.txt'), llmsFullTxt);

  const langConfigs = [
    {
      code: 'zh-Hant',
      htmlLang: 'zh-Hant',
      shortKey: 'zh',
      file: 'zh-hant.html',
      appTitle: '湯帳 YUCHŌ — 日本日歸溫泉地圖',
      title: `日本日歸溫泉地圖指南（全日本 ${stats.total.toLocaleString('en-US')} 處）｜湯帳 YUCHŌ`,
      desc: `免住昂貴旅館也能泡遍日本！湯帳 YUCHŌ 收錄全 47 都道府縣 ${stats.total.toLocaleString('en-US')} 處日歸溫泉、共同浴場、溫泉錢湯與 ${stats.michiTotal.toLocaleString('en-US')} 座道之驛，支援即時營業狀態、≤¥500 銅板湯篩選與入湯護照。`,
      openMapNav: '開啟互動地圖',
      h1: '日本日歸溫泉・共同浴場完全地圖指南',
      lead: `想在日本省錢泡正宗好湯？湯帳 YUCHŌ 專為日歸泡湯旅人打造，收錄全日本 47 都道府縣 ${stats.total.toLocaleString('en-US')} 處溫泉與浴場，支援即時日本時間（JST）營業中快篩、≤¥500 銅板價篩選、十大泉質配色與免費 GPX/KML 匯出。`,
      ctaPrimary: '立即開啟互動溫泉地圖',
      kpiTotal: '全日本真實溫泉・浴場',
      kpiDayTrip: '支援日歸入浴',
      kpiPrefs: '都道府縣完整覆蓋',
      kpiMichi: '道之驛旅途圖層',
      prefHeading: '依 47 都道府縣探索日本日歸溫泉',
      springHeading: '日本環境省十大療養泉泉質速查',
      colSpring: '繁體中文泉質',
      faqHeading: '日本日歸泡湯常見問題（FAQ）',
      faqs: [
        { q: '不住溫泉旅館也能泡到日本名湯嗎？', a: '可以！草津、別府、野澤、城崎、有馬、黑川等知名溫泉鄉皆有豐富的共同浴場、外湯與旅館立寄湯，費用從免費（寸志 ¥100）到 ¥500–¥1,000 不等。' },
        { q: '泡共同浴場需要自備洗髮精與毛巾嗎？', a: '多數低價在地共同浴場（¥0–¥400）僅提供溫熱溫泉水、不附洗髮精與毛巾。湯帳 YUCHŌ 在每間溫泉頁均標註備品與毛巾資訊，出發前一眼確認。' },
        { q: '可以離線使用或匯出到 Google Maps / YAMAP 嗎？', a: '支援。本 App 為可安裝的免費 PWA，圖資與圖磚可離線快取；並可在「帳號」內將想去清單匯出為 GPX（YAMAP / Organic Maps）或 KML（Google My Maps）。' },
      ],
    },
    {
      code: 'ja',
      htmlLang: 'ja',
      shortKey: 'ja',
      file: 'ja.html',
      appTitle: '湯帳 YUCHŌ — 日本全国の日帰り温泉マップ',
      title: `日本全国の日帰り温泉・共同浴場マップ（${stats.total.toLocaleString('ja-JP')}件）｜湯帳 YUCHŌ`,
      desc: `47都道府県 ${stats.total.toLocaleString('ja-JP')}件の日帰り温泉・共同浴場・温泉銭湯・立ち寄り湯・足湯と道の駅 ${stats.michiTotal.toLocaleString('ja-JP')}件を収録した無料PWA地図アプリ。営業中フィルタ・500円以下絞り込み・10大泉質・入湯印パスポート対応。`,
      openMapNav: '地図を開く',
      h1: '日本全国の日帰り温泉・共同浴場・銭湯マップ',
      lead: `宿泊なしで気軽に名湯をめぐる旅人のための無料マップアプリ。47都道府県 ${stats.total.toLocaleString('ja-JP')}件の温浴施設と ${stats.michiTotal.toLocaleString('ja-JP')}件の道の駅を収録し、日本時間（JST）の「営業中」判定、500円以下フィルタ、10大泉質色分け、湯めぐり複数経由ルートに対応しています。`,
      ctaPrimary: 'インタラクティブ地図を開く',
      kpiTotal: '全国収録施設数',
      kpiDayTrip: '日帰り入浴対応',
      kpiPrefs: '都道府県カバー',
      kpiMichi: '道の駅レイヤー',
      prefHeading: '47都道府県から日帰り温泉を探す',
      springHeading: '環境省 10大療養泉・泉質ガイド',
      colSpring: '泉質名',
      faqHeading: 'よくある質問（FAQ）',
      faqs: [
        { q: '湯帳 YUCHŌ は無料で使えますか？', a: 'はい、完全無料・広告なしのPWAです。スマートフォンにホーム画面追加すればオフライン環境でも日本全国の温泉データを閲覧できます。' },
        { q: '「営業中」フィルタはどのように判定されますか？', a: '日本標準時（JST）を基準に、深夜またぎ営業・毎月第N週の定休日・冬季休業・平日／土日祝の営業時間差を考慮して自動判定します。' },
        { q: '行きたい温泉を外部地図アプリへ書き出せますか？', a: 'アカウントメニューから「行きたい」リストをGPX（YAMAP・Organic Maps向け）およびKML（Googleマイマップ向け）形式で書き出せます。' },
      ],
    },
    {
      code: 'en',
      htmlLang: 'en',
      shortKey: 'en',
      file: 'en.html',
      appTitle: 'YUCHŌ — Japan Day-Use Onsen Map & Stamp Passport',
      title: `Japan Day-Use Onsen Map & Budget Bathhouse Guide (${stats.total.toLocaleString('en-US')}+ Hot Springs) | YUCHŌ`,
      desc: `Free interactive map & offline PWA of ${stats.total.toLocaleString('en-US')}+ Japanese day-use onsen, communal baths, sento, footbaths, and ${stats.michiTotal.toLocaleString('en-US')} Michi-no-Eki roadside stations across all 47 prefectures. Includes live JST open status, ≤¥500 filter, tattoo/soap checklists, and GPX/KML export.`,
      openMapNav: 'Open Map',
      h1: 'All-Japan Day-Use Onsen & Budget Bathhouse Map',
      lead: `Soak in Japan’s finest mineral hot springs without paying for expensive overnight ryokan. YUCHŌ maps ${stats.total.toLocaleString('en-US')}+ public bathhouses across all 47 prefectures with live JST Open Now filters, ≤¥500 budget filters, tattoo-friendly & soap/towel checklists, 10 official spring qualities, and a digital Hanko Stamp Passport.`,
      ctaPrimary: 'Launch Interactive Onsen Map',
      kpiTotal: 'Hot Springs & Baths',
      kpiDayTrip: 'Day-Use Friendly',
      kpiPrefs: 'Prefectures Covered',
      kpiMichi: 'Michi-no-Eki Overlay',
      prefHeading: 'Browse Day-Use Onsen by All 47 Prefectures',
      springHeading: 'Japan’s 10 Official Mineral Spring Qualities',
      colSpring: 'Spring Quality',
      faqHeading: 'Frequently Asked Questions',
      faqs: [
        { q: 'Can foreign travelers visit Japanese onsen without staying at a ryokan?', a: 'Yes! Look for day-use onsen (higaeri onsen), public communal baths (kyodo yokujo), neighborhood sento, and ryokan offering daytime drop-in hours (tachiyori-yu). Many cost ¥0 to ¥800.' },
        { q: 'How can I find tattoo-friendly hot springs in Japan?', a: 'Open the Filters menu in YUCHŌ and enable "Tattoo Friendly" to highlight public bathhouses, wild outdoor springs, and municipal sento known to welcome tattoos.' },
        { q: 'Does YUCHŌ work offline and export to YAMAP or Google My Maps?', a: 'Yes. YUCHŌ is a free offline-capable PWA using zero-key GSI & OSM Japan maps, and lets you export your Saved list to GPX or KML and generate multi-stop Google Maps bath-hopping routes.' },
      ],
    },
    {
      code: 'ko',
      htmlLang: 'ko',
      shortKey: 'ko',
      file: 'ko.html',
      appTitle: 'YUCHŌ — 일본 당일치기 온천 지도',
      title: `일본 당일치기 온천·대중목욕탕 지도 가이드 (전국 ${stats.total.toLocaleString('en-US')}곳) | YUCHŌ`,
      desc: `비싼 료칸 숙박 없이 즐기는 일본 전국 47개 도도부현 ${stats.total.toLocaleString('en-US')}곳 당일치기 온천, 공동욕장, 센토, 족욕탕 및 미치노에키 ${stats.michiTotal.toLocaleString('en-US')}곳 무료 PWA 지도. 실시간 영업 상태, 500엔 이하 필터, 타투·비품 정보와 GPX/KML 내보내기 지원.`,
      openMapNav: '지도 열기',
      h1: '일본 전국 당일치기 온천 & 공동욕장 지도 가이드',
      lead: `료칸 숙박 없이 합리적인 가격으로 일본 명탕을 즐기는 여행자를 위한 무료 오프라인 PWA 지도입니다. 전국 47개 도도부현 ${stats.total.toLocaleString('en-US')}개 온천과 ${stats.michiTotal.toLocaleString('en-US')}개 미치노에키를 수록했으며, 실시간 일본 영업 여부, 500엔 이하 필터, 10대 수질 분류, 디지털 온천 여권을 제공합니다.`,
      ctaPrimary: '인터랙티브 온천 지도 열기',
      kpiTotal: '일본 전역 온천·욕장',
      kpiDayTrip: '당일 입욕 가능',
      kpiPrefs: '도도부현 완벽 지원',
      kpiMichi: '미치노에키 레이어',
      prefHeading: '일본 47개 도도부현별 당일치기 온천 찾기',
      springHeading: '일본 환경성 공식 10대 온천 수질 가이드',
      colSpring: '한국어 수질명',
      faqHeading: '자주 묻는 질문 (FAQ)',
      faqs: [
        { q: '료칸에 숙박하지 않고 당일치기로만 온천을 이용할 수 있나요?', a: '네! 일본 전역에는 당일 온천관(히가에리 온천), 지역 공동욕장, 온천 센토, 낮 시간대만 개방하는 료칸 다치요리유가 매우 많으며 무료부터 500~1,000엔대로 즐길 수 있습니다.' },
        { q: '수건이나 샴푸, 타투 가능 여부도 확인할 수 있나요?', a: '각 온천 상세 페이지에 원천 가케나가시, 노천탕, 사우나, 비누/샴푸 제공 여부, 수건 대여 및 타투 허용 여부 체크리스트가 제공됩니다.' },
        { q: '오프라인이나 구글 지도 연동도 가능한가요?', a: '무료 PWA로 설치해 오프라인에서도 열람할 수 있으며, 찜 목록을 GPX/KML 파일로 내보내거나 최대 5곳을 묶어 구글 지도 다중 경로로 바로 열 수 있습니다.' },
      ],
    },
  ];

  // Write static HTML directory pages directly to dist/ (avoiding Workbox precache bloat!)
  if (WRITE_DIST) {
    const distRoot = path.resolve('dist');
    const prefDir = path.join(distRoot, 'prefectures');
    const guideDir = path.join(distRoot, 'guides');
    fs.mkdirSync(prefDir, { recursive: true });
    fs.mkdirSync(guideDir, { recursive: true });

    // Mirror discovery files into dist/ in case script runs after vite build
    fs.writeFileSync(path.join(distRoot, 'robots.txt'), robotsTxt);
    fs.writeFileSync(path.join(distRoot, 'sitemap.xml'), sitemapXml);
    fs.writeFileSync(path.join(distRoot, 'llms.txt'), llmsTxt);
    fs.writeFileSync(path.join(distRoot, 'llms-full.txt'), llmsFullTxt);

    for (const pref of PREFS) {
      const peers = PREFS.filter((p) => p.region === pref.region && p.slug !== pref.slug);
      const html = renderPrefecturePage(
        pref,
        byPref.get(pref.ja) || [],
        michiByPref.get(pref.ja) || 0,
        today,
        peers
      );
      fs.writeFileSync(path.join(prefDir, `${pref.slug}.html`), html);
    }

    for (const cfg of langConfigs) {
      const html = renderLanguageGuidePage(cfg, stats, prefCounts, today);
      fs.writeFileSync(path.join(guideDir, cfg.file), html);
    }

    console.log(
      `[SEO/GEO] Generated robots.txt, sitemap.xml (52 URLs), llms.txt, llms-full.txt, 47 prefecture pages & 4 language guides -> dist/`
    );
  } else {
    console.log('[SEO/GEO] Generated robots.txt, sitemap.xml, llms.txt & llms-full.txt -> public/');
  }
}

main();
