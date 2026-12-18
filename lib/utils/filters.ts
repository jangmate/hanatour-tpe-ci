import type { ProviderCode, TierCode } from "../constants";
import type { DailyPackage, MasterProduct } from "../types";
import { buildComparisonIndex, buildComparisonKey } from "./comparison";
import {
  getProviderByMasterCode,
  getTierByMasterCode,
  getWeekdayIndex,
  getWeekdayLabel,
  isBookableStatus,
  isClosedStatus,
} from "./format";

export type DashboardViewMode = "calendar" | "matrix";

export type CheaperSideFilter = "all" | "modetour" | "hanatour";

export interface DashboardFilters {
  bookableOnly: boolean;
  excludeClosed: boolean;
  selectedTiers: TierCode[];
  cheaperSide: CheaperSideFilter;
  selectedWeekdays: number[];
  maxPrice: number | null;
}

export const DEFAULT_DASHBOARD_FILTERS: DashboardFilters = {
  bookableOnly: false,
  excludeClosed: false,
  selectedTiers: [],
  cheaperSide: "all",
  selectedWeekdays: [],
  maxPrice: null,
};

export interface EnrichedDailyPackage extends DailyPackage {
  provider: ProviderCode;
  tier: TierCode | null;
  masterTitle: string;
  masterRating: number | null;
  masterTags: string[];
  weekday: number;
  weekdayLabel: string;
}

export function enrichPackages(
  dailyPackages: DailyPackage[],
  masterProducts: MasterProduct[],
): EnrichedDailyPackage[] {
  const masterMap = new Map<string, MasterProduct>();
  for (const master of masterProducts) {
    masterMap.set(master.master_code, master);
  }

  return dailyPackages.map((pkg) => {
    const master = masterMap.get(pkg.master_code);
    const weekday = getWeekdayIndex(pkg.departure_date);
    return {
      ...pkg,
      provider: getProviderByMasterCode(pkg.master_code),
      tier: getTierByMasterCode(pkg.master_code),
      masterTitle: master?.title ?? pkg.master_code,
      masterRating: master?.rating ?? null,
      masterTags: Array.isArray(master?.tags) ? master.tags : [],
      weekday,
      weekdayLabel: getWeekdayLabel(pkg.departure_date),
    };
  });
}

export function filterPackages(
  packages: EnrichedDailyPackage[],
  filters: DashboardFilters,
): EnrichedDailyPackage[] {
  const tierSet =
    filters.selectedTiers.length > 0 ? new Set(filters.selectedTiers) : null;
  const weekdaySet =
    filters.selectedWeekdays.length > 0
      ? new Set(filters.selectedWeekdays)
      : null;

  const baseFiltered = packages.filter((pkg) => {
    if (filters.bookableOnly && !isBookableStatus(pkg.booking_status)) {
      return false;
    }
    if (filters.excludeClosed && isClosedStatus(pkg.booking_status)) {
      return false;
    }
    if (tierSet && (!pkg.tier || !tierSet.has(pkg.tier))) {
      return false;
    }
    if (weekdaySet && !weekdaySet.has(pkg.weekday)) {
      return false;
    }
    if (filters.maxPrice !== null && pkg.price > filters.maxPrice) {
      return false;
    }
    return true;
  });

  if (filters.cheaperSide === "all") {
    return baseFiltered;
  }

  const comparisonMap = buildComparisonIndex(baseFiltered);
  return baseFiltered.filter((pkg) => {
    if (!pkg.tier) return false;
    const comp = comparisonMap.get(
      buildComparisonKey(pkg.departure_date, pkg.tier),
    );
    return comp?.winner === filters.cheaperSide;
  });
}

export function countActiveFilters(filters: DashboardFilters): number {
  let count = 0;
  if (filters.bookableOnly) count += 1;
  if (filters.excludeClosed) count += 1;
  if (filters.selectedTiers.length > 0) count += 1;
  if (filters.cheaperSide !== "all") count += 1;
  if (filters.selectedWeekdays.length > 0) count += 1;
  if (filters.maxPrice !== null) count += 1;
  return count;
}
