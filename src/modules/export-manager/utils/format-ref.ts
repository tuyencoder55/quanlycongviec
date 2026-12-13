import type { RefKind } from '../../../types/database';

/**
 * Định dạng hiển thị mã PO / DATE / DOM:
 * - Nếu đã bắt đầu bằng DATE, DOM hoặc PO (VD: "DATE 1226", "DOM 1226", "PO 843919") -> giữ nguyên, không thêm chữ "PO " dư phía trước.
 * - Ngược lại, nếu refKind === 'po' (VD: "843919", "KHÔNG IN DATE 01-12-2026") -> thêm "PO ".
 */
export function formatExportRef(
  refValue?: string | null,
  refKind?: RefKind | string | null
): string {
  const clean = (refValue || '').trim();
  if (!clean) return '';

  if (/^(DATE|DOM|PO)\b/i.test(clean)) {
    return clean;
  }

  return refKind === 'po' ? `PO ${clean}` : clean;
}
