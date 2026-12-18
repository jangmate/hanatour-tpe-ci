export type BookingStatus =
  | "출발확정"
  | "예약가능"
  | "예약대기"
  | "마감"
  | (string & {});

export type CollectLogStatus = "success" | "blocked" | "error";

export type TargetMonth =
  | "202701"
  | "202702"
  | "202703"
  | "202704"
  | "202705"
  | "202706";

export type MasterProduct = {
  master_code: string;
  title: string;
  city_cd: string;
  airline_cd: string;
  min_price: number | null;
  rating: number | null;
  tags: string[];
  updated_at: string;
};

export type MasterProductInsert = {
  master_code: string;
  title: string;
  city_cd?: string;
  airline_cd?: string;
  min_price?: number | null;
  rating?: number | null;
  tags?: string[];
  updated_at?: string;
};

export type DailyPackage = {
  id: number;
  master_code: string;
  detail_code: string;
  departure_date: string;
  duration: string;
  price: number;
  booking_status: BookingStatus;
  flight_info: string | null;
  product_url: string | null;
  updated_at: string;
};

export type DailyPackageInsert = {
  id?: number;
  master_code: string;
  detail_code: string;
  departure_date: string;
  duration: string;
  price: number;
  booking_status: BookingStatus;
  flight_info?: string | null;
  product_url?: string | null;
  updated_at?: string;
};

export type CollectLog = {
  id: number;
  target_month: string;
  master_code: string | null;
  status: CollectLogStatus;
  fetched_count: number;
  message: string | null;
  created_at: string;
};

export type CollectLogInsert = {
  id?: number;
  target_month: string;
  master_code?: string | null;
  status: CollectLogStatus;
  fetched_count?: number;
  message?: string | null;
  created_at?: string;
};
