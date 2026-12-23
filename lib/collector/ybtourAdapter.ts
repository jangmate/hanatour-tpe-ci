import {
  DEFAULT_SEARCH_CONDITIONS,
  PRODUCT_PAIRS,
  type ProductPairConfig,
} from "@/lib/constants";
import type {
  BookingStatus,
  DailyPackageInsert,
  MasterProductInsert,
} from "@/lib/types";
import type {
  AdapterMode,
  CollectMasterPackagesParams,
  CollectSearchParams,
  HanatourAdapter,
} from "./hanatourAdapter";
import { CircuitBreakerError, safeFetchJson } from "./safety";

const YBTOUR_BY_GOODS_BASE_URL =
  "https://papi.ybtour.co.kr/pkg/event/by-goods";
const YBTOUR_SITE_ORIGIN = "https://travel.ybtour.co.kr";

const YBTOUR_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

interface YbtourEventItemRaw {
  evCd?: string | null;
  evNm?: string | null;
  outStartDt?: string | null;
  inArriveDt?: string | null;
  outDeprtTm?: string | null;
  inArrvTm?: string | null;
  dayStayInfo?: string | null;
  adtPrice?: number | string | null;
  airTaxAdtPrice?: number | string | null;
  bafAdtPrice?: number | string | null;
  avlilBlockQty?: number | null;
  evProgDivi?: string | null;
  evProgDiviNm?: string | null;
  trCompanyNm?: string | null;
  trCompanySnm?: string | null;
  weblinkurl?: string | null;
}

interface YbtourByGoodsResponse {
  code?: string;
  message?: string;
  body?: YbtourEventItemRaw[] | null;
}

function findPairByYbtourCode(
  masterCode: string,
): ProductPairConfig | undefined {
  return PRODUCT_PAIRS.find((p) => p.ybtourMasterCode === masterCode);
}

function getAllowedAirlines(): string[] {
  const raw =
    process.env.HANATOUR_DEP_AIR_CDS?.trim() ||
    DEFAULT_SEARCH_CONDITIONS.depAirCds;
  return raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

function parsePositiveInt(
  value: number | string | null | undefined,
): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  }
  if (typeof value === "string") {
    const cleaned = value.replace(/[^0-9]/g, "");
    if (!cleaned) return null;
    const parsed = Number.parseInt(cleaned, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function parseNonNegativeInt(
  value: number | string | null | undefined,
): number {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : 0;
  }
  if (typeof value === "string") {
    const cleaned = value.replace(/[^0-9]/g, "");
    if (!cleaned) return 0;
    const parsed = Number.parseInt(cleaned, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }
  return 0;
}

function formatCompactDate(yyyymmdd: string | null | undefined): string | null {
  if (!yyyymmdd) return null;
  const digits = yyyymmdd.replace(/[^0-9]/g, "");
  if (digits.length !== 8) return null;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
}

function formatCompactTime(hhmm: string | null | undefined): string | null {
  if (!hhmm) return null;
  const digits = hhmm.replace(/[^0-9]/g, "");
  if (digits.length !== 4) return null;
  return `${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
}

function mapYbtourBookingStatus(item: YbtourEventItemRaw): BookingStatus {
  const code = item.evProgDivi?.trim() ?? "";
  const label = item.evProgDiviNm?.trim() ?? "";

  if (code === "05" || label.includes("마감")) {
    return "마감";
  }
  if (
    code === "00" ||
    (typeof item.avlilBlockQty === "number" &&
      Number.isFinite(item.avlilBlockQty) &&
      item.avlilBlockQty <= 0)
  ) {
    return "예약대기";
  }
  if (code === "07" || code === "11" || label.includes("출발확정")) {
    return "출발확정";
  }
  return "예약가능";
}

function buildFlightInfo(item: YbtourEventItemRaw): string | null {
  const parts: string[] = [];
  const airCode = item.trCompanySnm?.trim().toUpperCase() || "";
  const airName = item.trCompanyNm?.trim() || "중화항공";
  if (airCode) {
    parts.push(`${airName}(${airCode})`);
  }

  const depTime = formatCompactTime(item.outDeprtTm);
  const arrTime = formatCompactTime(item.inArrvTm);
  if (depTime && arrTime) {
    parts.push(`${depTime} 출발 · 귀국 ${arrTime}`);
  } else if (depTime) {
    parts.push(`${depTime} 출발`);
  }

  if (
    typeof item.avlilBlockQty === "number" &&
    Number.isFinite(item.avlilBlockQty)
  ) {
    parts.push(`잔여 ${item.avlilBlockQty}석`);
  }

  return parts.length > 0 ? parts.join(" · ") : null;
}

function buildProductUrl(
  pair: ProductPairConfig,
  evCd: string,
  weblinkurl: string | null | undefined,
): string {
  const trimmed = weblinkurl?.trim() ?? "";
  if (trimmed.startsWith("/")) {
    return `${YBTOUR_SITE_ORIGIN}${trimmed}`;
  }
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `${YBTOUR_SITE_ORIGIN}/pkg/detail?dspSid=${encodeURIComponent(pair.ybtourDspSid)}&evCd=${encodeURIComponent(evCd)}`;
}

/**
 * 노랑풍선(ybtour) 공개 API 어댑터.
 * - papi.ybtour.co.kr/pkg/event/by-goods/{goodsCd}/{dspSid}/{YYYYMM} 에서 월별 출발일·상품가·예약상태 조회
 * - evCd가 CIP...로 시작하므로 항공사 필터는 반드시 trCompanySnm 기준으로 수행
 */
export class LiveYbtourAdapter implements HanatourAdapter {
  readonly mode: AdapterMode = "live";

  async fetchMasterProducts(
    _params: CollectSearchParams,
  ): Promise<MasterProductInsert[]> {
    void _params;
    const nowIso = new Date().toISOString();

    return PRODUCT_PAIRS.map((pair) => ({
      master_code: pair.ybtourMasterCode,
      title: pair.ybtourDefaultTitle,
      city_cd: DEFAULT_SEARCH_CONDITIONS.cityCd,
      airline_cd: DEFAULT_SEARCH_CONDITIONS.depAirCds,
      min_price: null,
      rating: pair.ybtourRating,
      tags: ["노랑풍선", pair.tier, pair.ybtourGoodsCd],
      updated_at: nowIso,
    }));
  }

  async fetchDailyPackages(
    params: CollectMasterPackagesParams,
  ): Promise<DailyPackageInsert[]> {
    const pair = findPairByYbtourCode(params.masterCode);
    if (!pair) {
      throw new CircuitBreakerError(
        "INVALID_JSON",
        `노랑풍선 매핑 정보에 없는 대표상품 코드(${params.masterCode})입니다.`,
      );
    }

    const url = `${YBTOUR_BY_GOODS_BASE_URL}/${encodeURIComponent(pair.ybtourGoodsCd)}/${encodeURIComponent(pair.ybtourDspSid)}/${encodeURIComponent(params.targetMonth)}`;

    const json = await safeFetchJson<YbtourByGoodsResponse>(url, {
      method: "GET",
      headers: {
        accept: "application/json, text/plain, */*",
        origin: YBTOUR_SITE_ORIGIN,
        referer: `${YBTOUR_SITE_ORIGIN}/`,
        "user-agent": YBTOUR_USER_AGENT,
      },
    });

    if (json?.code === "9991") {
      return [];
    }

    if (json?.code !== "0000" || !Array.isArray(json.body)) {
      throw new CircuitBreakerError(
        "INVALID_JSON",
        json?.message ?? "노랑풍선 출발일 조회 응답 형식이 올바르지 않습니다.",
        { url },
      );
    }

    const allowedAirlines = getAllowedAirlines();
    const nowIso = new Date().toISOString();
    const dedupMap = new Map<string, DailyPackageInsert>();

    for (const item of json.body) {
      const airCode = item.trCompanySnm?.trim().toUpperCase() ?? "";
      if (!airCode || !allowedAirlines.includes(airCode)) {
        continue;
      }

      const evCd = item.evCd?.trim() ?? "";
      const departureDate = formatCompactDate(item.outStartDt);
      if (
        !evCd ||
        !departureDate ||
        departureDate < params.startDate ||
        departureDate > params.endDate
      ) {
        continue;
      }

      const adtPrice = parsePositiveInt(item.adtPrice);
      if (adtPrice === null) {
        continue;
      }
      const airTaxAdtPrice = parseNonNegativeInt(item.airTaxAdtPrice);
      const bafAdtPrice = parseNonNegativeInt(item.bafAdtPrice);
      const price = adtPrice + airTaxAdtPrice + bafAdtPrice;

      const uniqueKey = `${pair.ybtourMasterCode}__${evCd}__${departureDate}`;
      dedupMap.set(uniqueKey, {
        master_code: pair.ybtourMasterCode,
        detail_code: evCd,
        departure_date: departureDate,
        duration: item.dayStayInfo?.trim() || pair.ybtourDuration,
        price,
        booking_status: mapYbtourBookingStatus(item),
        flight_info: buildFlightInfo(item),
        product_url: buildProductUrl(pair, evCd, item.weblinkurl),
        updated_at: nowIso,
      });
    }

    return Array.from(dedupMap.values());
  }
}
