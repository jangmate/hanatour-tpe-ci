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

export const TRACKED_MASTER_ALIASES: Readonly<Record<string, string>> = {
  MAT1011: "S",
  MAT1013: "M",
  MAT1012: "CA",
};

export const TRACKED_MASTER_CODES: readonly string[] = [
  "MAT1011",
  "MAT1013",
  "MAT1012",
];
