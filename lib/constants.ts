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

export const TARGET_MONTH_COUNT = 6;

export function buildTargetMonthMeta(
  year: number,
  month: number,
): TargetMonthMeta {
  const mm = String(month).padStart(2, "0");
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dd = String(lastDay).padStart(2, "0");
  return {
    code: `${year}${mm}`,
    label: `${year}년 ${month}월`,
    shortLabel: `${month}월`,
    year,
    month,
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${dd}`,
  };
}

export function parseTargetMonthMeta(code: string): TargetMonthMeta | null {
  const match = /^(\d{4})(0[1-9]|1[0-2])$/.exec(code);
  if (!match) {
    return null;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (year < 2024 || year > 2035) {
    return null;
  }
  return buildTargetMonthMeta(year, month);
}

export function getTargetMonths(
  now: Date = new Date(),
  count: number = TARGET_MONTH_COUNT,
): TargetMonthMeta[] {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);

  const baseYear = Number.parseInt(
    parts.find((p) => p.type === "year")?.value ?? String(now.getUTCFullYear()),
    10,
  );
  const baseMonth = Number.parseInt(
    parts.find((p) => p.type === "month")?.value ??
      String(now.getUTCMonth() + 1),
    10,
  );

  return Array.from({ length: count }, (_, offset) => {
    const totalMonthIndex = baseYear * 12 + (baseMonth - 1) + offset;
    const year = Math.floor(totalMonthIndex / 12);
    const month = (totalMonthIndex % 12) + 1;
    return buildTargetMonthMeta(year, month);
  });
}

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
export type CompetitorCode = "hanatour" | "ybtour";
export type ProviderCode = "modetour" | CompetitorCode;

export const COMPETITOR_ORDER: readonly CompetitorCode[] = [
  "hanatour",
  "ybtour",
] as const;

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
  ybtourMasterCode: string;
  ybtourGoodsCd: string;
  ybtourDspSid: string;
  ybtourDefaultTitle: string;
  ybtourDuration: string;
  ybtourRating: number;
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
    ybtourMasterCode: "YB-CIP1107",
    ybtourGoodsCd: "CIP1107",
    ybtourDspSid: "AADC003",
    ybtourDefaultTitle: "대만 3/4/5일 #핵심관광 #베스트셀러",
    ybtourDuration: "3박4일",
    ybtourRating: 4.0,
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
    ybtourMasterCode: "YB-CIP1287",
    ybtourGoodsCd: "CIP1287",
    ybtourDspSid: "AADC003",
    ybtourDefaultTitle: "[옐로팡딜/노쇼핑] 대만/단수이 3/4/5일 #핵심관광",
    ybtourDuration: "3박4일",
    ybtourRating: 5.0,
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
    ybtourMasterCode: "YB-CIP1143",
    ybtourGoodsCd: "CIP1143",
    ybtourDspSid: "AADC003",
    ybtourDefaultTitle:
      "대만/단수이 4/5일 #TOP PICK #미슐랭 #지우펀야경 #노팁노옵션노쇼핑",
    ybtourDuration: "3박4일",
    ybtourRating: 4.4,
  },
] as const;

export const HANATOUR_MASTER_CODES: readonly string[] = PRODUCT_PAIRS.map(
  (p) => p.hanatourMasterCode,
);

export const MODETOUR_MASTER_CODES: readonly string[] = PRODUCT_PAIRS.map(
  (p) => p.modetourMasterCode,
);

export const YBTOUR_MASTER_CODES: readonly string[] = PRODUCT_PAIRS.map(
  (p) => p.ybtourMasterCode,
);

export const TRACKED_MASTER_CODES: readonly string[] = [
  ...HANATOUR_MASTER_CODES,
  ...MODETOUR_MASTER_CODES,
  ...YBTOUR_MASTER_CODES,
];

export const TRACKED_MASTER_ALIASES: Readonly<Record<string, TierCode>> =
  PRODUCT_PAIRS.reduce<Record<string, TierCode>>((acc, pair) => {
    acc[pair.hanatourMasterCode] = pair.tier;
    acc[pair.modetourMasterCode] = pair.tier;
    acc[pair.ybtourMasterCode] = pair.tier;
    return acc;
  }, {});
