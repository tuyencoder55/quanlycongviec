import type { ExportItem } from '../../export-manager/types';
import type { SalesExportSyncInfo, SalesTrackingRow } from '../types';

function normalizeCode(raw?: string | null): string {
  return (raw || '').trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Xây dựng bộ tra cứu nhanh O(1) từ danh sách exports để đối chiếu hàng nghìn dòng không bị lag
 */
export function buildExportLookupIndex(exportsList: ExportItem[]) {
  const boardDateMap = new Map<string, string>();
  const moldDateMap = new Map<string, string>();

  for (const exp of exportsList) {
    const bCode = normalizeCode(exp.board_code);
    if (bCode) {
      const prev = boardDateMap.get(bCode);
      if (!prev || exp.exported_at > prev) {
        boardDateMap.set(bCode, exp.exported_at);
      }
    }

    const mCode = normalizeCode(exp.mold_code);
    if (mCode) {
      const prev = moldDateMap.get(mCode);
      if (!prev || exp.exported_at > prev) {
        moldDateMap.set(mCode, exp.exported_at);
      }
    }
  }

  return { boardDateMap, moldDateMap };
}

/**
 * Tính trạng thái đồng bộ "Đã xuất / Xuất 1 phần / Chưa xuất" cho từng dòng Nghiệp vụ
 */
export function computeSyncStatus(
  row: Pick<SalesTrackingRow, 'board_code' | 'mold_code'>,
  index: ReturnType<typeof buildExportLookupIndex>
): SalesExportSyncInfo {
  const bCode = normalizeCode(row.board_code);
  const mCode = normalizeCode(row.mold_code);

  const hasBoard = Boolean(bCode);
  const hasMold = Boolean(mCode);

  const boardExportedDate = hasBoard ? index.boardDateMap.get(bCode) : undefined;
  const moldExportedDate = hasMold ? index.moldDateMap.get(mCode) : undefined;

  const boardExported = Boolean(boardExportedDate);
  const moldExported = Boolean(moldExportedDate);

  let status: SalesExportSyncInfo['status'] = 'not_exported';

  if (hasBoard && hasMold) {
    if (boardExported && moldExported) {
      status = 'exported';
    } else if (boardExported || moldExported) {
      status = 'partial';
    }
  } else if (hasBoard) {
    status = boardExported ? 'exported' : 'not_exported';
  } else if (hasMold) {
    status = moldExported ? 'exported' : 'not_exported';
  }

  return {
    status,
    hasBoard,
    hasMold,
    boardExported,
    moldExported,
    boardExportedDate,
    moldExportedDate,
  };
}
