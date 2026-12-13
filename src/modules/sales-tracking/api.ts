import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import type { SalesTrackingRow, SalesTrackingFormData, SalesImportRow } from './types';

// Client untyped cho bảng/RPC mới từ migration 0010_sales_tracking.sql
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

// Bộ nhớ cục bộ dự phòng khi chạy offline / chưa cấu hình Supabase
const LOCAL_STORE_KEY = 'nexus_sales_tracking_fallback';

function readLocalStore(): SalesTrackingRow[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    return raw ? (JSON.parse(raw) as SalesTrackingRow[]) : [];
  } catch {
    return [];
  }
}

function writeLocalStore(rows: SalesTrackingRow[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(rows));
  } catch {
    // ignore quota error
  }
}

/**
 * Tải toàn bộ danh sách Theo dõi bảng khuôn (hỗ trợ >2.000 dòng bằng phân trang range 1.000 dòng/lượt)
 */
export async function fetchSalesTrackingApi(): Promise<SalesTrackingRow[]> {
  if (!isSupabaseConfigured) {
    return readLocalStore().sort((a, b) => b.stt - a.stt);
  }

  const PAGE_SIZE = 1000;
  const allRows: SalesTrackingRow[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await sb
      .from('sales_tracking')
      .select('*')
      .order('stt', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(
        `Không thể tải bảng Theo dõi nghiệp vụ (${error.message}). Nếu mới cập nhật, hãy chạy migration 0010_sales_tracking.sql trên Supabase.`
      );
    }

    const batch = (data || []) as SalesTrackingRow[];
    allRows.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return allRows;
}

/**
 * Thêm mới 1 dòng (STT tự động tăng)
 */
export async function createSalesTrackingApi(
  actorId: string,
  form: SalesTrackingFormData
): Promise<SalesTrackingRow> {
  if (!isSupabaseConfigured) {
    const list = readLocalStore();
    const maxStt = list.reduce((max, item) => Math.max(max, item.stt), 0);
    const now = new Date().toISOString();
    const newItem: SalesTrackingRow = {
      id: `local-sales-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      stt: maxStt + 1,
      order_date: form.order_date.trim() || null,
      customer: form.customer.trim(),
      salesperson: form.salesperson.trim(),
      board_code: form.board_code.trim(),
      board_type: form.board_type.trim(),
      note: form.note.trim(),
      return_time: form.return_time.trim(),
      mold_code: form.mold_code.trim(),
      created_by: actorId,
      created_at: now,
      updated_at: now,
    };
    writeLocalStore([newItem, ...list]);
    return newItem;
  }

  const { data, error } = await sb.rpc('create_sales_tracking_item', {
    p_actor_id: actorId,
    p_order_date: form.order_date,
    p_customer: form.customer,
    p_salesperson: form.salesperson,
    p_board_code: form.board_code,
    p_board_type: form.board_type,
    p_note: form.note,
    p_return_time: form.return_time,
    p_mold_code: form.mold_code,
  });

  if (error) {
    throw new Error(`Lỗi khi thêm dòng mới: ${error.message}`);
  }

  const res = data as { success?: boolean; error?: string; item?: SalesTrackingRow } | null;
  if (!res?.success || !res.item) {
    throw new Error(res?.error || 'Không thể thêm dòng mới.');
  }

  return res.item;
}

/**
 * Cập nhật 1 dòng đã có
 */
export async function updateSalesTrackingApi(
  actorId: string,
  id: string,
  form: SalesTrackingFormData
): Promise<SalesTrackingRow> {
  if (!isSupabaseConfigured) {
    const list = readLocalStore();
    let updated: SalesTrackingRow | null = null;
    const next = list.map((item) => {
      if (item.id !== id) return item;
      updated = {
        ...item,
        order_date: form.order_date.trim() || null,
        customer: form.customer.trim(),
        salesperson: form.salesperson.trim(),
        board_code: form.board_code.trim(),
        board_type: form.board_type.trim(),
        note: form.note.trim(),
        return_time: form.return_time.trim(),
        mold_code: form.mold_code.trim(),
        updated_at: new Date().toISOString(),
      };
      return updated;
    });
    writeLocalStore(next);
    if (!updated) throw new Error('Không tìm thấy bản ghi cần cập nhật.');
    return updated;
  }

  const { data, error } = await sb.rpc('update_sales_tracking_item', {
    p_actor_id: actorId,
    p_id: id,
    p_order_date: form.order_date,
    p_customer: form.customer,
    p_salesperson: form.salesperson,
    p_board_code: form.board_code,
    p_board_type: form.board_type,
    p_note: form.note,
    p_return_time: form.return_time,
    p_mold_code: form.mold_code,
  });

  if (error) {
    throw new Error(`Lỗi khi cập nhật dòng: ${error.message}`);
  }

  const res = data as { success?: boolean; error?: string; item?: SalesTrackingRow } | null;
  if (!res?.success || !res.item) {
    throw new Error(res?.error || 'Không thể cập nhật dòng.');
  }

  return res.item;
}

/**
 * Xóa 1 hoặc nhiều dòng
 */
export async function deleteSalesTrackingApi(actorId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;

  if (!isSupabaseConfigured) {
    const idSet = new Set(ids);
    const next = readLocalStore().filter((item) => !idSet.has(item.id));
    writeLocalStore(next);
    return;
  }

  const { data, error } = await sb.rpc('delete_sales_tracking_items', {
    p_actor_id: actorId,
    p_ids: ids,
  });

  if (error) {
    throw new Error(`Lỗi khi xóa bản ghi: ${error.message}`);
  }

  const res = data as { success?: boolean; error?: string } | null;
  if (!res?.success) {
    throw new Error(res?.error || 'Không thể xóa bản ghi.');
  }
}

/**
 * Import hàng loạt từ Excel (chia nhỏ 200 dòng/lần để đảm bảo 2.000+ dòng chạy nhanh & không timeout)
 */
export async function bulkImportSalesTrackingApi(
  actorId: string,
  rows: SalesImportRow[],
  onProgress?: (done: number, total: number) => void
): Promise<number> {
  if (rows.length === 0) return 0;

  if (!isSupabaseConfigured) {
    const existing = readLocalStore();
    let maxStt = existing.reduce((max, item) => Math.max(max, item.stt), 0);
    const now = new Date().toISOString();
    const created: SalesTrackingRow[] = rows.map((r, idx) => {
      const stt = r.stt && r.stt > 0 ? r.stt : ++maxStt;
      if (stt > maxStt) maxStt = stt;
      return {
        id: `local-sales-imp-${Date.now()}-${idx}`,
        stt,
        order_date: r.order_date.trim() || null,
        customer: r.customer.trim(),
        salesperson: r.salesperson.trim(),
        board_code: r.board_code.trim(),
        board_type: r.board_type.trim(),
        note: r.note.trim(),
        return_time: r.return_time.trim(),
        mold_code: r.mold_code.trim(),
        created_by: actorId,
        created_at: now,
        updated_at: now,
      };
    });
    writeLocalStore([...created, ...existing]);
    onProgress?.(rows.length, rows.length);
    return rows.length;
  }

  const CHUNK_SIZE = 200;
  let totalInserted = 0;

  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE).map((r) => ({
      stt: r.stt && r.stt > 0 ? String(r.stt) : '',
      order_date: r.order_date || '',
      customer: r.customer || '',
      salesperson: r.salesperson || '',
      board_code: r.board_code || '',
      board_type: r.board_type || '',
      note: r.note || '',
      return_time: r.return_time || '',
      mold_code: r.mold_code || '',
    }));

    const { data, error } = await sb.rpc('bulk_import_sales_tracking', {
      p_actor_id: actorId,
      p_rows: chunk,
    });

    if (error) {
      throw new Error(`Lỗi import ở nhóm dòng ${i + 1}–${i + chunk.length}: ${error.message}`);
    }

    const res = data as { success?: boolean; error?: string; inserted?: number } | null;
    if (!res?.success) {
      throw new Error(res?.error || `Import thất bại ở nhóm dòng ${i + 1}.`);
    }

    totalInserted += res.inserted ?? chunk.length;
    onProgress?.(Math.min(i + chunk.length, rows.length), rows.length);
  }

  return totalInserted;
}
