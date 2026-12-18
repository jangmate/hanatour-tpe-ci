import { buildComparisonIndex, buildComparisonKey } from "./comparison";
import type { EnrichedDailyPackage } from "./filters";
import { getMasterAlias, getProviderLabel } from "./format";

export function escapeCsvCell(
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined) {
    return "";
  }
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const CSV_HEADERS = [
  "출발일",
  "요일",
  "구분",
  "여행사",
  "상품가(원)",
  "상대사최저가(원)",
  "차액(모두-하나)",
  "저렴한곳",
  "예약상태",
  "대표상품코드",
  "대표상품명",
  "세부상품코드",
  "일정",
  "항공편",
  "상품URL",
  "갱신시각",
];

export function buildPackagesCsv(rows: EnrichedDailyPackage[]): string {
  const lines: string[] = [CSV_HEADERS.map(escapeCsvCell).join(",")];
  const compMap = buildComparisonIndex(rows);

  for (const row of rows) {
    const comp = row.tier
      ? compMap.get(buildComparisonKey(row.departure_date, row.tier))
      : undefined;

    const counterpartPrice =
      row.provider === "modetour"
        ? (comp?.hanaMinPrice ?? "")
        : (comp?.modeMinPrice ?? "");

    const diffValue = comp?.diff ?? "";
    const winnerLabel =
      comp?.winner === "modetour"
        ? "모두투어(우리)"
        : comp?.winner === "hanatour"
          ? "하나투어"
          : comp?.winner === "equal"
            ? "동일가"
            : comp?.winner === "modetour-only"
              ? "모두단독"
              : comp?.winner === "hanatour-only"
                ? "하나단독"
                : "";

    lines.push(
      [
        row.departure_date,
        row.weekdayLabel,
        getMasterAlias(row.master_code) ?? "",
        getProviderLabel(row.provider),
        row.price,
        counterpartPrice,
        diffValue,
        winnerLabel,
        row.booking_status,
        row.master_code,
        row.masterTitle,
        row.detail_code,
        row.duration,
        row.flight_info ?? "",
        row.product_url ?? "",
        row.updated_at,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  return `\uFEFF${lines.join("\r\n")}`;
}

export function downloadPackagesCsv(
  rows: EnrichedDailyPackage[],
  filename?: string,
): void {
  const csvContent = buildPackagesCsv(rows);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const resolvedName =
    filename ?? `hanatour-vs-modetour-tpe-ci-${dateStamp}.csv`;

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = resolvedName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
