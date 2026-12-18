import { TARGET_MONTHS } from "./constants";
import type {
  BookingStatus,
  CollectLogInsert,
  DailyPackageInsert,
  MasterProductInsert,
  TargetMonth,
} from "./types";

interface MasterTemplate {
  master_code: string;
  title: string;
  duration: string;
  basePrice: number;
  rating: number;
  tags: string[];
  flightPattern: string[];
  departureDaysOfMonth: number[];
}

const MASTER_TEMPLATES: readonly MasterTemplate[] = [
  {
    master_code: "ATP200-CI01",
    title: "[중화항공] 타이베이/예스폭진지 4일 #지우펀야경 #101전망대 #노쇼핑",
    duration: "3박4일",
    basePrice: 699000,
    rating: 4.8,
    tags: ["지우펀야경", "101전망대", "노쇼핑", "시내호텔"],
    flightPattern: [
      "CI161 인천 12:35 → 타이베이 14:25",
      "CI261 김포 13:45 → 송산 15:25",
    ],
    departureDaysOfMonth: [2, 5, 7, 9, 12, 14, 16, 19, 21, 23, 26, 28],
  },
  {
    master_code: "ATP200-CI02",
    title: "[중화항공] 타이베이/화련 태로각 협곡 4일 #특급호텔 #기차탑승",
    duration: "3박4일",
    basePrice: 779000,
    rating: 4.7,
    tags: ["특급호텔", "화련기차", "태로각협곡", "전일정식사"],
    flightPattern: [
      "CI161 인천 12:35 → 타이베이 14:25",
      "CI165 인천 09:05 → 타이베이 10:50",
    ],
    departureDaysOfMonth: [1, 4, 6, 8, 11, 15, 18, 20, 22, 25, 27],
  },
  {
    master_code: "ATP200-CI03",
    title: "[중화항공] 타이베이/단수이/베이터우 온천 4일 #5성급 #반일가족자유",
    duration: "3박4일",
    basePrice: 849000,
    rating: 4.9,
    tags: ["5성급호텔", "베이터우온천", "반일가족자유", "노옵션"],
    flightPattern: [
      "CI261 김포 13:45 → 송산 15:25",
      "CI161 인천 12:35 → 타이베이 14:25",
    ],
    departureDaysOfMonth: [3, 6, 9, 13, 16, 17, 20, 23, 24, 27, 28],
  },
  {
    master_code: "ATP200-CI04",
    title: "[중화항공] 타이베이/타이중/일월담 일주 5일 #미식투어 #노옵션",
    duration: "4박5일",
    basePrice: 919000,
    rating: 4.6,
    tags: ["일월담유람선", "미식투어", "노옵션", "대만일주"],
    flightPattern: [
      "CI165 인천 09:05 → 타이베이 10:50",
      "CI163 인천 20:45 → 타이베이 22:35",
    ],
    departureDaysOfMonth: [2, 5, 8, 10, 14, 17, 21, 24, 26, 28],
  },
  {
    master_code: "ATP200-CI05",
    title: "[중화항공] 타이베이 핵심 실속 4일 #가성비 #야시장투어",
    duration: "3박4일",
    basePrice: 589000,
    rating: 4.5,
    tags: ["가성비", "스린야시장", "예류지질공원", "직항"],
    flightPattern: [
      "CI163 인천 20:45 → 타이베이 22:35",
      "CI161 인천 12:35 → 타이베이 14:25",
    ],
    departureDaysOfMonth: [1, 3, 5, 7, 10, 12, 14, 16, 19, 21, 23, 25, 27],
  },
];

export interface MockDataset {
  masterProducts: MasterProductInsert[];
  dailyPackages: DailyPackageInsert[];
  collectLogs: CollectLogInsert[];
}

function deterministicHash(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isPeakDate(year: number, month: number, day: number): boolean {
  // 2027년 2월 설 연휴 기간(2/5~2/10) 및 5월 황금연휴(5/1~5/5, 5/13~5/16)
  if (year === 2027 && month === 2 && day >= 5 && day <= 10) {
    return true;
  }
  if (
    year === 2027 &&
    month === 5 &&
    ((day >= 1 && day <= 5) || (day >= 13 && day <= 16))
  ) {
    return true;
  }
  return false;
}

function getMonthSeasonMultiplier(month: number): number {
  switch (month) {
    case 1:
      return 1.04;
    case 2:
      return 1.1;
    case 3:
      return 0.96;
    case 4:
      return 1.0;
    case 5:
      return 1.08;
    case 6:
      return 0.95;
    default:
      return 1.0;
  }
}

function pickBookingStatus(
  hash: number,
  month: number,
  isPeak: boolean,
): BookingStatus {
  const bucket = hash % 100;
  if (isPeak) {
    if (bucket < 28) return "출발확정";
    if (bucket < 52) return "예약가능";
    if (bucket < 78) return "예약대기";
    return "마감";
  }

  // 가까운 월(1~2월)은 출발확정/마감 비중이 높고, 5~6월은 예약가능 비중이 높음
  if (month <= 2) {
    if (bucket < 42) return "출발확정";
    if (bucket < 74) return "예약가능";
    if (bucket < 88) return "예약대기";
    return "마감";
  }

  if (bucket < 30) return "출발확정";
  if (bucket < 80) return "예약가능";
  if (bucket < 93) return "예약대기";
  return "마감";
}

function roundToTenThousand(amount: number): number {
  return Math.round(amount / 10000) * 10000 - 1000;
}

export const INITIAL_SEED_LOG_MESSAGE = "[MOCK] 초기 시드 데이터 적재";

const LOG_OFFSETS_MINUTES: Record<TargetMonth, number> = {
  "202701": 25,
  "202702": 180,
  "202703": 60 * 24,
  "202704": 60 * 48,
  "202705": 60 * 72,
  "202706": 60 * 120,
};

export function generateMockDataset(now: Date = new Date()): MockDataset {
  const dailyPackages: DailyPackageInsert[] = [];
  const monthCounts = new Map<TargetMonth, number>();
  const nowIso = now.toISOString();

  for (const monthMeta of TARGET_MONTHS) {
    monthCounts.set(monthMeta.code, 0);
    const maxDays = getDaysInMonth(monthMeta.year, monthMeta.month);
    const seasonMultiplier = getMonthSeasonMultiplier(monthMeta.month);

    for (const template of MASTER_TEMPLATES) {
      for (const day of template.departureDaysOfMonth) {
        if (day > maxDays) {
          continue;
        }

        const dateStr = `${monthMeta.year}-${pad2(monthMeta.month)}-${pad2(day)}`;
        const compactDate = `${monthMeta.year}${pad2(monthMeta.month)}${pad2(day)}`;
        const dayOfWeek = new Date(
          Date.UTC(monthMeta.year, monthMeta.month - 1, day),
        ).getUTCDay(); // 0=일, 5=금, 6=토

        const seed = `${template.master_code}:${dateStr}`;
        const hash = deterministicHash(seed);
        const peak = isPeakDate(monthMeta.year, monthMeta.month, day);

        const weekendPremium =
          dayOfWeek === 5 || dayOfWeek === 6
            ? 80000
            : dayOfWeek === 0 || dayOfWeek === 4
              ? 30000
              : 0;
        const peakPremium = peak ? 180000 : 0;
        const jitter = ((hash % 7) - 3) * 15000;

        const price = roundToTenThousand(
          template.basePrice * seasonMultiplier +
            weekendPremium +
            peakPremium +
            jitter,
        );

        const bookingStatus = pickBookingStatus(hash, monthMeta.month, peak);
        const flightInfo =
          template.flightPattern[hash % template.flightPattern.length];
        const detailCode = `${template.master_code}-${compactDate}-01`;

        dailyPackages.push({
          master_code: template.master_code,
          detail_code: detailCode,
          departure_date: dateStr,
          duration: template.duration,
          price,
          booking_status: bookingStatus,
          flight_info: flightInfo,
          product_url: `https://www.hanatour.com/trp/pkg/CHPC0PKG0200M200?pkgCd=${detailCode}`,
          updated_at: nowIso,
        });

        monthCounts.set(
          monthMeta.code,
          (monthCounts.get(monthMeta.code) ?? 0) + 1,
        );

        // 금/토 또는 성수기 일부 날짜에는 두 번째 항공편 옵션 추가 (한 날짜에 복수 세부상품 표현)
        if ((dayOfWeek === 5 || dayOfWeek === 6) && hash % 3 === 0) {
          const secondHash = deterministicHash(`${seed}:alt`);
          const altDetailCode = `${template.master_code}-${compactDate}-02`;
          const altFlightInfo =
            template.flightPattern[
              (hash + 1) % template.flightPattern.length
            ];
          const altPrice = roundToTenThousand(price + 40000);
          const altStatus = pickBookingStatus(
            secondHash,
            monthMeta.month,
            peak,
          );

          dailyPackages.push({
            master_code: template.master_code,
            detail_code: altDetailCode,
            departure_date: dateStr,
            duration: template.duration,
            price: altPrice,
            booking_status: altStatus,
            flight_info: altFlightInfo,
            product_url: `https://www.hanatour.com/trp/pkg/CHPC0PKG0200M200?pkgCd=${altDetailCode}`,
            updated_at: nowIso,
          });

          monthCounts.set(
            monthMeta.code,
            (monthCounts.get(monthMeta.code) ?? 0) + 1,
          );
        }
      }
    }
  }

  const masterProducts: MasterProductInsert[] = MASTER_TEMPLATES.map(
    (template) => {
      const related = dailyPackages.filter(
        (pkg) => pkg.master_code === template.master_code,
      );
      const openPackages = related.filter(
        (pkg) => pkg.booking_status !== "마감",
      );
      const pricePool = openPackages.length > 0 ? openPackages : related;
      const minPrice =
        pricePool.length > 0
          ? Math.min(...pricePool.map((pkg) => pkg.price))
          : template.basePrice;

      return {
        master_code: template.master_code,
        title: template.title,
        city_cd: "TPE",
        airline_cd: "CI",
        min_price: minPrice,
        rating: template.rating,
        tags: template.tags,
        updated_at: nowIso,
      };
    },
  );

  const collectLogs: CollectLogInsert[] = TARGET_MONTHS.map((monthMeta) => {
    const offsetMinutes = LOG_OFFSETS_MINUTES[monthMeta.code] ?? 60;
    const createdAt = new Date(
      now.getTime() - offsetMinutes * 60 * 1000,
    ).toISOString();

    return {
      target_month: monthMeta.code,
      master_code: null,
      status: "success",
      fetched_count: monthCounts.get(monthMeta.code) ?? 0,
      message: INITIAL_SEED_LOG_MESSAGE,
      created_at: createdAt,
    };
  });

  return {
    masterProducts,
    dailyPackages,
    collectLogs,
  };
}
