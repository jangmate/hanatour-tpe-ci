import {
  DEFAULT_SEARCH_CONDITIONS,
  HANATOUR_MASTER_CODES,
} from "@/lib/constants";
import { generateMockDataset } from "@/lib/mockData";
import type {
  DailyPackageInsert,
  MasterProductInsert,
  TargetMonth,
} from "@/lib/types";
import { CircuitBreakerError, safeFetchJson, waitJitterDelay } from "./safety";

export type AdapterMode = "mock" | "live";

export interface CollectSearchParams {
  targetMonth: TargetMonth;
  startDate: string;
  endDate: string;
}

export interface CollectMasterPackagesParams extends CollectSearchParams {
  masterCode: string;
}

export interface HanatourAdapter {
  readonly mode: AdapterMode;
  fetchMasterProducts(
    params: CollectSearchParams,
  ): Promise<MasterProductInsert[]>;
  fetchDailyPackages(
    params: CollectMasterPackagesParams,
  ): Promise<DailyPackageInsert[]>;
}

const HANATOUR_PAGE_URL = "https://m.hanatour.com/dcr/package/major-products";
const HANATOUR_MAJOR_PRODUCTS_URL =
  "https://gw.hanatour.com/front/package/major-products";
const HANATOUR_DETAIL_PRODUCTS_URL =
  "https://gw.hanatour.com/front/package/products";

const HANATOUR_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const MAX_PAGES_PER_QUERY = 5;

interface HanatourTagItem {
  value?: string | null;
}

interface HanatourMajorProductRaw {
  rprsProdCd?: string | null;
  rprsProdNm?: string | null;
  minAdtAmt?: string | number | null;
  prodExgdAvrgScr?: number | null;
  rppdTagLstCont?: string | null;
  sticker?: HanatourTagItem[] | null;
  badge?: HanatourTagItem[] | null;
}

interface HanatourDetailProductRaw {
  rprsProdCd?: string | null;
  saleProdCd?: string | null;
  depAirCd?: string | null;
  depAirNm?: string | null;
  remaSeatCnt?: number | null;
  trvlDayCnt?: number | null;
  trvlNgtCnt?: number | null;
  depDay?: string | null;
  depTm?: string | null;
  arrTm?: string | null;
  nrmlAmt?: string | number | null;
  adtAmt?: string | number | null;
  reserveStatus?: string | null;
}

interface HanatourGatewayResponse<TProduct> {
  data?: {
    dcrError?: boolean;
    code?: string;
    message?: string;
    totalCount?: number;
    products?: TProduct[];
    pagination?: {
      page?: number;
      perPage?: number;
      totalPage?: number;
    };
  };
}

function getTargetAirlines(): string {
  return (
    process.env.HANATOUR_DEP_AIR_CDS?.trim() ||
    DEFAULT_SEARCH_CONDITIONS.depAirCds
  );
}

function parsePositiveInt(value: string | number | null | undefined): number | null {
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

function extractMasterTags(raw: HanatourMajorProductRaw): string[] {
  const tags: string[] = [];
  const seen = new Set<string>();

  const pushTag = (value: string | null | undefined) => {
    const trimmed = value?.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    tags.push(trimmed);
  };

  if (raw.rppdTagLstCont) {
    for (const part of raw.rppdTagLstCont.split(",")) {
      pushTag(part);
    }
  }
  for (const item of raw.sticker ?? []) {
    pushTag(item?.value);
  }
  for (const item of raw.badge ?? []) {
    pushTag(item?.value);
  }

  return tags;
}

function buildFlightInfo(raw: HanatourDetailProductRaw): string | null {
  const parts: string[] = [];
  const airLabel =
    raw.depAirNm && raw.depAirCd
      ? `${raw.depAirNm}(${raw.depAirCd})`
      : raw.depAirNm || raw.depAirCd || "";
  if (airLabel) {
    parts.push(airLabel);
  }

  const depTime = formatCompactTime(raw.depTm);
  const arrTime = formatCompactTime(raw.arrTm);
  if (depTime && arrTime) {
    parts.push(`${depTime} 출발 · 귀국 ${arrTime}`);
  } else if (depTime) {
    parts.push(`${depTime} 출발`);
  }

  if (typeof raw.remaSeatCnt === "number" && Number.isFinite(raw.remaSeatCnt)) {
    parts.push(`잔여 ${raw.remaSeatCnt}석`);
  }

  return parts.length > 0 ? parts.join(" · ") : null;
}

function buildDuration(raw: HanatourDetailProductRaw): string {
  if (
    typeof raw.trvlNgtCnt === "number" &&
    typeof raw.trvlDayCnt === "number"
  ) {
    return `${raw.trvlNgtCnt}박${raw.trvlDayCnt}일`;
  }
  if (typeof raw.trvlDayCnt === "number") {
    return `${raw.trvlDayCnt}일`;
  }
  return "일정 미정";
}

function extractCookieHeader(headers: Headers): string {
  const rawSetCookies =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : (headers.get("set-cookie")?.split(/,(?=[^;]+?=)/) ?? []);

  const pairs: string[] = [];
  for (const entry of rawSetCookies) {
    const nameValue = entry.split(";")[0]?.trim();
    if (!nameValue) continue;
    const eqIndex = nameValue.indexOf("=");
    if (eqIndex <= 0) continue;
    const value = nameValue.slice(eqIndex + 1).trim();
    if (!value) continue;
    pairs.push(nameValue);
  }

  return pairs.join("; ");
}

/**
 * Step 1~3 파이프라인 검증용 Mock 어댑터.
 */
export class MockHanatourAdapter implements HanatourAdapter {
  readonly mode: AdapterMode = "mock";

  async fetchMasterProducts(
    params: CollectSearchParams,
  ): Promise<MasterProductInsert[]> {
    const now = new Date();
    const dataset = generateMockDataset(now);
    const monthPrefix = `${params.targetMonth.slice(0, 4)}-${params.targetMonth.slice(4, 6)}`;

    const monthPackages = dataset.dailyPackages.filter((pkg) =>
      pkg.departure_date.startsWith(monthPrefix),
    );

    return dataset.masterProducts.map((master) => {
      const related = monthPackages.filter(
        (pkg) => pkg.master_code === master.master_code,
      );
      const open = related.filter((pkg) => !pkg.booking_status.includes("마감"));
      const pool = open.length > 0 ? open : related;
      const monthMinPrice =
        pool.length > 0
          ? Math.min(...pool.map((pkg) => pkg.price))
          : master.min_price;

      return {
        ...master,
        min_price: monthMinPrice,
        updated_at: now.toISOString(),
      };
    });
  }

  async fetchDailyPackages(
    params: CollectMasterPackagesParams,
  ): Promise<DailyPackageInsert[]> {
    const now = new Date();
    const dataset = generateMockDataset(now);
    const monthPrefix = `${params.targetMonth.slice(0, 4)}-${params.targetMonth.slice(4, 6)}`;

    return dataset.dailyPackages
      .filter(
        (pkg) =>
          pkg.master_code === params.masterCode &&
          pkg.departure_date.startsWith(monthPrefix),
      )
      .map((pkg) => ({
        ...pkg,
        updated_at: now.toISOString(),
      }));
  }
}

/**
 * Step 4: 실제 하나투어 모바일 게이트웨이 API 어댑터.
 * - 익명 게스트 세션 쿠키를 m.hanatour.com 페이지에서 1회 발급받은 뒤 gw.hanatour.com 호출
 * - safeFetchJson을 통해 403/429/비정상 응답 시 즉시 CircuitBreakerError로 중단
 */
export class LiveHanatourAdapter implements HanatourAdapter {
  readonly mode: AdapterMode = "live";
  private cachedCookieHeader: string | null = null;

  private async ensureAnonymousCookie(): Promise<string> {
    if (this.cachedCookieHeader) {
      return this.cachedCookieHeader;
    }

    let response: Response;
    try {
      response = await fetch(HANATOUR_PAGE_URL, {
        headers: {
          "user-agent": HANATOUR_USER_AGENT,
          "accept-language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
        },
        cache: "no-store",
      });
    } catch (error: unknown) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new CircuitBreakerError(
        "NETWORK_ERROR",
        `하나투어 세션 페이지 연결 실패로 수집을 중단했습니다 (${detail})`,
        { url: HANATOUR_PAGE_URL },
      );
    }

    if (response.status === 403) {
      throw new CircuitBreakerError(
        "HTTP_403",
        "하나투어 세션 발급 단계에서 HTTP 403 차단이 감지되어 즉시 중단했습니다.",
        { statusCode: 403, url: HANATOUR_PAGE_URL },
      );
    }

    if (response.status === 429) {
      throw new CircuitBreakerError(
        "HTTP_429",
        "하나투어 세션 발급 단계에서 HTTP 429 요청 제한이 감지되어 즉시 중단했습니다.",
        { statusCode: 429, url: HANATOUR_PAGE_URL },
      );
    }

    if (!response.ok) {
      throw new CircuitBreakerError(
        "HTTP_ERROR",
        `하나투어 세션 페이지 응답 오류(HTTP ${response.status})로 중단했습니다.`,
        { statusCode: response.status, url: HANATOUR_PAGE_URL },
      );
    }

    const cookieHeader = extractCookieHeader(response.headers);
    if (!cookieHeader) {
      throw new CircuitBreakerError(
        "HTTP_ERROR",
        "하나투어 익명 세션 쿠키를 발급받지 못했습니다.",
        { statusCode: response.status, url: HANATOUR_PAGE_URL },
      );
    }

    this.cachedCookieHeader = cookieHeader;
    return cookieHeader;
  }

  private buildGatewayHeaders(cookieHeader: string): Record<string, string> {
    return {
      accept: "application/json, text/plain, */*",
      "accept-language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
      "content-type": "application/json",
      cookie: cookieHeader,
      "hnt-user-id": "anonymous",
      origin: "https://m.hanatour.com",
      prgmid: "/dcr/package/major-products",
      referer: "https://m.hanatour.com/",
      "user-agent": HANATOUR_USER_AGENT,
    };
  }

  private buildBasePayload(params: CollectSearchParams) {
    const depAirCds = getTargetAirlines();
    return {
      os: "mweb",
      domain: "m.hanatour.com",
      appVersion: "",
      ptnCd: "",
      isCobrand: "N",
      resPathCd: "DCM",
      paymentTypeYn: "Y",
      pkgServiceCd: DEFAULT_SEARCH_CONDITIONS.pkgServiceCd,
      cityCd: DEFAULT_SEARCH_CONDITIONS.cityCd,
      cityNm: DEFAULT_SEARCH_CONDITIONS.cityNm,
      cntryCd: DEFAULT_SEARCH_CONDITIONS.cntryCd,
      depCityCd: DEFAULT_SEARCH_CONDITIONS.depCityCd,
      strtDepDay: params.startDate.replace(/-/g, ""),
      endDepDay: params.endDate.replace(/-/g, ""),
      sort: DEFAULT_SEARCH_CONDITIONS.sort,
      pkgRppdDvCds: DEFAULT_SEARCH_CONDITIONS.pkgRppdDvCds,
      depAirCds,
      peopleCnt: 1,
    };
  }

  private validateGatewayResponse<T>(
    json: HanatourGatewayResponse<T>,
    url: string,
  ): NonNullable<HanatourGatewayResponse<T>["data"]> {
    if (!json || typeof json !== "object" || !json.data) {
      throw new CircuitBreakerError(
        "INVALID_JSON",
        "하나투어 게이트웨이 응답에 data 필드가 없어 수집을 중단했습니다.",
        { url },
      );
    }

    if (json.data.dcrError) {
      const code = json.data.code ?? "DCR_ERROR";
      const msg = json.data.message ?? "게이트웨이 오류";
      throw new CircuitBreakerError(
        "INVALID_JSON",
        `하나투어 게이트웨이 오류(${code}: ${msg})가 반환되어 즉시 중단했습니다.`,
        { url },
      );
    }

    if (!Array.isArray(json.data.products)) {
      throw new CircuitBreakerError(
        "INVALID_JSON",
        "하나투어 게이트웨이 응답에 products 배열이 없어 수집을 중단했습니다.",
        { url },
      );
    }

    return json.data;
  }

  async fetchMasterProducts(
    params: CollectSearchParams,
  ): Promise<MasterProductInsert[]> {
    const cookieHeader = await this.ensureAnonymousCookie();
    const headers = this.buildGatewayHeaders(cookieHeader);
    const depAirCds = getTargetAirlines();
    const nowIso = new Date().toISOString();

    const masterMap = new Map<string, MasterProductInsert>();

    for (let page = 1; page <= MAX_PAGES_PER_QUERY; page += 1) {
      if (page > 1) {
        await waitJitterDelay();
      }

      const json = await safeFetchJson<
        HanatourGatewayResponse<HanatourMajorProductRaw>
      >(HANATOUR_MAJOR_PRODUCTS_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...this.buildBasePayload(params),
          page,
          pageSize: 50,
        }),
      });

      const data = this.validateGatewayResponse(
        json,
        HANATOUR_MAJOR_PRODUCTS_URL,
      );

      for (const item of data.products ?? []) {
        const masterCode = item.rprsProdCd?.trim();
        const title = item.rprsProdNm?.trim();
        if (
          !masterCode ||
          !title ||
          !HANATOUR_MASTER_CODES.includes(masterCode)
        ) {
          continue;
        }

        const rating =
          typeof item.prodExgdAvrgScr === "number" &&
          Number.isFinite(item.prodExgdAvrgScr) &&
          item.prodExgdAvrgScr > 0
            ? item.prodExgdAvrgScr
            : null;

        masterMap.set(masterCode, {
          master_code: masterCode,
          title,
          city_cd: DEFAULT_SEARCH_CONDITIONS.cityCd,
          airline_cd: depAirCds,
          min_price: parsePositiveInt(item.minAdtAmt),
          rating,
          tags: extractMasterTags(item),
          updated_at: nowIso,
        });
      }

      const totalPage = data.pagination?.totalPage ?? 1;
      if (page >= totalPage || (data.products?.length ?? 0) === 0) {
        break;
      }
    }

    return Array.from(masterMap.values());
  }

  async fetchDailyPackages(
    params: CollectMasterPackagesParams,
  ): Promise<DailyPackageInsert[]> {
    const cookieHeader = await this.ensureAnonymousCookie();
    const headers = this.buildGatewayHeaders(cookieHeader);
    const nowIso = new Date().toISOString();

    const dedupMap = new Map<string, DailyPackageInsert>();

    for (let page = 1; page <= MAX_PAGES_PER_QUERY; page += 1) {
      if (page > 1) {
        await waitJitterDelay();
      }

      const json = await safeFetchJson<
        HanatourGatewayResponse<HanatourDetailProductRaw>
      >(HANATOUR_DETAIL_PRODUCTS_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...this.buildBasePayload(params),
          trvlDayCnt: "",
          selectedRprsProd: params.masterCode,
          popup: "Y",
          rprsProdCds: params.masterCode,
          page,
          pageSize: 100,
        }),
      });

      const data = this.validateGatewayResponse(
        json,
        HANATOUR_DETAIL_PRODUCTS_URL,
      );

      for (const item of data.products ?? []) {
        const masterCode = item.rprsProdCd?.trim() || params.masterCode;
        const detailCode = item.saleProdCd?.trim();
        const departureDate = formatCompactDate(item.depDay);
        const price =
          parsePositiveInt(item.adtAmt) ?? parsePositiveInt(item.nrmlAmt);

        if (!detailCode || !departureDate || price === null) {
          continue;
        }

        const uniqueKey = `${masterCode}__${detailCode}__${departureDate}`;
        dedupMap.set(uniqueKey, {
          master_code: masterCode,
          detail_code: detailCode,
          departure_date: departureDate,
          duration: buildDuration(item),
          price,
          booking_status: item.reserveStatus?.trim() || "예약가능",
          flight_info: buildFlightInfo(item),
          product_url: `https://www.hanatour.com/trp/pkg/CHPC0PKG0200M200?pkgCd=${encodeURIComponent(detailCode)}`,
          updated_at: nowIso,
        });
      }

      const totalPage = data.pagination?.totalPage ?? 1;
      if (page >= totalPage || (data.products?.length ?? 0) === 0) {
        break;
      }
    }

    return Array.from(dedupMap.values());
  }
}

export function resolveAdapterMode(override?: string): AdapterMode {
  const raw = (override ?? process.env.HANATOUR_ADAPTER_MODE ?? "mock")
    .trim()
    .toLowerCase();
  if (raw === "live") {
    return "live";
  }
  return "mock";
}

export function createHanatourAdapter(
  overrideMode?: AdapterMode,
): HanatourAdapter {
  const mode = resolveAdapterMode(overrideMode);
  if (mode === "live") {
    return new LiveHanatourAdapter();
  }
  return new MockHanatourAdapter();
}
