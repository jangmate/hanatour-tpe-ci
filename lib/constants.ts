import type { TargetMonth } from "./types";

export const DEFAULT_SEARCH_CONDITIONS = {
  pkgServiceCd: "FP",
  cityCd: "TPE",
  cityNm: "타이베이",
  cntryCd: "TW",
  depCityCd: "JCN,AF9",
  depAirCds: "CI",
  pkgRppdDvCds: "01",
  sort: "RPRS_SORT5",
} as const;

export interface TargetMonthMeta {
  code: TargetMonth;
  label: string;
  shortLabel: string;
  year: number;
  month: number;
  startDate: string;
  endDate: string;
}

export const TARGET_MONTHS: readonly TargetMonthMeta[] = [
  {
    code: "202701",
    label: "2027년 1월",
    shortLabel: "1월",
    year: 2027,
    month: 1,
    startDate: "2027-01-01",
    endDate: "2027-01-31",
  },
  {
    code: "202702",
    label: "2027년 2월",
    shortLabel: "2월",
    year: 2027,
    month: 2,
    startDate: "2027-02-01",
    endDate: "2027-02-28",
  },
  {
    code: "202703",
    label: "2027년 3월",
    shortLabel: "3월",
    year: 2027,
    month: 3,
    startDate: "2027-03-01",
    endDate: "2027-03-31",
  },
  {
    code: "202704",
    label: "2027년 4월",
    shortLabel: "4월",
    year: 2027,
    month: 4,
    startDate: "2027-04-01",
    endDate: "2027-04-30",
  },
  {
    code: "202705",
    label: "2027년 5월",
    shortLabel: "5월",
    year: 2027,
    month: 5,
    startDate: "2027-05-01",
    endDate: "2027-05-31",
  },
  {
    code: "202706",
    label: "2027년 6월",
    shortLabel: "6월",
    year: 2027,
    month: 6,
    startDate: "2027-06-01",
    endDate: "2027-06-30",
  },
] as const;

export const BOOKING_STATUS_OPTIONS = [
  "출발확정",
  "예약가능",
  "예약대기",
  "마감",
] as const;

export const COLLECT_SAFETY_CONFIG = {
  CONCURRENCY: 1,
  MIN_DELAY_MS: 1500,
  MAX_DELAY_MS: 3000,
  DEFAULT_TTL_MINUTES: 30,
} as const;

export type TierCode = "S" | "M" | "CA";
export type ProviderCode = "hanatour" | "modetour";

export const TIER_ORDER: readonly TierCode[] = ["S", "M", "CA"] as const;

export interface ProductPairConfig {
  tier: TierCode;
  hanatourMasterCode: string;
  modetourMasterCode: string;
  modetourProductNo: string;
  modetourProductCode2: string;
  modetourDefaultTitle: string;
  modetourDuration: string;
  modetourRating: number;
  modetourSno: string;
  modetourAno: string;
}

export const PRODUCT_PAIRS: readonly ProductPairConfig[] = [
  {
    tier: "S",
    hanatourMasterCode: "MAT1011",
    modetourMasterCode: "MODE-108464577",
    modetourProductNo: "108464577",
    modetourProductCode2: "ADP903CIS4",
    modetourDefaultTitle:
      "대만/단수이/예류/스펀/지우펀 4일 (4성호텔/천등체험/특식3회)",
    modetourDuration: "3박4일",
    modetourRating: 4.7,
    modetourSno: "M7047077",
    modetourAno: "81202",
  },
  {
    tier: "M",
    hanatourMasterCode: "MAT1013",
    modetourMasterCode: "MODE-108464336",
    modetourProductNo: "108464336",
    modetourProductCode2: "ADP903CIM4",
    modetourDefaultTitle:
      "[출발확정][노쇼핑/101전망대] 대만/단수이/예류/스펀/지우펀 4일 (4성호텔/천등체험/특식4회)",
    modetourDuration: "3박4일",
    modetourRating: 4.7,
    modetourSno: "M7047077",
    modetourAno: "81202",
  },
  {
    tier: "CA",
    hanatourMasterCode: "MAT1012",
    modetourMasterCode: "MODE-108464579",
    modetourProductNo: "108464579",
    modetourProductCode2: "ADN903CICA",
    modetourDefaultTitle:
      "[출발확정][노쇼핑/노옵션/노팁/5성호텔] 대만/단수이/예류/스펀/지우펀 4일",
    modetourDuration: "3박4일",
    modetourRating: 4.7,
    modetourSno: "M7047077",
    modetourAno: "81202",
  },
] as const;

export const HANATOUR_MASTER_CODES: readonly string[] = PRODUCT_PAIRS.map(
  (p) => p.hanatourMasterCode,
);

export const MODETOUR_MASTER_CODES: readonly string[] = PRODUCT_PAIRS.map(
  (p) => p.modetourMasterCode,
);

export const TRACKED_MASTER_CODES: readonly string[] = [
  ...HANATOUR_MASTER_CODES,
  ...MODETOUR_MASTER_CODES,
];

export const TRACKED_MASTER_ALIASES: Readonly<Record<string, TierCode>> =
  PRODUCT_PAIRS.reduce<Record<string, TierCode>>((acc, pair) => {
    acc[pair.hanatourMasterCode] = pair.tier;
    acc[pair.modetourMasterCode] = pair.tier;
    return acc;
  }, {});
