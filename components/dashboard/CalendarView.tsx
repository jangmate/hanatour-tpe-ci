"use client";

import { useMemo } from "react";
import { TARGET_MONTHS } from "@/lib/constants";
import type { TargetMonth } from "@/lib/types";
import type { EnrichedDailyPackage } from "@/lib/utils/filters";
import {
  formatCompactPrice,
  formatPrice,
  getBookingStatusBadgeStyle,
  isBookableStatus,
} from "@/lib/utils/format";

interface CalendarViewProps {
  activeMonth: TargetMonth;
  packages: EnrichedDailyPackage[];
  selectedDate: string | null;
  hasActiveFilters: boolean;
  onSelectMonth: (month: TargetMonth) => void;
  onSelectDate: (dateStr: string) => void;
  onResetFilters: () => void;
}

interface DaySummary {
  dateStr: string;
  items: EnrichedDailyPackage[];
  minPrice: number;
  bestStatus: string;
  bookableCount: number;
}

const WEEKDAY_HEADERS = ["일", "월", "화", "수", "목", "금", "토"] as const;

function getStatusPriority(status: string): number {
  switch (status) {
    case "출발확정":
      return 0;
    case "예약가능":
      return 1;
    case "예약대기":
      return 2;
    case "마감":
      return 3;
    default:
      return 4;
  }
}

function pickBestStatus(items: EnrichedDailyPackage[]): string {
  let best = items[0]?.booking_status ?? "마감";
  let bestRank = getStatusPriority(best);
  for (const item of items) {
    const rank = getStatusPriority(item.booking_status);
    if (rank < bestRank) {
      best = item.booking_status;
      bestRank = rank;
    }
  }
  return best;
}

export function CalendarView({
  activeMonth,
  packages,
  selectedDate,
  hasActiveFilters,
  onSelectMonth,
  onSelectDate,
  onResetFilters,
}: CalendarViewProps) {
  const monthMeta =
    TARGET_MONTHS.find((m) => m.code === activeMonth) ?? TARGET_MONTHS[0];

  const monthTabsMeta = useMemo(() => {
    return TARGET_MONTHS.map((m) => {
      const prefix = `${m.year}-${String(m.month).padStart(2, "0")}`;
      const items = packages.filter((p) => p.departure_date.startsWith(prefix));
      const uniqueDates = new Set(items.map((p) => p.departure_date));
      const minPrice =
        items.length > 0 ? Math.min(...items.map((p) => p.price)) : null;

      return {
        ...m,
        count: items.length,
        dateCount: uniqueDates.size,
        minPrice,
      };
    });
  }, [packages]);

  const { daySummaries, monthMinPrice, monthAvgPrice, bookableDayCount, monthCount } =
    useMemo(() => {
      const prefix = `${monthMeta.year}-${String(monthMeta.month).padStart(2, "0")}`;
      const monthItems = packages.filter((p) =>
        p.departure_date.startsWith(prefix),
      );

      const grouped = new Map<string, EnrichedDailyPackage[]>();
      for (const item of monthItems) {
        const list = grouped.get(item.departure_date);
        if (list) {
          list.push(item);
        } else {
          grouped.set(item.departure_date, [item]);
        }
      }

      const summaries = new Map<string, DaySummary>();
      let minPrice: number | null = null;
      let priceSum = 0;
      let bookableDays = 0;

      for (const [dateStr, items] of grouped.entries()) {
        const sorted = [...items].sort((a, b) => a.price - b.price);
        const dayMin = sorted[0].price;
        const bookableCount = sorted.filter((i) =>
          isBookableStatus(i.booking_status),
        ).length;
        if (bookableCount > 0) {
          bookableDays += 1;
        }
        if (minPrice === null || dayMin < minPrice) {
          minPrice = dayMin;
        }

        summaries.set(dateStr, {
          dateStr,
          items: sorted,
          minPrice: dayMin,
          bestStatus: pickBestStatus(sorted),
          bookableCount,
        });
      }

      for (const item of monthItems) {
        priceSum += item.price;
      }

      const avgPrice =
        monthItems.length > 0 ? Math.round(priceSum / monthItems.length) : null;

      return {
        daySummaries: summaries,
        monthMinPrice: minPrice,
        monthAvgPrice: avgPrice,
        bookableDayCount: bookableDays,
        monthCount: monthItems.length,
      };
    }, [packages, monthMeta]);

  const calendarCells = useMemo(() => {
    const daysInMonth = new Date(
      Date.UTC(monthMeta.year, monthMeta.month, 0),
    ).getUTCDate();
    const firstWeekday = new Date(
      Date.UTC(monthMeta.year, monthMeta.month - 1, 1),
    ).getUTCDay();

    const cells: Array<{ day: number | null; dateStr: string | null }> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ day: null, dateStr: null });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const mm = String(monthMeta.month).padStart(2, "0");
      const dd = String(day).padStart(2, "0");
      cells.push({
        day,
        dateStr: `${monthMeta.year}-${mm}-${dd}`,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateStr: null });
    }
    return cells;
  }, [monthMeta]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      {/* 월 탭 */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {monthTabsMeta.map((tab) => {
          const active = tab.code === activeMonth;
          return (
            <button
              key={tab.code}
              type="button"
              onClick={() => onSelectMonth(tab.code)}
              className={`flex shrink-0 flex-col items-start rounded-xl border px-3.5 py-2 text-left transition ${
                active
                  ? "border-blue-600 bg-blue-50 text-blue-900 ring-1 ring-blue-600/20"
                  : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-white"
              }`}
            >
              <span className="text-xs font-bold">{tab.label}</span>
              <span className="mt-0.5 font-mono text-[11px] text-slate-500">
                {tab.minPrice !== null
                  ? `최저 ${formatCompactPrice(tab.minPrice)} · ${tab.dateCount}일`
                  : "해당 없음"}
              </span>
            </button>
          );
        })}
      </div>

      {/* 월간 요약 스트립 */}
      <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:grid-cols-4">
        <div>
          <p className="text-[11px] font-medium text-slate-500">
            {monthMeta.shortLabel} 최저가
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 sm:text-base">
            {formatPrice(monthMinPrice)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500">평균 상품가</p>
          <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 sm:text-base">
            {formatPrice(monthAvgPrice)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500">
            예약가능/확정 일수
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-blue-700 sm:text-base">
            {bookableDayCount}일
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500">
            필터된 세부상품
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 sm:text-base">
            {monthCount}건
          </p>
        </div>
      </div>

      {/* 범례 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> 출발확정
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-blue-500" /> 예약가능
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> 예약대기
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-slate-400" /> 마감
          </span>
        </div>
        <span>날짜 칸을 클릭하면 세부 상품 목록이 열립니다.</span>
      </div>

      {monthCount === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 py-14 text-center">
          <p className="text-sm font-semibold text-slate-700">
            {monthMeta.label}에 조건에 맞는 상품이 없습니다.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            필터를 완화하거나 다른 월을 선택해 보세요.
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
        <div className="mt-3">
          {/* 요일 헤더 */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold">
            {WEEKDAY_HEADERS.map((label, idx) => (
              <div
                key={label}
                className={`py-1.5 ${
                  idx === 0
                    ? "text-rose-600"
                    : idx === 6
                      ? "text-blue-600"
                      : "text-slate-600"
                }`}
              >
                {label}
              </div>
            ))}
          </div>

          {/* 7열 날짜 셀 */}
          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, index) => {
              if (!cell.day || !cell.dateStr) {
                return (
                  <div
                    key={`empty-${index}`}
                    className="min-h-[78px] rounded-xl bg-slate-50/50 sm:min-h-[96px]"
                  />
                );
              }

              const summary = daySummaries.get(cell.dateStr);
              const weekdayIdx = index % 7;
              const isSelected = selectedDate === cell.dateStr;
              const isMonthLowest =
                summary !== undefined &&
                monthMinPrice !== null &&
                summary.minPrice === monthMinPrice;

              const statusStyle = summary
                ? getBookingStatusBadgeStyle(summary.bestStatus)
                : null;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  disabled={!summary}
                  onClick={() => summary && onSelectDate(cell.dateStr!)}
                  className={`flex min-h-[78px] flex-col justify-between rounded-xl border p-1.5 text-left transition sm:min-h-[96px] sm:p-2.5 ${
                    !summary
                      ? "cursor-default border-slate-100 bg-slate-50/40 text-slate-300"
                      : isSelected
                        ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/30"
                        : isMonthLowest
                          ? "border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500/30 hover:bg-emerald-50"
                          : "border-slate-200 bg-white hover:border-blue-400 hover:shadow-sm"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`text-xs font-bold sm:text-sm ${
                        !summary
                          ? "text-slate-300"
                          : weekdayIdx === 0
                            ? "text-rose-600"
                            : weekdayIdx === 6
                              ? "text-blue-600"
                              : "text-slate-800"
                      }`}
                    >
                      {cell.day}
                    </span>

                    {isMonthLowest && (
                      <span className="rounded bg-emerald-600 px-1 py-0.5 text-[9px] font-bold text-white sm:px-1.5 sm:text-[10px]">
                        최저
                      </span>
                    )}
                  </div>

                  {summary && statusStyle ? (
                    <div className="mt-1 space-y-1">
                      <p className="font-mono text-[11px] font-bold tracking-tight text-slate-900 sm:hidden">
                        {formatCompactPrice(summary.minPrice)}
                      </p>
                      <p className="hidden font-mono text-xs font-bold tracking-tight text-slate-900 sm:block">
                        {formatPrice(summary.minPrice)}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1 py-0.5 text-[9px] font-semibold sm:px-1.5 sm:text-[10px] ${statusStyle.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${statusStyle.dotClass}`}
                          />
                          <span className="hidden sm:inline">
                            {summary.bestStatus}
                          </span>
                          <span className="sm:hidden">
                            {statusStyle.shortLabel}
                          </span>
                        </span>
                        <span className="hidden font-mono text-[10px] text-slate-500 sm:inline">
                          {summary.items.length}건
                        </span>
                      </div>
                    </div>
                  ) : (
                    <span className="text-[10px] text-slate-300">-</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
