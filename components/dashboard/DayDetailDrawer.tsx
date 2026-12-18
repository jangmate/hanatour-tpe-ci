"use client";

import { useEffect } from "react";
import type { EnrichedDailyPackage } from "@/lib/utils/filters";
import {
  formatKoreanDate,
  formatPrice,
  getBookingStatusBadgeStyle,
  getMasterAlias,
} from "@/lib/utils/format";

interface DayDetailDrawerProps {
  selectedDate: string | null;
  highlightMasterCode: string | null;
  items: EnrichedDailyPackage[];
  onClose: () => void;
}

export function DayDetailDrawer({
  selectedDate,
  highlightMasterCode,
  items,
  onClose,
}: DayDetailDrawerProps) {
  useEffect(() => {
    if (!selectedDate) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedDate, onClose]);

  if (!selectedDate) {
    return null;
  }

  const sortedItems = [...items].sort((a, b) => a.price - b.price);
  const lowestPrice = sortedItems.length > 0 ? sortedItems[0].price : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`${formatKoreanDate(selectedDate)} 세부 상품 목록`}
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              일자별 세부 판매상품
            </p>
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              {formatKoreanDate(selectedDate)}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              총 {sortedItems.length}건 ·{" "}
              {lowestPrice !== null
                ? `당일 최저가 ${formatPrice(lowestPrice)}`
                : "조건에 맞는 상품 없음"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            닫기 (ESC)
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {sortedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
              현재 필터 조건에 해당하는 세부 상품이 없습니다.
            </div>
          ) : (
            sortedItems.map((item) => {
              const statusStyle = getBookingStatusBadgeStyle(
                item.booking_status,
              );
              const isLowest =
                lowestPrice !== null && item.price === lowestPrice;
              const isHighlighted =
                highlightMasterCode !== null &&
                item.master_code === highlightMasterCode;

              return (
                <article
                  key={`${item.master_code}-${item.detail_code}-${item.departure_date}`}
                  className={`rounded-xl border p-4 transition ${
                    isHighlighted
                      ? "border-blue-500 bg-blue-50/40 ring-1 ring-blue-500/30"
                      : isLowest
                        ? "border-emerald-400 bg-emerald-50/30"
                        : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {getMasterAlias(item.master_code) && (
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-bold text-white">
                            {getMasterAlias(item.master_code)}
                          </span>
                        )}
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {item.master_code}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusStyle.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${statusStyle.dotClass}`}
                          />
                          {item.booking_status}
                        </span>
                        {isLowest && (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            당일 최저가
                          </span>
                        )}
                        {isHighlighted && (
                          <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            선택 상품
                          </span>
                        )}
                      </div>
                      <h4 className="mt-1.5 text-sm font-bold leading-snug text-slate-900">
                        {item.masterTitle}
                      </h4>
                    </div>

                    <div className="text-right">
                      <p className="font-mono text-lg font-extrabold text-slate-900">
                        {formatPrice(item.price)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.duration}
                      </p>
                    </div>
                  </div>

                  <dl className="mt-3 grid grid-cols-1 gap-1.5 rounded-lg bg-slate-50 p-2.5 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-[11px] text-slate-400">세부코드</dt>
                      <dd className="font-mono font-medium text-slate-700">
                        {item.detail_code}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">항공편</dt>
                      <dd className="font-medium text-slate-700">
                        {item.flight_info ?? "항공편 정보 없음"}
                      </dd>
                    </div>
                  </dl>

                  {item.masterTags.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {item.masterTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {item.product_url && (
                    <div className="mt-3 flex justify-end border-t border-slate-100 pt-2.5">
                      <a
                        href={item.product_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-500 hover:text-blue-700"
                      >
                        하나투어 상품 보기 ↗
                      </a>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
