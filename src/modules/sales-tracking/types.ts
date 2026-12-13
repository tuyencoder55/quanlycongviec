// Kiểu dữ liệu cho module Theo dõi bảng khuôn dao (Nghiệp vụ / Sale)

export interface SalesTrackingRow {
  id: string;
  stt: number;
  order_date: string | null;   // 发出日期 / Ngày gửi đơn
  customer: string;            // 客户 / Khách hàng
  salesperson: string;         // 跟单员 / Nghiệp vụ
  board_code: string;          // 版号 / MS bảng
  board_type: string;          // 新/旧版 (Mới / Cũ)
  note: string;                // 备注 / Ghi chú
  return_time: string;         // 版回厂时间 / Thời gian
  mold_code: string;           // 模号 / MS khuôn
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalesTrackingFormData {
  order_date: string;
  customer: string;
  salesperson: string;
  board_code: string;
  board_type: string;
  note: string;
  return_time: string;
  mold_code: string;
}

export interface SalesImportRow extends SalesTrackingFormData {
  stt?: number;
}

export type ExportSyncStatus = 'not_exported' | 'partial' | 'exported';

export interface SalesExportSyncInfo {
  status: ExportSyncStatus;
  hasBoard: boolean;
  hasMold: boolean;
  boardExported: boolean;
  moldExported: boolean;
  boardExportedDate?: string;
  moldExportedDate?: string;
}

export interface SalesTrackingItem extends SalesTrackingRow {
  sync: SalesExportSyncInfo;
}

export type SalesStatusFilter = 'all' | 'not_exported' | 'partial' | 'exported';

export interface SalesStats {
  total: number;
  exportedCount: number;
  partialCount: number;
  notExportedCount: number;
}
