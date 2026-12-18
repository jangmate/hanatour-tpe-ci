import type { DailyPackage, MasterProduct } from "../types";
import {
  getWeekdayIndex,
  getWeekdayLabel,
  isBookableStatus,
  isClosedStatus,
} from "./format";

export type DashboardViewMode = "calendar" | "matrix";

export type MatrixSortOption =
  | "min-price-asc"
  | "min-price-desc"
  | "rating-desc"
  | "title-asc";

export interface DashboardFilters {
  bookableOnly: boolean;
  excludeClosed: boolean;
  selectedMasterCodes: string[];
  selectedWeekdays: number[];
  maxPrice: number | null;
}

export const DEFAULT_DASHBOARD_FILTERS: DashboardFilters = {
  bookableOnly: false,
  excludeClosed: false,
  selectedMasterCodes: [],
  selectedWeekdays: [],
  maxPrice: null,
};

export interface EnrichedDailyPackage extends DailyPackage {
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
  const masterSet =
    filters.selectedMasterCodes.length > 0
      ? new Set(filters.selectedMasterCodes)
      : null;
  const weekdaySet =
    filters.selectedWeekdays.length > 0
      ? new Set(filters.selectedWeekdays)
      : null;

  return packages.filter((pkg) => {
    if (filters.bookableOnly && !isBookableStatus(pkg.booking_status)) {
      return false;
    }
    if (filters.excludeClosed && isClosedStatus(pkg.booking_status)) {
      return false;
    }
    if (masterSet && !masterSet.has(pkg.master_code)) {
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
}

export function countActiveFilters(filters: DashboardFilters): number {
  let count = 0;
  if (filters.bookableOnly) count += 1;
  if (filters.excludeClosed) count += 1;
  if (filters.selectedMasterCodes.length > 0) count += 1;
  if (filters.selectedWeekdays.length > 0) count += 1;
  if (filters.maxPrice !== null) count += 1;
  return count;
}
