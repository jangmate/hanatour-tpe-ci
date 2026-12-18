import type { TierCode } from "../constants";
import type { EnrichedDailyPackage } from "./filters";
import { formatFlooredDiffWon, isClosedStatus } from "./format";

export type ComparisonWinner =
  | "modetour"
  | "hanatour"
  | "equal"
  | "modetour-only"
  | "hanatour-only"
  | "none";

export interface DateTierComparison {
  dateStr: string;
  tier: TierCode;
  hanaMinPrice: number | null;
  hanaBestStatus: string | null;
  hanaItems: EnrichedDailyPackage[];
  modeMinPrice: number | null;
  modeBestStatus: string | null;
  modeItems: EnrichedDailyPackage[];
  /** modeMinPrice - hanaMinPrice (음수면 모두투어가 저렴, 양수면 하나투어가 저렴) */
  diff: number | null;
  absDiff: number | null;
  winner: ComparisonWinner;
}

export interface ComparisonSummaryStats {
  bothCount: number;
  modeCheaperCount: number;
  hanaCheaperCount: number;
  equalCount: number;
  avgModeSave: number | null;
  avgHanaSave: number | null;
  hanaMinPrice: number | null;
  modeMinPrice: number | null;
}

export function comparePricePair(
  hanaMinPrice: number | null,
  modeMinPrice: number | null,
): {
  diff: number | null;
  absDiff: number | null;
  winner: ComparisonWinner;
} {
  if (hanaMinPrice !== null && modeMinPrice !== null) {
    const diff = modeMinPrice - hanaMinPrice;
    const absDiff = Math.abs(diff);
    const winner: ComparisonWinner =
      diff < 0 ? "modetour" : diff > 0 ? "hanatour" : "equal";
    return { diff, absDiff, winner };
  }
  if (modeMinPrice !== null) {
    return { diff: null, absDiff: null, winner: "modetour-only" };
  }
  if (hanaMinPrice !== null) {
    return { diff: null, absDiff: null, winner: "hanatour-only" };
  }
  return { diff: null, absDiff: null, winner: "none" };
}

export function buildComparisonKey(dateStr: string, tier: TierCode): string {
  return `${dateStr}__${tier}`;
}

export function buildComparisonIndex(
  packages: EnrichedDailyPackage[],
): Map<string, DateTierComparison> {
  const bucketMap = new Map<
    string,
    {
      dateStr: string;
      tier: TierCode;
      hanaItems: EnrichedDailyPackage[];
      modeItems: EnrichedDailyPackage[];
    }
  >();

  for (const pkg of packages) {
    if (!pkg.tier) {
      continue;
    }
    const key = buildComparisonKey(pkg.departure_date, pkg.tier);
    let bucket = bucketMap.get(key);
    if (!bucket) {
      bucket = {
        dateStr: pkg.departure_date,
        tier: pkg.tier,
        hanaItems: [],
        modeItems: [],
      };
      bucketMap.set(key, bucket);
    }

    if (pkg.provider === "modetour") {
      bucket.modeItems.push(pkg);
    } else {
      bucket.hanaItems.push(pkg);
    }
  }

  const result = new Map<string, DateTierComparison>();

  for (const [key, bucket] of bucketMap.entries()) {
    const openHana = bucket.hanaItems
      .filter((item) => !isClosedStatus(item.booking_status))
      .sort((a, b) => a.price - b.price);
    const openMode = bucket.modeItems
      .filter((item) => !isClosedStatus(item.booking_status))
      .sort((a, b) => a.price - b.price);

    const hanaSorted = [...bucket.hanaItems].sort((a, b) => a.price - b.price);
    const modeSorted = [...bucket.modeItems].sort((a, b) => a.price - b.price);

    const hanaMinPrice = openHana.length > 0 ? openHana[0].price : null;
    const modeMinPrice = openMode.length > 0 ? openMode[0].price : null;
    const { diff, absDiff, winner } = comparePricePair(
      hanaMinPrice,
      modeMinPrice,
    );

    result.set(key, {
      dateStr: bucket.dateStr,
      tier: bucket.tier,
      hanaMinPrice,
      hanaBestStatus: openHana[0]?.booking_status ?? hanaSorted[0]?.booking_status ?? null,
      hanaItems: hanaSorted,
      modeMinPrice,
      modeBestStatus: openMode[0]?.booking_status ?? modeSorted[0]?.booking_status ?? null,
      modeItems: modeSorted,
      diff,
      absDiff,
      winner,
    });
  }

  return result;
}

export function summarizeComparisons(
  comparisons: Iterable<DateTierComparison>,
): ComparisonSummaryStats {
  let bothCount = 0;
  let modeCheaperCount = 0;
  let hanaCheaperCount = 0;
  let equalCount = 0;
  let modeSaveSum = 0;
  let hanaSaveSum = 0;
  let hanaMinPrice: number | null = null;
  let modeMinPrice: number | null = null;

  for (const item of comparisons) {
    if (
      item.hanaMinPrice !== null &&
      (hanaMinPrice === null || item.hanaMinPrice < hanaMinPrice)
    ) {
      hanaMinPrice = item.hanaMinPrice;
    }
    if (
      item.modeMinPrice !== null &&
      (modeMinPrice === null || item.modeMinPrice < modeMinPrice)
    ) {
      modeMinPrice = item.modeMinPrice;
    }

    if (item.winner === "modetour" && item.absDiff !== null) {
      bothCount += 1;
      modeCheaperCount += 1;
      modeSaveSum += item.absDiff;
    } else if (item.winner === "hanatour" && item.absDiff !== null) {
      bothCount += 1;
      hanaCheaperCount += 1;
      hanaSaveSum += item.absDiff;
    } else if (item.winner === "equal") {
      bothCount += 1;
      equalCount += 1;
    }
  }

  return {
    bothCount,
    modeCheaperCount,
    hanaCheaperCount,
    equalCount,
    avgModeSave:
      modeCheaperCount > 0 ? Math.round(modeSaveSum / modeCheaperCount) : null,
    avgHanaSave:
      hanaCheaperCount > 0 ? Math.round(hanaSaveSum / hanaCheaperCount) : null,
    hanaMinPrice,
    modeMinPrice,
  };
}

export function getDiffBadgeInfo(comparison: DateTierComparison): {
  label: string;
  className: string;
} | null {
  switch (comparison.winner) {
    case "modetour":
      return {
        label: `모두투어 ${formatFlooredDiffWon(comparison.absDiff ?? 0)} 저렴`,
        className:
          "bg-emerald-600 text-white ring-1 ring-inset ring-emerald-700/20",
      };
    case "hanatour":
      return {
        label: `하나투어 ${formatFlooredDiffWon(comparison.absDiff ?? 0)} 저렴`,
        className:
          "bg-violet-600 text-white ring-1 ring-inset ring-violet-700/20",
      };
    case "equal":
      return {
        label: "동일가",
        className:
          "bg-slate-200 text-slate-700 ring-1 ring-inset ring-slate-300/60",
      };
    case "modetour-only":
    case "hanatour-only":
    case "none":
      return null;
  }
}
