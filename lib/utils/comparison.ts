import type { CompetitorCode, TierCode } from "../constants";
import type { EnrichedDailyPackage } from "./filters";
import {
  formatFlooredDiffWon,
  getCompetitorMeta,
  isClosedStatus,
} from "./format";

export type ComparisonWinner =
  | "modetour"
  | "competitor"
  | "equal"
  | "modetour-only"
  | "competitor-only"
  | "none";

export interface DateTierComparison {
  dateStr: string;
  tier: TierCode;
  competitor: CompetitorCode;
  competitorMinPrice: number | null;
  competitorBestStatus: string | null;
  competitorItems: EnrichedDailyPackage[];
  modeMinPrice: number | null;
  modeBestStatus: string | null;
  modeItems: EnrichedDailyPackage[];
  /** modeMinPrice - competitorMinPrice (음수면 모두투어가 저렴, 양수면 경쟁사가 저렴) */
  diff: number | null;
  absDiff: number | null;
  winner: ComparisonWinner;
}

export interface ComparisonSummaryStats {
  bothCount: number;
  modeCheaperCount: number;
  competitorCheaperCount: number;
  equalCount: number;
  avgModeSave: number | null;
  avgCompetitorSave: number | null;
  competitorMinPrice: number | null;
  modeMinPrice: number | null;
}

export function comparePricePair(
  competitorMinPrice: number | null,
  modeMinPrice: number | null,
): {
  diff: number | null;
  absDiff: number | null;
  winner: ComparisonWinner;
} {
  if (competitorMinPrice !== null && modeMinPrice !== null) {
    const diff = modeMinPrice - competitorMinPrice;
    const absDiff = Math.abs(diff);
    const winner: ComparisonWinner =
      diff < 0 ? "modetour" : diff > 0 ? "competitor" : "equal";
    return { diff, absDiff, winner };
  }
  if (modeMinPrice !== null) {
    return { diff: null, absDiff: null, winner: "modetour-only" };
  }
  if (competitorMinPrice !== null) {
    return { diff: null, absDiff: null, winner: "competitor-only" };
  }
  return { diff: null, absDiff: null, winner: "none" };
}

export function buildComparisonKey(dateStr: string, tier: TierCode): string {
  return `${dateStr}__${tier}`;
}

export function buildComparisonIndex(
  packages: EnrichedDailyPackage[],
  competitor: CompetitorCode,
): Map<string, DateTierComparison> {
  const bucketMap = new Map<
    string,
    {
      dateStr: string;
      tier: TierCode;
      competitorItems: EnrichedDailyPackage[];
      modeItems: EnrichedDailyPackage[];
    }
  >();

  for (const pkg of packages) {
    if (!pkg.tier) {
      continue;
    }
    if (pkg.provider !== "modetour" && pkg.provider !== competitor) {
      continue;
    }
    const key = buildComparisonKey(pkg.departure_date, pkg.tier);
    let bucket = bucketMap.get(key);
    if (!bucket) {
      bucket = {
        dateStr: pkg.departure_date,
        tier: pkg.tier,
        competitorItems: [],
        modeItems: [],
      };
      bucketMap.set(key, bucket);
    }

    if (pkg.provider === "modetour") {
      bucket.modeItems.push(pkg);
    } else {
      bucket.competitorItems.push(pkg);
    }
  }

  const result = new Map<string, DateTierComparison>();

  for (const [key, bucket] of bucketMap.entries()) {
    const openCompetitor = bucket.competitorItems
      .filter((item) => !isClosedStatus(item.booking_status))
      .sort((a, b) => a.price - b.price);
    const openMode = bucket.modeItems
      .filter((item) => !isClosedStatus(item.booking_status))
      .sort((a, b) => a.price - b.price);

    const competitorSorted = [...bucket.competitorItems].sort(
      (a, b) => a.price - b.price,
    );
    const modeSorted = [...bucket.modeItems].sort((a, b) => a.price - b.price);

    const competitorMinPrice =
      openCompetitor.length > 0 ? openCompetitor[0].price : null;
    const modeMinPrice = openMode.length > 0 ? openMode[0].price : null;
    const { diff, absDiff, winner } = comparePricePair(
      competitorMinPrice,
      modeMinPrice,
    );

    result.set(key, {
      dateStr: bucket.dateStr,
      tier: bucket.tier,
      competitor,
      competitorMinPrice,
      competitorBestStatus:
        openCompetitor[0]?.booking_status ??
        competitorSorted[0]?.booking_status ??
        null,
      competitorItems: competitorSorted,
      modeMinPrice,
      modeBestStatus:
        openMode[0]?.booking_status ?? modeSorted[0]?.booking_status ?? null,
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
  let competitorCheaperCount = 0;
  let equalCount = 0;
  let modeSaveSum = 0;
  let competitorSaveSum = 0;
  let competitorMinPrice: number | null = null;
  let modeMinPrice: number | null = null;

  for (const item of comparisons) {
    if (
      item.competitorMinPrice !== null &&
      (competitorMinPrice === null ||
        item.competitorMinPrice < competitorMinPrice)
    ) {
      competitorMinPrice = item.competitorMinPrice;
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
    } else if (item.winner === "competitor" && item.absDiff !== null) {
      bothCount += 1;
      competitorCheaperCount += 1;
      competitorSaveSum += item.absDiff;
    } else if (item.winner === "equal") {
      bothCount += 1;
      equalCount += 1;
    }
  }

  return {
    bothCount,
    modeCheaperCount,
    competitorCheaperCount,
    equalCount,
    avgModeSave:
      modeCheaperCount > 0 ? Math.round(modeSaveSum / modeCheaperCount) : null,
    avgCompetitorSave:
      competitorCheaperCount > 0
        ? Math.round(competitorSaveSum / competitorCheaperCount)
        : null,
    competitorMinPrice,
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
        label: `모두투어 ${formatFlooredDiffWon(comparison.absDiff ?? 0)}`,
        className:
          "bg-emerald-600 text-white ring-1 ring-inset ring-emerald-700/20",
      };
    case "competitor": {
      const meta = getCompetitorMeta(comparison.competitor);
      return {
        label: `${meta.name} ${formatFlooredDiffWon(comparison.absDiff ?? 0)}`,
        className: meta.badgeClass,
      };
    }
    case "equal":
      return {
        label: "동일가",
        className:
          "bg-slate-200 text-slate-800 ring-1 ring-inset ring-slate-300/70",
      };
    case "modetour-only":
    case "competitor-only":
    case "none":
      return null;
  }
}
