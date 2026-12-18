import {
  DEFAULT_SEARCH_CONDITIONS,
  PRODUCT_PAIRS,
  type ProductPairConfig,
} from "@/lib/constants";
import type {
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

const MODETOUR_MODE_HEADER_URL =
  "https://www.modetour.com/api/website/mode-header?domain=https%3A%2F%2Fwww.modetour.com%2F&deviceType=DVTPC";
const MODETOUR_DEPARTURES_URL =
  "https://b2c-api.modetour.com/Package/GetOtherDepartureDates";

const MODETOUR_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

interface ModeHeaderResponse {
  isOK?: boolean;
  result?: {
    webSiteNo?: number | string;
    companyNo?: number | string;
    deviceType?: string;
    apiKey?: string;
  };
}

interface ModetourDepartureRaw {
  pId?: number | string | null;
  minPrice?: number | string | null;
  departureDate?: string | null;
}

interface ModetourDeparturesResponse {
  isOK?: boolean;
  result?: ModetourDepartureRaw[];
  errorMessages?: Array<{ errorMessage?: string }>;
}

function findPairByModetourCode(
  masterCode: string,
): ProductPairConfig | undefined {
  return PRODUCT_PAIRS.find((p) => p.modetourMasterCode === masterCode);
}

function parsePrice(value: number | string | null | undefined): number | null {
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

/**
 * 모두투어 게이트웨이 API 어댑터.
 * - www.modetour.com/api/website/mode-header 에서 Base64 API 헤더(ModeWebApiReqHeader)를 1회 발급
 * - b2c-api.modetour.com/Package/GetOtherDepartureDates 에서 월별 출발일·상품가 조회
 */
export class LiveModetourAdapter implements HanatourAdapter {
  readonly mode: AdapterMode = "live";
  private cachedHeaderToken: string | null = null;

  private async ensureModeWebApiReqHeader(): Promise<string> {
    if (this.cachedHeaderToken) {
      return this.cachedHeaderToken;
    }

    const json = await safeFetchJson<ModeHeaderResponse>(
      MODETOUR_MODE_HEADER_URL,
      {
        method: "GET",
        headers: {
          accept: "application/json, text/plain, */*",
          referer: "https://www.modetour.com/",
          "user-agent": MODETOUR_USER_AGENT,
        },
      },
    );

    if (!json?.isOK || !json.result?.apiKey) {
      throw new CircuitBreakerError(
        "INVALID_JSON",
        "모두투어 API 헤더(mode-header) 발급에 실패하여 수집을 중단했습니다.",
        { url: MODETOUR_MODE_HEADER_URL },
      );
    }

    const payload = {
      WebSiteNo: json.result.webSiteNo,
      CompanyNo: json.result.companyNo,
      DeviceType: json.result.deviceType || "DVTPC",
      ApiKey: json.result.apiKey,
    };

    const token = Buffer.from(JSON.stringify(payload), "utf8").toString(
      "base64",
    );
    this.cachedHeaderToken = token;
    return token;
  }

  async fetchMasterProducts(
    _params: CollectSearchParams,
  ): Promise<MasterProductInsert[]> {
    void _params;
    const nowIso = new Date().toISOString();

    return PRODUCT_PAIRS.map((pair) => ({
      master_code: pair.modetourMasterCode,
      title: pair.modetourDefaultTitle,
      city_cd: DEFAULT_SEARCH_CONDITIONS.cityCd,
      airline_cd: DEFAULT_SEARCH_CONDITIONS.depAirCds,
      min_price: null,
      rating: pair.modetourRating,
      tags: ["모두투어", pair.tier, pair.modetourProductCode2],
      updated_at: nowIso,
    }));
  }

  async fetchDailyPackages(
    params: CollectMasterPackagesParams,
  ): Promise<DailyPackageInsert[]> {
    const pair = findPairByModetourCode(params.masterCode);
    if (!pair) {
      throw new CircuitBreakerError(
        "INVALID_JSON",
        `모두투어 매핑 정보에 없는 대표상품 코드(${params.masterCode})입니다.`,
      );
    }

    const reqHeader = await this.ensureModeWebApiReqHeader();
    const query = new URLSearchParams({
      productNo: pair.modetourProductNo,
      searchFrom: params.startDate,
      searchTo: params.endDate,
    });
    const url = `${MODETOUR_DEPARTURES_URL}?${query.toString()}`;

    const json = await safeFetchJson<ModetourDeparturesResponse>(url, {
      method: "GET",
      headers: {
        accept: "application/json, text/plain, */*",
        origin: "https://www.modetour.com",
        referer: "https://www.modetour.com/",
        "user-agent": MODETOUR_USER_AGENT,
        ModeWebApiReqHeader: reqHeader,
      },
    });

    if (!json?.isOK || !Array.isArray(json.result)) {
      const errMsg =
        json?.errorMessages?.[0]?.errorMessage ??
        "모두투어 출발일 조회 응답 형식이 올바르지 않습니다.";
      throw new CircuitBreakerError("INVALID_JSON", errMsg, { url });
    }

    const nowIso = new Date().toISOString();
    const dedupMap = new Map<string, DailyPackageInsert>();

    for (const item of json.result) {
      const pId =
        item.pId !== null && item.pId !== undefined
          ? String(item.pId).trim()
          : "";
      const departureDate = item.departureDate?.trim() ?? "";
      const price = parsePrice(item.minPrice);

      if (
        !pId ||
        !/^\d{4}-\d{2}-\d{2}$/.test(departureDate) ||
        price === null
      ) {
        continue;
      }

      const uniqueKey = `${pair.modetourMasterCode}__${pId}__${departureDate}`;
      dedupMap.set(uniqueKey, {
        master_code: pair.modetourMasterCode,
        detail_code: pId,
        departure_date: departureDate,
        duration: pair.modetourDuration,
        price,
        booking_status: "예약가능",
        flight_info: `중화항공(CI) · 모두투어 (${pair.modetourProductCode2})`,
        product_url: `https://www.modetour.com/package/${encodeURIComponent(pId)}?sno=${pair.modetourSno}&ANO=${pair.modetourAno}`,
        updated_at: nowIso,
      });
    }

    return Array.from(dedupMap.values());
  }
}
