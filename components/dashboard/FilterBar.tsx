"use client";

import type { MasterProduct } from "@/lib/types";
import {
  countActiveFilters,
  type DashboardFilters,
  type DashboardViewMode,
} from "@/lib/utils/filters";
import {
  getMasterAlias,
  getMasterDisplayName,
} from "@/lib/utils/format";

interface FilterBarProps {
  viewMode: DashboardViewMode;
  filters: DashboardFilters;
  masterProducts: MasterProduct[];
  onChangeViewMode: (mode: DashboardViewMode) => void;
  onChangeFilters: (next: DashboardFilters) => void;
  onResetFilters: () => void;
}

const WEEKDAY_OPTIONS = [
  { value: 0, label: "일" },
  { value: 1, label: "월" },
  { value: 2, label: "화" },
  { value: 3, label: "수" },
  { value: 4, label: "목" },
  { value: 5, label: "금" },
  { value: 6, label: "토" },
] as const;

const PRICE_PRESETS_MAN = [65, 75, 85, 100] as const;

export function FilterBar({
  viewMode,
  filters,
  masterProducts,
  onChangeViewMode,
  onChangeFilters,
  onResetFilters,
}: FilterBarProps) {
  const activeCount = countActiveFilters(filters);

  const toggleMasterCode = (code: string) => {
    const exists = filters.selectedMasterCodes.includes(code);
    const nextCodes = exists
      ? filters.selectedMasterCodes.filter((c) => c !== code)
      : [...filters.selectedMasterCodes, code];
    onChangeFilters({ ...filters, selectedMasterCodes: nextCodes });
  };

  const toggleWeekday = (weekday: number) => {
    const exists = filters.selectedWeekdays.includes(weekday);
    const nextWeekdays = exists
      ? filters.selectedWeekdays.filter((w) => w !== weekday)
      : [...filters.selectedWeekdays, weekday];
    onChangeFilters({ ...filters, selectedWeekdays: nextWeekdays });
  };

  const isFriSatSelected =
    filters.selectedWeekdays.length === 2 &&
    filters.selectedWeekdays.includes(5) &&
    filters.selectedWeekdays.includes(6);

  const maxPriceMan =
    filters.maxPrice !== null ? Math.round(filters.maxPrice / 10000) : "";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div
          className="inline-flex rounded-xl bg-slate-100 p-1"
          role="tablist"
          aria-label="대시보드 뷰 전환"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "calendar"}
            onClick={() => onChangeViewMode("calendar")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              viewMode === "calendar"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            월별 캘린더
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "matrix"}
            onClick={() => onChangeViewMode("matrix")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              viewMode === "matrix"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            상품 × 날짜 비교표
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                bookableOnly: !filters.bookableOnly,
              })
            }
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              filters.bookableOnly
                ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            예약가능 · 출발확정만 보기
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                excludeClosed: !filters.excludeClosed,
              })
            }
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              filters.excludeClosed
                ? "border-blue-500 bg-blue-50 text-blue-700"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            마감 제외
          </button>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
            >
              필터 초기화 ({activeCount})
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* 요일 필터 */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              출발 요일
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  selectedWeekdays: isFriSatSelected ? [] : [5, 6],
                })
              }
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                isFriSatSelected
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              금·토 출발
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WEEKDAY_OPTIONS.map((opt) => {
              const active = filters.selectedWeekdays.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleWeekday(opt.value)}
                  className={`h-8 w-9 rounded-lg border text-xs font-semibold transition ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white"
                      : opt.value === 0
                        ? "border-slate-200 bg-white text-rose-600 hover:bg-slate-50"
                        : opt.value === 6
                          ? "border-slate-200 bg-white text-blue-600 hover:bg-slate-50"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
            {filters.selectedWeekdays.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onChangeFilters({ ...filters, selectedWeekdays: [] })
                }
                className="h-8 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-500 hover:bg-slate-50"
              >
                전체
              </button>
            )}
          </div>
        </div>

        {/* 가격 상한선 필터 */}
        <div>
          <span className="text-xs font-semibold text-slate-600">
            가격 상한선 (만원 단위)
          </span>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <input
                type="number"
                min={10}
                max={500}
                step={5}
                value={maxPriceMan}
                placeholder="상한 없음"
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (!raw) {
                    onChangeFilters({ ...filters, maxPrice: null });
                    return;
                  }
                  const parsed = Number.parseInt(raw, 10);
                  if (!Number.isNaN(parsed) && parsed > 0) {
                    onChangeFilters({
                      ...filters,
                      maxPrice: parsed * 10000,
                    });
                  }
                }}
                className="h-8 w-28 rounded-lg border border-slate-300 bg-white px-2.5 pr-9 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
              <span className="pointer-events-none absolute right-2.5 text-[11px] text-slate-400">
                만원
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PRICE_PRESETS_MAN.map((man) => {
                const targetPrice = man * 10000;
                const active = filters.maxPrice === targetPrice;
                return (
                  <button
                    key={man}
                    type="button"
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        maxPrice: active ? null : targetPrice,
                      })
                    }
                    className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition ${
                      active
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    ~{man}만
                  </button>
                );
              })}
              {filters.maxPrice !== null && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeFilters({ ...filters, maxPrice: null })
                  }
                  className="h-8 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-500 hover:bg-slate-50"
                >
                  전체
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 대표상품 선택 */}
      <div className="mt-4 border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">
            대표상품 선택 ({masterProducts.length}개)
          </span>
          {filters.selectedMasterCodes.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onChangeFilters({ ...filters, selectedMasterCodes: [] })
              }
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              전체 상품 보기
            </button>
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              onChangeFilters({ ...filters, selectedMasterCodes: [] })
            }
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
              filters.selectedMasterCodes.length === 0
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            전체
          </button>
          {masterProducts.map((master) => {
            const selected = filters.selectedMasterCodes.includes(
              master.master_code,
            );
            const alias = getMasterAlias(master.master_code);
            const displayName = getMasterDisplayName(
              master.master_code,
              master.title,
            );
            return (
              <button
                key={master.master_code}
                type="button"
                onClick={() => toggleMasterCode(master.master_code)}
                title={
                  alias
                    ? `${alias} · ${master.title} (${master.master_code})`
                    : `${master.title} (${master.master_code})`
                }
                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                  selected
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {displayName}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
