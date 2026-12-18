import {
  type ProviderCode,
  type TierCode,
  TRACKED_MASTER_ALIASES,
} from "../constants";

const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export function parseIsoDateParts(
  dateStr: string,
): [year: number, month: number, day: number] {
  const [y, m, d] = dateStr.split("-").map((part) => Number.parseInt(part, 10));
  return [y || 2027, m || 1, d || 1];
}

export function getWeekdayIndex(dateStr: string): number {
  const [y, m, d] = parseIsoDateParts(dateStr);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function getWeekdayLabel(dateStr: string): string {
  return WEEKDAY_LABELS[getWeekdayIndex(dateStr)] ?? "";
}

export function formatKoreanDate(dateStr: string): string {
  const [y, m, d] = parseIsoDateParts(dateStr);
  const mm = String(m).padStart(2, "0");
  const dd = String(d).padStart(2, "0");
  return `${y}.${mm}.${dd} (${getWeekdayLabel(dateStr)})`;
}

export function formatShortMonthDay(dateStr: string): string {
  const [, m, d] = parseIsoDateParts(dateStr);
  return `${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}`;
}

export function formatPrice(price: number | null | undefined): string {
  if (price === null || price === undefined || Number.isNaN(price)) {
    return "-";
  }
  return `${price.toLocaleString("ko-KR")}원`;
}

export function formatCompactPrice(price: number): string {
  const man = price / 10000;
  const formatted = Number.isInteger(man) ? String(man) : man.toFixed(1);
  return `${formatted.replace(/\.0$/, "")}만`;
}

export function formatPriceDiffCompact(absDiff: number): string {
  if (absDiff === 0) {
    return "0";
  }
  const man = absDiff / 10000;
  if (man >= 10) {
    return `${Math.round(man)}만`;
  }
  const formatted = Number.isInteger(man) ? String(man) : man.toFixed(1);
  return `${formatted.replace(/\.0$/, "")}만`;
}

export function formatFlooredDiffWon(absDiff: number): string {
  if (absDiff <= 0) {
    return "0원";
  }
  if (absDiff >= 10000) {
    const floored = Math.floor(absDiff / 10000) * 10000;
    return `${floored.toLocaleString("ko-KR")}원`;
  }
  return `${absDiff.toLocaleString("ko-KR")}원`;
}

export function formatRelativeTime(
  isoString: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!isoString) {
    return "미수집";
  }

  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return "미수집";
  }

  const diffMs = Math.max(0, now.getTime() - parsed.getTime());
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) {
    return "방금 전";
  }
  if (diffMin < 60) {
    return `${diffMin}분 전`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return `${diffHours}시간 전`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}일 전`;
}

export function isBookableStatus(status: string): boolean {
  return status.includes("출발확정") || status.includes("예약가능");
}

export function isClosedStatus(status: string): boolean {
  return status.includes("마감");
}

export interface BookingStatusBadgeStyle {
  badgeClass: string;
  dotClass: string;
  shortLabel: string;
}

export function getBookingStatusBadgeStyle(
  status: string,
): BookingStatusBadgeStyle {
  if (status.includes("출발확정")) {
    return {
      badgeClass:
        "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20",
      dotClass: "bg-emerald-500",
      shortLabel: "확정",
    };
  }
  if (status.includes("예약가능")) {
    return {
      badgeClass:
        "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20",
      dotClass: "bg-blue-500",
      shortLabel: "가능",
    };
  }
  if (status.includes("대기")) {
    return {
      badgeClass:
        "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20",
      dotClass: "bg-amber-500",
      shortLabel: "대기",
    };
  }
  if (status.includes("마감")) {
    return {
      badgeClass:
        "bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-300/60",
      dotClass: "bg-slate-400",
      shortLabel: "마감",
    };
  }

  return {
    badgeClass:
      "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-300/60",
    dotClass: "bg-slate-500",
    shortLabel: status,
  };
}

export function getShortMasterTitle(title: string): string {
  return title
    .replace(/^\[중화항공\]\s*/, "")
    .split("#")[0]
    .trim();
}

export function getProviderByMasterCode(masterCode: string): ProviderCode {
  return masterCode.startsWith("MODE-") ? "modetour" : "hanatour";
}

export function getProviderLabel(provider: ProviderCode): string {
  return provider === "modetour" ? "모두투어(우리)" : "하나투어";
}

export function getTierByMasterCode(masterCode: string): TierCode | null {
  return TRACKED_MASTER_ALIASES[masterCode] ?? null;
}

export function getMasterAlias(masterCode: string): string | null {
  return getTierByMasterCode(masterCode);
}

export function getMasterDisplayName(
  masterCode: string,
  fallbackTitle?: string,
): string {
  const alias = getMasterAlias(masterCode);
  if (alias) {
    return alias;
  }
  return getShortMasterTitle(fallbackTitle ?? masterCode);
}
