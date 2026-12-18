"use client";

import { useMemo, useState } from "react";
import { TARGET_MONTHS } from "@/lib/constants";
import type { MasterProduct, TargetMonth } from "@/lib/types";
import type {
  EnrichedDailyPackage,
  MatrixSortOption,
} from "@/lib/utils/filters";
import {
  formatCompactPrice,
  formatPrice,
  formatShortMonthDay,
  getBookingStatusBadgeStyle,
  getMasterAlias,
  getMasterDisplayName,
  getShortMasterTitle,
  getWeekdayIndex,
  getWeekdayLabel,
} from "@/lib/utils/format";

interface MatrixTableViewProps {
  activeMonth: TargetMonth;
  packages: EnrichedDailyPackage[];
  masterProducts: MasterProduct[];
  hasActiveFilters: boolean;
  onSelectMonth: (month: TargetMonth) => void;
  onSelectCell: (dateStr: string, masterCode: string) => void;
  onResetFilters: () => void;
}

interface CellGroup {
  items: EnrichedDailyPackage[];
  minPrice: number;
  bestStatus: string;
}

export function MatrixTableView({
  activeMonth,
  packages,
  masterProducts,
  hasActiveFilters,
  onSelectMonth,
  onSelectCell,
  onResetFilters,
}: MatrixTableViewProps) {
  const [scope, setScope] = useState<"month" | "all">("month");
  const [sortBy, setSortBy] = useState<MatrixSortOption>("min-price-asc");

  const activeMonthMeta =
    TARGET_MONTHS.find((m) => m.code === activeMonth) ?? TARGET_MONTHS[0];

  const scopedPackages = useMemo(() => {
    if (scope === "all") {
      return packages;
    }
    const prefix = `${activeMonthMeta.year}-${String(activeMonthMeta.month).padStart(2, "0")}`;
    return packages.filter((p) => p.departure_date.startsWith(prefix));
  }, [packages, scope, activeMonthMeta]);

  const {
    dateColumns,
    productRows,
    cellMap,
    colMinPrices,
    globalMinPrice,
  } = useMemo(() => {
    const dateSet = new Set<string>();
    const map = new Map<string, CellGroup>();
    const rowMinMap = new Map<string, number>();

    for (const pkg of scopedPackages) {
      dateSet.add(pkg.departure_date);
      const cellKey = `${pkg.master_code}__${pkg.departure_date}`;
      const existing = map.get(cellKey);
      if (existing) {
        existing.items.push(pkg);
      } else {
        map.set(cellKey, {
          items: [pkg],
          minPrice: pkg.price,
          bestStatus: pkg.booking_status,
        });
      }

      const prevRowMin = rowMinMap.get(pkg.master_code);
      if (prevRowMin === undefined || pkg.price < prevRowMin) {
        rowMinMap.set(pkg.master_code, pkg.price);
      }
    }

    for (const group of map.values()) {
      group.items.sort((a, b) => a.price - b.price);
      group.minPrice = group.items[0].price;
      group.bestStatus = group.items[0].booking_status;
    }

    const sortedDates = Array.from(dateSet).sort();

    const colMins = new Map<string, number>();
    let overallMin: number | null = null;
    for (const dateStr of sortedDates) {
      let colMin: number | null = null;
      for (const master of masterProducts) {
        const group = map.get(`${master.master_code}__${dateStr}`);
        if (!group) continue;
        if (colMin === null || group.minPrice < colMin) {
          colMin = group.minPrice;
        }
        if (overallMin === null || group.minPrice < overallMin) {
          overallMin = group.minPrice;
        }
      }
      if (colMin !== null) {
        colMins.set(dateStr, colMin);
      }
    }

    const rows = masterProducts
      .filter((m) => rowMinMap.has(m.master_code))
      .map((m) => ({
        master: m,
        rowMinPrice: rowMinMap.get(m.master_code) ?? Infinity,
      }));

    rows.sort((a, b) => {
      switch (sortBy) {
        case "min-price-asc":
          return a.rowMinPrice - b.rowMinPrice;
        case "min-price-desc":
          return b.rowMinPrice - a.rowMinPrice;
        case "rating-desc":
          return (b.master.rating ?? 0) - (a.master.rating ?? 0);
        case "title-asc":
          return a.master.title.localeCompare(b.master.title, "ko");
      }
    });

    return {
      dateColumns: sortedDates,
      productRows: rows,
      cellMap: map,
      colMinPrices: colMins,
      globalMinPrice: overallMin,
    };
  }, [scopedPackages, masterProducts, sortBy]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setScope("month")}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                scope === "month"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              선택 월 ({activeMonthMeta.shortLabel})
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                scope === "all"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              1~6월 전체
            </button>
          </div>

          {scope === "month" && (
            <div className="flex flex-wrap gap-1">
              {TARGET_MONTHS.map((m) => (
                <button
                  key={m.code}
                  type="button"
                  onClick={() => onSelectMonth(m.code)}
                  className={`rounded-md border px-2 py-1 text-xs font-semibold transition ${
                    m.code === activeMonth
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {m.shortLabel}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="matrix-sort"
            className="text-xs font-medium text-slate-500"
          >
            정렬:
          </label>
          <select
            id="matrix-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as MatrixSortOption)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="min-price-asc">최저가 낮은순</option>
            <option value="min-price-desc">최저가 높은순</option>
            <option value="rating-desc">평점 높은순</option>
            <option value="title-asc">상품명순</option>
          </select>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border-2 border-emerald-500 bg-emerald-100" />
            전체 최저가
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-emerald-300 bg-emerald-50" />
            해당 날짜 최저가
          </span>
        </div>
        <span>
          표시 상품 {productRows.length}개 · 출발일 {dateColumns.length}일 · 셀
          클릭 시 상세 보기
        </span>
      </div>

      {productRows.length === 0 || dateColumns.length === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 py-14 text-center">
          <p className="text-sm font-semibold text-slate-700">
            비교표에 표시할 상품이 없습니다.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            다른 월이나 1~6월 전체 보기를 선택하거나 필터를 완화해 보세요.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              필터 초기화
            </button>
          )}
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="sticky left-0 z-20 min-w-[200px] border-r border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold text-slate-700 sm:min-w-[240px]">
                  대표상품 (행 최저가)
                </th>
                {dateColumns.map((dateStr) => {
                  const weekdayIdx = getWeekdayIndex(dateStr);
                  const weekdayLabel = getWeekdayLabel(dateStr);
                  return (
                    <th
                      key={dateStr}
                      className="min-w-[96px] border-r border-slate-100 px-2.5 py-2 text-center font-semibold last:border-r-0"
                    >
                      <div className="font-mono text-slate-800">
                        {formatShortMonthDay(dateStr)}
                      </div>
                      <div
                        className={`text-[11px] ${
                          weekdayIdx === 0
                            ? "text-rose-600"
                            : weekdayIdx === 6
                              ? "text-blue-600"
                              : "text-slate-500"
                        }`}
                      >
                        ({weekdayLabel})
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {productRows.map(({ master, rowMinPrice }) => {
                const alias = getMasterAlias(master.master_code);
                const displayName = getMasterDisplayName(
                  master.master_code,
                  master.title,
                );
                return (
                <tr key={master.master_code} className="group hover:bg-slate-50/60">
                  <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3.5 py-2.5 align-top group-hover:bg-slate-50">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {alias && (
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {alias}
                          </span>
                        )}
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                          {master.master_code}
                        </span>
                      </div>
                      {master.rating !== null && (
                        <span className="text-[11px] font-semibold text-amber-600">
                          ★ {master.rating.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <p
                      className="mt-1 line-clamp-2 text-xs font-semibold leading-snug text-slate-900"
                      title={master.title}
                    >
                      {alias
                        ? `${displayName} · ${getShortMasterTitle(master.title)}`
                        : displayName}
                    </p>
                    <p className="mt-1 font-mono text-[11px] font-bold text-emerald-700">
                      최저 {formatPrice(rowMinPrice)}
                    </p>
                  </td>

                  {dateColumns.map((dateStr) => {
                    const group = cellMap.get(`${master.master_code}__${dateStr}`);
                    if (!group) {
                      return (
                        <td
                          key={`${master.master_code}-${dateStr}`}
                          className="border-r border-slate-100 px-2 py-2 text-center text-slate-300 last:border-r-0"
                        >
                          -
                        </td>
                      );
                    }

                    const colMin = colMinPrices.get(dateStr);
                    const isGlobalLowest =
                      globalMinPrice !== null &&
                      group.minPrice === globalMinPrice;
                    const isColLowest =
                      colMin !== undefined && group.minPrice === colMin;
                    const statusStyle = getBookingStatusBadgeStyle(
                      group.bestStatus,
                    );

                    return (
                      <td
                        key={`${master.master_code}-${dateStr}`}
                        className="border-r border-slate-100 p-1.5 align-middle last:border-r-0"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onSelectCell(dateStr, master.master_code)
                          }
                          className={`flex w-full flex-col items-center rounded-lg border px-1.5 py-1.5 text-center transition ${
                            isGlobalLowest
                              ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/35 hover:bg-emerald-100/70"
                              : isColLowest
                                ? "border-emerald-300 bg-emerald-50/60 hover:border-emerald-400"
                                : "border-transparent bg-slate-50/60 hover:border-blue-300 hover:bg-blue-50/50"
                          }`}
                        >
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              {formatCompactPrice(group.minPrice)}
                            </span>
                            {isGlobalLowest && (
                              <span className="rounded bg-emerald-600 px-1 py-0.5 text-[9px] font-bold text-white">
                                최저
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex items-center gap-1">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${statusStyle.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusStyle.dotClass}`}
                              />
                              {statusStyle.shortLabel}
                            </span>
                            {group.items.length > 1 && (
                              <span className="font-mono text-[10px] font-semibold text-slate-500">
                                +{group.items.length - 1}
                              </span>
                            )}
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
