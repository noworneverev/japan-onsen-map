import type { OnsenCategory, SpringQuality } from '../types/onsen';

export interface CategoryMeta {
  id: OnsenCategory;
  label: string;
  shortLabel: string;
  kanji: string;
  color: string;
  bgTint: string;
  description: string;
  defaultDayTrip: boolean;
}

export const CATEGORY_LIST: CategoryMeta[] = [
  {
    id: 'day_onsen',
    label: '日歸溫泉館',
    shortLabel: '日歸溫泉',
    kanji: '湯',
    color: '#B83B28',
    bgTint: '#F9EFED',
    description: '日歸專門設施、町營溫泉、道之驛溫泉與天然溫泉超級錢湯',
    defaultDayTrip: true,
  },
  {
    id: 'public_bath',
    label: '共同浴場・外湯',
    shortLabel: '共同浴場',
    kanji: '共',
    color: '#2E4E6E',
    bgTint: '#EEF2F6',
    description: '溫泉街歷史外湯與在地居民共同浴場（多為銅板價 ¥0〜¥500）',
    defaultDayTrip: true,
  },
  {
    id: 'sento',
    label: '溫泉錢湯',
    shortLabel: '錢湯',
    kanji: '銭',
    color: '#3D6850',
    bgTint: '#EEF4F0',
    description: '市區公定票價的天然溫泉與傳統錢湯',
    defaultDayTrip: true,
  },
  {
    id: 'ryokan_day',
    label: '旅館立寄湯',
    shortLabel: '立寄湯',
    kanji: '寄',
    color: '#8C6434',
    bgTint: '#F6F1EA',
    description: '開放非住客於日間時段泡湯的溫泉旅館（留意日歸接待時段）',
    defaultDayTrip: true,
  },
  {
    id: 'ashiyu',
    label: '免費足湯',
    shortLabel: '足湯',
    kanji: '足',
    color: '#4B7380',
    bgTint: '#EEF3F5',
    description: '車站、溫泉街或公園旁可隨走隨泡的免費足湯與手湯',
    defaultDayTrip: true,
  },
  {
    id: 'noten',
    label: '秘湯・野湯',
    shortLabel: '秘湯野湯',
    kanji: '秘',
    color: '#6D4E3B',
    bgTint: '#F4F0EC',
    description: '山林溪谷自然湧出或隱世山中秘湯',
    defaultDayTrip: true,
  },
  {
    id: 'ryokan_stay',
    label: '住宿限定旅館',
    shortLabel: '僅住宿',
    kanji: '宿',
    color: '#8A8580',
    bgTint: '#F3F2F0',
    description: '僅供房客使用、不開放單純日歸入浴的溫泉旅館',
    defaultDayTrip: false,
  },
];

export const CATEGORY_MAP: Record<OnsenCategory, CategoryMeta> = CATEGORY_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<OnsenCategory, CategoryMeta>
);

export interface SpringQualityMeta {
  id: SpringQuality;
  nameJa: string;
  nameZh: string;
  nickname: string;
  color: string;
  waterLook: string;
  feeling: string;
}

export const SPRING_QUALITIES: SpringQualityMeta[] = [
  {
    id: 'simple',
    nameJa: '単純温泉',
    nameZh: '單純溫泉',
    nickname: '溫潤之湯',
    color: '#5D8AA8',
    waterLook: '無色透明、澄澈柔和',
    feeling: '刺激性低、鹼性單純泉具柔滑肌感，適合長泡與初次泡湯。',
  },
  {
    id: 'chloride',
    nameJa: '塩化物泉',
    nameZh: '氯化物泉',
    nickname: '溫熱之湯',
    color: '#3B6E8C',
    waterLook: '透明至淡黃微鹹',
    feeling: '鹽分在肌膚形成保溫膜，泡後全身暖呼呼不易散熱。',
  },
  {
    id: 'bicarbonate',
    nameJa: '炭酸水素塩泉',
    nameZh: '碳酸氫鹽泉',
    nickname: '美肌之湯',
    color: '#468966',
    waterLook: '清透或琥珀黑湯',
    feeling: '軟化老廢角質，觸感滑溜如化妝水，泡完清爽透亮。',
  },
  {
    id: 'sulfate',
    nameJa: '硫酸塩泉',
    nameZh: '硫酸鹽泉',
    nickname: '癒傷之湯',
    color: '#6E7F5E',
    waterLook: '清澈或帶微白礦物結晶',
    feeling: '富含鈣鎂鈉離子，滋潤乾燥肌膚並舒緩旅途疲勞。',
  },
  {
    id: 'carbon_dioxide',
    nameJa: '二酸化炭素泉',
    nameZh: '二氧化碳泉',
    nickname: '氣泡之湯',
    color: '#2F8F9D',
    waterLook: '細密天然碳酸氣泡',
    feeling: '泉溫多偏微溫，入池即被無數銀色氣泡包覆，促進循環。',
  },
  {
    id: 'iron',
    nameJa: '含鉄泉',
    nameZh: '含鐵泉',
    nickname: '金泉・赤湯',
    color: '#A84A28',
    waterLook: '湧出透明、氧化呈赤茶色',
    feeling: '濃郁鐵質光澤與礦物氣息，如著名的有馬金泉，暖身力極佳。',
  },
  {
    id: 'acidic',
    nameJa: '酸性泉',
    nameZh: '酸性泉',
    nickname: '強酸名湯',
    color: '#B57B24',
    waterLook: '清透微藍白，帶酸澀感',
    feeling: '低 pH 值具強殺菌收斂感，如草津、玉川；泡後建議清水沖身。',
  },
  {
    id: 'iodine',
    nameJa: '含よう素泉',
    nameZh: '含碘泉',
    nickname: '古海水湯',
    color: '#8D6E48',
    waterLook: '淡黃褐色、帶海藻微香',
    feeling: '罕見的地下化石海水泉質，溫潤厚實，以千葉與北海道聞名。',
  },
  {
    id: 'sulfur',
    nameJa: '硫黄泉',
    nameZh: '硫磺泉',
    nickname: '白濁名湯',
    color: '#9C8A3E',
    waterLook: '乳白或淡翡翠青白濁湯',
    feeling: '經典溫泉蛋香氣，極具日本溫泉儀式感，留意取下銀飾。',
  },
  {
    id: 'radioactive',
    nameJa: '放射能泉',
    nameZh: '放射能泉',
    nickname: '氡氣古湯',
    color: '#6D6875',
    waterLook: '無色透明、水質輕盈',
    feeling: '含天然微量氡氣，溫熱效果深層持久，三朝與増富為代表。',
  },
  {
    id: 'unknown',
    nameJa: '泉質待補充',
    nameZh: '待旅人補充',
    nickname: '探索中',
    color: '#8E8578',
    waterLook: '尚未登錄泉質資訊',
    feeling: '歡迎造訪後點擊「補充資料」填入現場泉質分析表！',
  },
];

export const SPRING_MAP: Record<SpringQuality, SpringQualityMeta> = SPRING_QUALITIES.reduce(
  (acc, q) => {
    acc[q.id] = q;
    return acc;
  },
  {} as Record<SpringQuality, SpringQualityMeta>
);

export interface PrefectureMeta {
  code: string;
  nameJa: string;
  shortName: string;
  region: string;
  lat: number;
  lng: number;
  // Tile-map cartogram coordinates (14 cols x 12 rows classic Japanese tile map)
  row: number;
  col: number;
}

export const PREFECTURES: PrefectureMeta[] = [
  { code: '01', nameJa: '北海道', shortName: '北海道', region: '北海道', lat: 43.064, lng: 141.347, row: 0, col: 12 },

  { code: '02', nameJa: '青森県', shortName: '青森', region: '東北', lat: 40.824, lng: 140.74, row: 2, col: 11 },
  { code: '03', nameJa: '岩手県', shortName: '岩手', region: '東北', lat: 39.704, lng: 141.153, row: 3, col: 12 },
  { code: '05', nameJa: '秋田県', shortName: '秋田', region: '東北', lat: 39.719, lng: 140.103, row: 3, col: 11 },
  { code: '04', nameJa: '宮城県', shortName: '宮城', region: '東北', lat: 38.269, lng: 140.872, row: 4, col: 12 },
  { code: '06', nameJa: '山形県', shortName: '山形', region: '東北', lat: 38.24, lng: 140.363, row: 4, col: 11 },
  { code: '07', nameJa: '福島県', shortName: '福島', region: '東北', lat: 37.75, lng: 140.468, row: 5, col: 11 },

  { code: '08', nameJa: '茨城県', shortName: '茨城', region: '關東', lat: 36.342, lng: 140.447, row: 6, col: 12 },
  { code: '09', nameJa: '栃木県', shortName: '栃木', region: '關東', lat: 36.566, lng: 139.884, row: 6, col: 11 },
  { code: '10', nameJa: '群馬県', shortName: '群馬', region: '關東', lat: 36.391, lng: 139.061, row: 6, col: 10 },
  { code: '11', nameJa: '埼玉県', shortName: '埼玉', region: '關東', lat: 35.857, lng: 139.649, row: 7, col: 11 },
  { code: '12', nameJa: '千葉県', shortName: '千葉', region: '關東', lat: 35.605, lng: 140.123, row: 7, col: 12 },
  { code: '13', nameJa: '東京都', shortName: '東京', region: '關東', lat: 35.689, lng: 139.692, row: 8, col: 11 },
  { code: '14', nameJa: '神奈川県', shortName: '神奈', region: '關東', lat: 35.448, lng: 139.642, row: 9, col: 11 },

  { code: '15', nameJa: '新潟県', shortName: '新潟', region: '甲信越・北陸', lat: 37.902, lng: 139.023, row: 5, col: 10 },
  { code: '16', nameJa: '富山県', shortName: '富山', region: '甲信越・北陸', lat: 36.695, lng: 137.211, row: 5, col: 9 },
  { code: '17', nameJa: '石川県', shortName: '石川', region: '甲信越・北陸', lat: 36.594, lng: 136.626, row: 5, col: 8 },
  { code: '18', nameJa: '福井県', shortName: '福井', region: '甲信越・北陸', lat: 36.065, lng: 136.222, row: 6, col: 8 },
  { code: '19', nameJa: '山梨県', shortName: '山梨', region: '甲信越・北陸', lat: 35.664, lng: 138.568, row: 8, col: 10 },
  { code: '20', nameJa: '長野県', shortName: '長野', region: '甲信越・北陸', lat: 36.651, lng: 138.181, row: 7, col: 10 },

  { code: '21', nameJa: '岐阜県', shortName: '岐阜', region: '東海', lat: 35.391, lng: 136.722, row: 7, col: 9 },
  { code: '22', nameJa: '静岡県', shortName: '静岡', region: '東海', lat: 34.977, lng: 138.383, row: 9, col: 10 },
  { code: '23', nameJa: '愛知県', shortName: '愛知', region: '東海', lat: 35.18, lng: 136.907, row: 8, col: 9 },
  { code: '24', nameJa: '三重県', shortName: '三重', region: '東海', lat: 34.73, lng: 136.509, row: 9, col: 8 },

  { code: '25', nameJa: '滋賀県', shortName: '滋賀', region: '近畿', lat: 35.004, lng: 135.869, row: 7, col: 8 },
  { code: '26', nameJa: '京都府', shortName: '京都', region: '近畿', lat: 35.021, lng: 135.756, row: 7, col: 7 },
  { code: '27', nameJa: '大阪府', shortName: '大阪', region: '近畿', lat: 34.686, lng: 135.52, row: 8, col: 7 },
  { code: '28', nameJa: '兵庫県', shortName: '兵庫', region: '近畿', lat: 34.691, lng: 135.183, row: 7, col: 6 },
  { code: '29', nameJa: '奈良県', shortName: '奈良', region: '近畿', lat: 34.685, lng: 135.833, row: 8, col: 8 },
  { code: '30', nameJa: '和歌山県', shortName: '和歌', region: '近畿', lat: 34.226, lng: 135.167, row: 9, col: 7 },

  { code: '31', nameJa: '鳥取県', shortName: '鳥取', region: '中國', lat: 35.504, lng: 134.238, row: 6, col: 5 },
  { code: '32', nameJa: '島根県', shortName: '島根', region: '中國', lat: 35.472, lng: 133.05, row: 6, col: 4 },
  { code: '33', nameJa: '岡山県', shortName: '岡山', region: '中國', lat: 34.662, lng: 133.935, row: 7, col: 5 },
  { code: '34', nameJa: '広島県', shortName: '廣島', region: '中國', lat: 34.397, lng: 132.46, row: 7, col: 4 },
  { code: '35', nameJa: '山口県', shortName: '山口', region: '中國', lat: 34.186, lng: 131.471, row: 7, col: 3 },

  { code: '36', nameJa: '徳島県', shortName: '德島', region: '四國', lat: 34.066, lng: 134.559, row: 9, col: 5 },
  { code: '37', nameJa: '香川県', shortName: '香川', region: '四國', lat: 34.34, lng: 134.043, row: 8, col: 5 },
  { code: '38', nameJa: '愛媛県', shortName: '愛媛', region: '四國', lat: 33.842, lng: 132.766, row: 8, col: 4 },
  { code: '39', nameJa: '高知県', shortName: '高知', region: '四國', lat: 33.56, lng: 133.531, row: 9, col: 4 },

  { code: '40', nameJa: '福岡県', shortName: '福岡', region: '九州・沖繩', lat: 33.606, lng: 130.418, row: 7, col: 1 },
  { code: '41', nameJa: '佐賀県', shortName: '佐賀', region: '九州・沖繩', lat: 33.249, lng: 130.299, row: 8, col: 0 },
  { code: '42', nameJa: '長崎県', shortName: '長崎', region: '九州・沖繩', lat: 32.745, lng: 129.874, row: 9, col: 0 },
  { code: '43', nameJa: '熊本県', shortName: '熊本', region: '九州・沖繩', lat: 32.79, lng: 130.742, row: 8, col: 1 },
  { code: '44', nameJa: '大分県', shortName: '大分', region: '九州・沖繩', lat: 33.238, lng: 131.613, row: 7, col: 2 },
  { code: '45', nameJa: '宮崎県', shortName: '宮崎', region: '九州・沖繩', lat: 31.911, lng: 131.424, row: 8, col: 2 },
  { code: '46', nameJa: '鹿児島県', shortName: '鹿兒', region: '九州・沖繩', lat: 31.56, lng: 130.558, row: 9, col: 1 },
  { code: '47', nameJa: '沖縄県', shortName: '沖繩', region: '九州・沖繩', lat: 26.212, lng: 127.681, row: 11, col: 0 },
];

export interface OnsenRank {
  level: number;
  title: string;
  subtitle: string;
  minUniqueSpots: number;
  badgeColor: string;
}

// Inspired by 別府八湯温泉道 (Onsen-do Dan ranking system)
export const ONSEN_RANKS: OnsenRank[] = [
  { level: 0, title: '湯見習', subtitle: '初入湯道', minUniqueSpots: 0, badgeColor: '#7C7468' },
  { level: 1, title: '湯道・初段', subtitle: '一湯入魂', minUniqueSpots: 1, badgeColor: '#3A6B4C' },
  { level: 2, title: '湯道・二段', subtitle: '日歸行者', minUniqueSpots: 4, badgeColor: '#274A68' },
  { level: 3, title: '湯道・三段', subtitle: '外湯通', minUniqueSpots: 8, badgeColor: '#B57828' },
  { level: 4, title: '湯道・四段', subtitle: '泉質鑑賞家', minUniqueSpots: 15, badgeColor: '#A84A28' },
  { level: 5, title: '湯道・五段', subtitle: '秘湯探索者', minUniqueSpots: 25, badgeColor: '#C8432B' },
  { level: 6, title: '湯巡達人', subtitle: '列島湯客', minUniqueSpots: 45, badgeColor: '#8B2635' },
  { level: 7, title: '溫泉道名人', subtitle: '八十八湯制霸', minUniqueSpots: 88, badgeColor: '#B89242' },
];

export function getOnsenRank(uniqueSpotCount: number): { current: OnsenRank; next: OnsenRank | null } {
  let current = ONSEN_RANKS[0];
  let next: OnsenRank | null = ONSEN_RANKS[1];
  for (let i = 0; i < ONSEN_RANKS.length; i++) {
    if (uniqueSpotCount >= ONSEN_RANKS[i].minUniqueSpots) {
      current = ONSEN_RANKS[i];
      next = ONSEN_RANKS[i + 1] ?? null;
    }
  }
  return { current, next };
}

export const CHECKIN_PRESET_TAGS = [
  '源泉掛流很過癮',
  'CP值超高',
  '露天視野絕佳',
  '在地人情味',
  '泉質滑嫩美肌',
  '水溫偏燙注意',
  '備品需自備',
  '車站步行可達',
  '泡完喝冰牛奶',
  '桑拿水風呂優秀',
  '安靜不擁擠',
  '還會再回訪',
];

export const JAPAN_REGIONS_QUICK = [
  { name: '全日本', lat: 36.2, lng: 138.2, zoom: 6 },
  { name: '北海道', lat: 43.1, lng: 142.3, zoom: 7 },
  { name: '東北秘湯', lat: 39.2, lng: 140.6, zoom: 8 },
  { name: '東京・箱根・草津', lat: 35.85, lng: 139.2, zoom: 8 },
  { name: '信州・北陸・飛驒', lat: 36.4, lng: 137.4, zoom: 8 },
  { name: '關西・城崎・有馬', lat: 34.9, lng: 135.4, zoom: 8 },
  { name: '中國・四國', lat: 34.4, lng: 133.4, zoom: 8 },
  { name: '九州・別府・黑川', lat: 33.0, lng: 131.0, zoom: 8 },
];

// Spatial index of Japan's 45+ iconic onsen towns & metro areas so searching "別府", "箱根", "草津", "東京"
// surfaces EVERY local bathhouse within that area even when OSM omits the city tag!
export const FAMOUS_ONSEN_HUBS: { keys: string[]; lat: number; lng: number; radiusKm: number }[] = [
  { keys: ['別府', 'べっぷ', 'beppu'], lat: 33.2846, lng: 131.4912, radiusKm: 10 },
  { keys: ['由布院', '湯布院', 'ゆふいん', 'yufuin'], lat: 33.2655, lng: 131.3607, radiusKm: 8 },
  { keys: ['黒川', '黑川', 'kurokawa'], lat: 33.0772, lng: 131.1411, radiusKm: 8 },
  { keys: ['草津', 'くさつ', 'kusatsu'], lat: 36.6227, lng: 138.5961, radiusKm: 6 },
  { keys: ['伊香保', 'いかほ', 'ikaho'], lat: 36.4985, lng: 138.9178, radiusKm: 6 },
  { keys: ['四万', '四萬', 'shima'], lat: 36.6815, lng: 138.7785, radiusKm: 7 },
  { keys: ['箱根', 'はこね', 'hakone'], lat: 35.2324, lng: 139.0706, radiusKm: 10 },
  { keys: ['熱海', 'あたみ', 'atami'], lat: 35.0962, lng: 139.0717, radiusKm: 8 },
  { keys: ['伊東', 'いとう', 'ito'], lat: 34.9675, lng: 139.0981, radiusKm: 9 },
  { keys: ['伊豆', 'いず', 'izu'], lat: 34.86, lng: 138.95, radiusKm: 28 },
  { keys: ['鬼怒川', 'きぬがわ'], lat: 36.8241, lng: 139.7176, radiusKm: 8 },
  { keys: ['那須', 'なす', 'nasu'], lat: 37.0992, lng: 139.9987, radiusKm: 12 },
  { keys: ['日光', 'にっこう', 'nikko'], lat: 36.758, lng: 139.598, radiusKm: 20 },
  { keys: ['登別', 'のぼりべつ', 'noboribetsu'], lat: 42.4959, lng: 141.1449, radiusKm: 8 },
  { keys: ['定山渓', '定山溪', 'jozankei'], lat: 42.9665, lng: 141.1642, radiusKm: 10 },
  { keys: ['函館', 'はこだて', 'hakodate'], lat: 41.7687, lng: 140.7288, radiusKm: 12 },
  { keys: ['札幌', 'さっぽろ', 'sapporo'], lat: 43.0621, lng: 141.3544, radiusKm: 15 },
  { keys: ['蔵王', '藏王', 'zao'], lat: 38.167, lng: 140.398, radiusKm: 9 },
  { keys: ['銀山', 'ぎんざん', 'ginzan'], lat: 38.5701, lng: 140.5305, radiusKm: 6 },
  { keys: ['鳴子', 'なるこ', 'naruko'], lat: 38.7429, lng: 140.7155, radiusKm: 9 },
  { keys: ['乳頭', 'にゅうとう', 'nyuto'], lat: 39.8045, lng: 140.7935, radiusKm: 8 },
  { keys: ['飯坂', 'いいざか'], lat: 37.8321, lng: 140.4535, radiusKm: 6 },
  { keys: ['野沢', '野澤', 'nozawa'], lat: 36.9226, lng: 138.4423, radiusKm: 6 },
  { keys: ['渋温泉', '澀溫泉', '湯田中'], lat: 36.7332, lng: 138.4265, radiusKm: 6 },
  { keys: ['白馬', 'はくば', 'hakuba'], lat: 36.6982, lng: 137.8619, radiusKm: 12 },
  { keys: ['諏訪', 'すわ', 'suwa'], lat: 36.0467, lng: 138.1116, radiusKm: 10 },
  { keys: ['越後湯沢', '越後湯澤', '湯沢'], lat: 36.9355, lng: 138.8096, radiusKm: 10 },
  { keys: ['下呂', 'げろ', 'gero'], lat: 35.8075, lng: 137.2432, radiusKm: 8 },
  { keys: ['奥飛騨', '奧飛驒', '平湯', '新穂高'], lat: 36.23, lng: 137.56, radiusKm: 14 },
  { keys: ['加賀', '山中温泉', '山代温泉', '片山津'], lat: 36.29, lng: 136.36, radiusKm: 14 },
  { keys: ['有馬', 'ありま', 'arima'], lat: 34.7972, lng: 135.2474, radiusKm: 5 },
  { keys: ['城崎', 'きのさき', 'kinosaki'], lat: 35.6257, lng: 134.8087, radiusKm: 6 },
  { keys: ['白浜', '白濱', 'shirahama'], lat: 33.6798, lng: 135.3359, radiusKm: 8 },
  { keys: ['三朝', 'みささ', 'misasa'], lat: 35.4119, lng: 133.8902, radiusKm: 6 },
  { keys: ['玉造', 'たまつくり'], lat: 35.414, lng: 133.012, radiusKm: 6 },
  { keys: ['道後', 'どうご', 'dogo'], lat: 33.8521, lng: 132.7864, radiusKm: 6 },
  { keys: ['嬉野', 'うれしの', 'ureshino'], lat: 33.0956, lng: 129.9852, radiusKm: 7 },
  { keys: ['武雄', 'たけお', 'takeo'], lat: 33.1965, lng: 130.0155, radiusKm: 7 },
  { keys: ['雲仙', 'うんぜん', 'unzen'], lat: 32.742, lng: 130.262, radiusKm: 8 },
  { keys: ['指宿', 'いぶすき', 'ibusuki'], lat: 31.233, lng: 130.641, radiusKm: 10 },
  { keys: ['霧島', 'きりしま', 'kirishima'], lat: 31.86, lng: 130.86, radiusKm: 14 },
  { keys: ['東京', 'tokyo'], lat: 35.6812, lng: 139.7671, radiusKm: 18 },
  { keys: ['大阪', 'osaka'], lat: 34.6937, lng: 135.5023, radiusKm: 16 },
  { keys: ['京都', 'kyoto'], lat: 35.0116, lng: 135.7681, radiusKm: 15 },
  { keys: ['福岡', '博多', 'fukuoka'], lat: 33.5904, lng: 130.4017, radiusKm: 16 },
];

export function formatFee(fee: number | null, feeNote?: string): string {
  if (fee === null || fee === undefined) return '料金待補充';
  if (fee === 0) return feeNote ? '免費（寸志）' : '免費';
  return `¥${fee.toLocaleString('ja-JP')}`;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
