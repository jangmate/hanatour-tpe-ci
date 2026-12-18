import type {
  CollectLog,
  CollectLogInsert,
  DailyPackage,
  DailyPackageInsert,
  MasterProduct,
  MasterProductInsert,
} from "../types";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      master_products: {
        Row: MasterProduct;
        Insert: MasterProductInsert;
        Update: Partial<MasterProductInsert>;
        Relationships: [];
      };
      daily_packages: {
        Row: DailyPackage;
        Insert: DailyPackageInsert;
        Update: Partial<DailyPackageInsert>;
        Relationships: [
          {
            foreignKeyName: "daily_packages_master_code_fkey";
            columns: ["master_code"];
            isOneToOne: false;
            referencedRelation: "master_products";
            referencedColumns: ["master_code"];
          },
        ];
      };
      collect_logs: {
        Row: CollectLog;
        Insert: CollectLogInsert;
        Update: Partial<CollectLogInsert>;
        Relationships: [
          {
            foreignKeyName: "collect_logs_master_code_fkey";
            columns: ["master_code"];
            isOneToOne: false;
            referencedRelation: "master_products";
            referencedColumns: ["master_code"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
