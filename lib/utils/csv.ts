import type { EnrichedDailyPackage } from "./filters";
import { getMasterAlias } from "./format";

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
  "대표상품코드",
  "대표상품명",
  "세부상품코드",
  "일정",
  "상품가(원)",
  "예약상태",
  "항공편",
  "상품URL",
  "갱신시각",
];

export function buildPackagesCsv(rows: EnrichedDailyPackage[]): string {
  const lines: string[] = [CSV_HEADERS.map(escapeCsvCell).join(",")];

  for (const row of rows) {
    lines.push(
      [
        row.departure_date,
        row.weekdayLabel,
        getMasterAlias(row.master_code) ?? "",
        row.master_code,
        row.masterTitle,
        row.detail_code,
        row.duration,
        row.price,
        row.booking_status,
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
    filename ?? `hanatour-tpe-ci-packages-${dateStamp}.csv`;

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
