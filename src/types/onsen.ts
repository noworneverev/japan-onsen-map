export type OnsenCategory =
  | 'day_onsen'     // 日歸溫泉館
  | 'public_bath'   // 共同浴場・外湯
  | 'sento'         // 溫泉錢湯
  | 'ryokan_day'    // 旅館立寄湯（可日歸）
  | 'ashiyu'        // 免費足湯
  | 'noten'         // 秘湯・野湯
  | 'ryokan_stay';  // 住宿限定旅館

export type SpringQuality =
  | 'simple'          // 単純温泉
  | 'chloride'        // 塩化物泉
  | 'bicarbonate'     // 炭酸水素塩泉
  | 'sulfate'         // 硫酸塩泉
  | 'carbon_dioxide'  // 二酸化炭素泉
  | 'iron'            // 含鉄泉
  | 'acidic'          // 酸性泉
  | 'iodine'          // 含よう素泉
  | 'sulfur'          // 硫黄泉
  | 'radioactive'     // 放射能泉
  | 'unknown';        // 待補充

export type TowelPolicy = 'included' | 'rental' | 'bring_own' | 'unknown';
export type TattooPolicy = 'ok' | 'cover_sticker' | 'no' | 'unknown';

export type SpotSource = 'curated' | 'osm' | 'wikidata' | 'community';
export type SpotStatusAlert = 'price_changed' | 'no_day_trip' | 'closed_suspected';

export interface OnsenSpot {
  id: string;
  nameJa: string;
  nameZh: string;
  kana?: string;
  prefecture: string;      // e.g. "群馬県"
  area: string;            // e.g. "草津温泉"
  address?: string;
  lat: number;
  lng: number;
  category: OnsenCategory;
  dayTripAvailable: boolean;
  adultFee: number | null; // JPY; 0 = free, null = unknown
  feeNote?: string;        // e.g. "免費（建議投入¥100維護費）"
  springQuality: SpringQuality;
  springDetail?: string;   // e.g. "酸性・含硫黄－アルミニウム－硫酸塩・塩化物温泉"
  ph?: number;
  temperature?: number;    // source temp °C
  gensenKakenagashi: boolean; // 源泉掛け流し
  rotenburo: boolean;         // 露天風呂
  sauna: boolean;             // 桑拿 / 水風呂
  privateBath?: boolean;      // 貸切風呂
  restArea?: boolean;         // 休憩処
  parkingFree?: boolean;      // 免費停車場
  soapProvided?: boolean | null; // 沐浴乳洗髮精提供
  towelPolicy?: TowelPolicy;
  dryerNote?: string;         // e.g. "免費" or "投幣¥100"
  tattooPolicy?: TattooPolicy;
  dayTripHours?: string;      // e.g. "10:00–21:00（最終受付 20:30）"
  closedDays?: string;        // e.g. "每週三（遇假日順延）"
  nearestStation?: string;    // e.g. "草津溫泉巴士總站步行 3 分"
  website?: string;
  wikipedia?: string;
  summary: string;            // Authentic local bather description
  batherTips?: string;        // Practical tips for budget day-trip bathers
  source: SpotSource;
  osmId?: string;
  updatedAt?: string;
  updatedBy?: string;
  createdByUid?: string;
  supplemented?: boolean;     // True if an OSM or curated spot was enriched by community
  statusAlert?: SpotStatusAlert;
  statusReportedAt?: string;
  statusReportedBy?: string;
}

export type WaterTempFeel = 'lukewarm' | 'just_right' | 'hot' | 'scalding';
export type CrowdLevel = 'empty' | 'moderate' | 'busy';
export type StampShape = 'circle' | 'square' | 'oval' | 'octagon' | 'gourd';

export interface CheckInRecord {
  id: string;
  spotId: string;
  spotNameJa: string;
  spotNameZh: string;
  prefecture: string;
  area: string;
  category: OnsenCategory;
  springQuality: SpringQuality;
  visitedAt: string;          // YYYY-MM-DD
  createdAt: string;          // ISO timestamp
  feePaid?: number | null;
  waterTempFeel: WaterTempFeel;
  crowdLevel: CrowdLevel;
  tags: string[];
  memo: string;
  gpsVerified: boolean;
  stampSeed: number;          // Deterministic visual style for hanko stamp
  stampShape: StampShape;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string | null;
  photoURL: string | null;
  isDemo: boolean;
  passportNumber: string;
  issuedAt: string;
}

export interface MapFilters {
  query: string;
  dayTripOnly: boolean;
  openNowOnly: boolean;
  categories: OnsenCategory[]; // Empty = all
  maxFee: number | null;       // null = unlimited, 0 = free, 500, 1000
  springQuality: SpringQuality | 'all';
  gensenOnly: boolean;
  rotenburoOnly: boolean;
  saunaOnly: boolean;
  tattooOkOnly: boolean;
  onlyBookmarked: boolean;
  onlyVisited: boolean;
  prefecture: string;          // '' = all
}

export interface MichiNoEki {
  name: string;
  lat: number;
  lng: number;
  bathFlag: number; // 0 = none, 1 = footbath, 2 = onsen, 3 = both
  website: string;
}

export type BaseMapStyle = 'gsi_pale' | 'gsi_std' | 'osm_jp';
export type ActiveTab = 'map' | 'passport' | 'saved' | 'add';
export type MarkerColorMode = 'category' | 'spring';
