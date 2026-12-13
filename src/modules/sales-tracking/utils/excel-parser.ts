import * as XLSX from 'xlsx';
import type { SalesImportRow, SalesTrackingItem } from '../types';

export type SalesColumnKey =
  | 'stt'
  | 'order_date'
  | 'customer'
  | 'salesperson'
  | 'board_code'
  | 'board_type'
  | 'note'
  | 'return_time'
  | 'mold_code';

export interface ParsedExcelSheet {
  sheetName: string;
  headers: string[];
  rawRows: unknown[][];
  headerRowIndex: number;
  columnMap: Record<SalesColumnKey, number>; // -1 nghĩa là chưa ánh xạ
}

export const SALES_COLUMN_META: Array<{ key: SalesColumnKey; label: string }> = [
  { key: 'stt', label: 'STT (序号)' },
  { key: 'order_date', label: 'Ngày gửi đơn (发出日期)' },
  { key: 'customer', label: 'Khách hàng (客户)' },
  { key: 'salesperson', label: 'Nghiệp vụ (跟单员)' },
  { key: 'board_code', label: 'MS bảng (版号)' },
  { key: 'board_type', label: 'Mới/Cũ (新/旧版)' },
  { key: 'note', label: 'Ghi chú (备注)' },
  { key: 'return_time', label: 'Thời gian (版回厂时间)' },
  { key: 'mold_code', label: 'MS khuôn (模号)' },
];

// Từ khóa tự nhận diện tiêu đề cột tiếng Việt + tiếng Trung
const HEADER_KEYWORDS: Record<SalesColumnKey, string[]> = {
  stt: ['stt', '序号', 'no.', 'số thứ tự'],
  order_date: ['ngày gửi đơn', '发出日期', 'ngày gửi', 'order date', 'ngày đặt'],
  customer: ['khách hàng', '客户', 'customer'],
  salesperson: ['nghiệp vụ', '跟单员', 'sale', 'sales', 'nhân viên'],
  board_code: ['ms bảng', '版号', 'mã bảng', 'board'],
  board_type: ['新/旧', '新/旧版', 'mới/cũ', 'mới cũ', 'loại bảng'],
  note: ['ghi chú', '备注', 'note', 'chú thích'],
  return_time: ['版回厂时间', 'thời gian', '回厂时间', 'ngày về', 'return'],
  mold_code: ['ms khuôn', '模号', 'mã khuôn', 'mold'],
};

function normalizeHeader(cell: unknown): string {
  return String(cell ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Chuyển giá trị ngày trong Excel (serial number hoặc chuỗi) thành chuỗi ngày dễ đọc (YYYY-MM-DD)
 */
export function formatExcelCellDate(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';

  // Trường hợp Date object
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Trường hợp Excel serial number (VD: 45965 -> 2025-11-04)
  if (typeof value === 'number' && value > 20000 && value < 80000) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const y = String(parsed.y);
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  const str = String(value).trim();
  // Chuẩn hóa dạng YYYY/M/D hoặc DD/MM/YYYY
  const ymd = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }

  return str;
}

/**
 * Đọc file Excel (.xlsx, .xls, .csv) và tự động tìm dòng tiêu đề + ánh xạ 9 cột
 */
export async function parseExcelFile(file: File): Promise<ParsedExcelSheet> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('File Excel không có sheet dữ liệu nào.');
  }

  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length === 0) {
    throw new Error('File Excel trống, không có dữ liệu.');
  }

  // Quét 10 dòng đầu tiên để tìm dòng chứa nhiều tiêu đề cột khớp nhất (bỏ qua dòng tiêu đề lớn trên cùng)
  let bestRowIdx = 0;
  let bestScore = -1;
  let bestMap: Record<SalesColumnKey, number> = {
    stt: -1,
    order_date: -1,
    customer: -1,
    salesperson: -1,
    board_code: -1,
    board_type: -1,
    note: -1,
    return_time: -1,
    mold_code: -1,
  };

  const scanLimit = Math.min(10, matrix.length);
  for (let r = 0; r < scanLimit; r++) {
    const row = matrix[r] || [];
    const currentMap: Record<SalesColumnKey, number> = {
      stt: -1,
      order_date: -1,
      customer: -1,
      salesperson: -1,
      board_code: -1,
      board_type: -1,
      note: -1,
      return_time: -1,
      mold_code: -1,
    };
    let score = 0;

    row.forEach((cell, colIdx) => {
      const text = normalizeHeader(cell);
      if (!text) return;

      (Object.keys(HEADER_KEYWORDS) as SalesColumnKey[]).forEach((key) => {
        if (currentMap[key] !== -1) return;
        const matched = HEADER_KEYWORDS[key].some((kw) => text.includes(kw));
        if (matched) {
          currentMap[key] = colIdx;
          score += 1;
        }
      });
    });

    if (score > bestScore) {
      bestScore = score;
      bestRowIdx = r;
      bestMap = currentMap;
    }
  }

  const headerRow = matrix[bestRowIdx] || [];
  const maxCols = Math.max(
    headerRow.length,
    ...matrix.slice(bestRowIdx + 1, bestRowIdx + 20).map((r) => (r ? r.length : 0))
  );

  const headers: string[] = Array.from({ length: maxCols }, (_, idx) => {
    const val = String(headerRow[idx] ?? '').replace(/\s+/g, ' ').trim();
    return val || `Cột ${idx + 1}`;
  });

  // Nếu không tự nhận diện được cột nào, mặc định map theo thứ tự 9 cột của ảnh mẫu
  if (bestScore <= 1 && maxCols >= 5) {
    bestMap = {
      stt: 0,
      order_date: 1,
      customer: 2,
      salesperson: 3,
      board_code: 4,
      board_type: maxCols > 5 ? 5 : -1,
      note: maxCols > 6 ? 6 : -1,
      return_time: maxCols > 7 ? 7 : -1,
      mold_code: maxCols > 8 ? 8 : -1,
    };
  }

  const rawRows = matrix.slice(bestRowIdx + 1);

  return {
    sheetName,
    headers,
    rawRows,
    headerRowIndex: bestRowIdx,
    columnMap: bestMap,
  };
}

/**
 * Chuyển ma trận dòng thô + bản đồ cột thành danh sách SalesImportRow hợp lệ để đẩy lên Supabase
 */
export function buildImportRows(
  rawRows: unknown[][],
  columnMap: Record<SalesColumnKey, number>,
  keepExcelStt: boolean
): SalesImportRow[] {
  const result: SalesImportRow[] = [];

  for (const row of rawRows) {
    if (!row || row.length === 0) continue;

    const getStr = (key: SalesColumnKey) => {
      const idx = columnMap[key];
      if (idx < 0 || idx >= row.length) return '';
      return String(row[idx] ?? '').trim();
    };

    const getDate = (key: SalesColumnKey) => {
      const idx = columnMap[key];
      if (idx < 0 || idx >= row.length) return '';
      return formatExcelCellDate(row[idx]);
    };

    const customer = getStr('customer');
    const salesperson = getStr('salesperson');
    const board_code = getStr('board_code');
    const mold_code = getStr('mold_code');
    const note = getStr('note');
    const order_date = getDate('order_date');
    const board_type = getStr('board_type');
    const return_time = getDate('return_time');

    // Bỏ qua dòng hoàn toàn trống
    if (!customer && !salesperson && !board_code && !mold_code && !note) {
      continue;
    }

    let stt: number | undefined;
    if (keepExcelStt && columnMap.stt >= 0) {
      const rawStt = String(row[columnMap.stt] ?? '').trim();
      const parsedStt = Number.parseInt(rawStt, 10);
      if (!Number.isNaN(parsedStt) && parsedStt > 0) {
        stt = parsedStt;
      }
    }

    result.push({
      stt,
      order_date,
      customer,
      salesperson,
      board_code,
      board_type,
      note,
      return_time,
      mold_code,
    });
  }

  return result;
}

/**
 * Xuất danh sách hiện tại ra file Excel (.xlsx) theo đúng mẫu cột
 */
export function exportSalesToExcel(items: SalesTrackingItem[]) {
  const statusText = (s: SalesTrackingItem['sync']['status']) => {
    if (s === 'exported') return 'Đã xuất';
    if (s === 'partial') return 'Xuất 1 phần';
    return 'Chưa xuất';
  };

  const sheetData = items.map((item) => ({
    'STT (序号)': item.stt,
    'Ngày gửi đơn (发出日期)': item.order_date || '',
    'Khách hàng (客户)': item.customer,
    'Nghiệp vụ (跟单员)': item.salesperson,
    'MS bảng (版号)': item.board_code,
    'Mới/Cũ (新/旧版)': item.board_type,
    'Ghi chú (备注)': item.note,
    'Thời gian (版回厂时间)': item.return_time,
    'MS khuôn (模号)': item.mold_code,
    'Trạng thái xuất': statusText(item.sync.status),
  }));

  const ws = XLSX.utils.json_to_sheet(sheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'TheoDoiBangKhuon');
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `theo-doi-bang-khuon-${today}.xlsx`);
}
