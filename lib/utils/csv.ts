import type { CompetitorCode } from "../constants";
import { buildComparisonIndex, buildComparisonKey } from "./comparison";
import type { EnrichedDailyPackage } from "./filters";
import {
  getCompetitorMeta,
  getMasterAlias,
  getProviderLabel,
} from "./format";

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

export function buildPackagesCsv(
  rows: EnrichedDailyPackage[],
  competitor: CompetitorCode,
): string {
  const meta = getCompetitorMeta(competitor);
  const headers = [
    "출발일",
    "요일",
    "구분",
    "여행사",
    "상품가(원)",
    "상대사최저가(원)",
    `차액(모두-${meta.shortName})`,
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

  const lines: string[] = [headers.map(escapeCsvCell).join(",")];
  const compMap = buildComparisonIndex(rows, competitor);

  for (const row of rows) {
    if (row.provider !== "modetour" && row.provider !== competitor) {
      continue;
    }

    const comp = row.tier
      ? compMap.get(buildComparisonKey(row.departure_date, row.tier))
      : undefined;

    const counterpartPrice =
      row.provider === "modetour"
        ? (comp?.competitorMinPrice ?? "")
        : (comp?.modeMinPrice ?? "");

    const diffValue = comp?.diff ?? "";
    const winnerLabel =
      comp?.winner === "modetour"
        ? "모두투어(우리)"
        : comp?.winner === "competitor"
          ? meta.name
          : comp?.winner === "equal"
            ? "동일가"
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
  competitor: CompetitorCode,
  filename?: string,
): void {
  const csvContent = buildPackagesCsv(rows, competitor);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const resolvedName =
    filename ?? `modetour-vs-${competitor}-tpe-ci-${dateStamp}.csv`;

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
