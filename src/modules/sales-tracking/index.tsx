import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Plus,
  RefreshCw,
  FileSpreadsheet,
  Download,
  Trash2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useAuth } from '../../hooks/use-auth';
import { useSalesTracking } from './hooks/use-sales-tracking';
import { SalesTable } from './components/sales-table';
import { SalesFormModal } from './components/sales-form-modal';
import { ExcelImportModal } from './components/excel-import-modal';
import { exportSalesToExcel } from './utils/excel-parser';
import type {
  SalesStatusFilter,
  SalesTrackingFormData,
  SalesTrackingItem,
} from './types';

interface SalesTrackingModuleProps {
  externalSearch?: string;
}

export const SalesTrackingModule: React.FC<SalesTrackingModuleProps> = ({
  externalSearch = '',
}) => {
  const { account, isAdmin, permissions } = useAuth();
  const canEdit = isAdmin || permissions.can_edit_sales;

  const {
    items,
    stats,
    salespersons,
    isLoading,
    error,
    refetchAll,
    createItem,
    updateItem,
    deleteItems,
    bulkImport,
    isSaving,
    isDeleting,
    isImporting,
  } = useSalesTracking();

  const [localSearch, setLocalSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<SalesStatusFilter>('all');
  const [salespersonFilter, setSalespersonFilter] = useState<string>('all');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<SalesTrackingItem | null>(null);
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const combinedSearch = (localSearch || externalSearch).trim().toLowerCase();

  // Lọc dữ liệu
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.sync.status !== statusFilter) {
        return false;
      }
      if (salespersonFilter !== 'all' && item.salesperson.trim() !== salespersonFilter) {
        return false;
      }
      if (combinedSearch) {
        const haystack = [
          String(item.stt),
          item.order_date || '',
          item.customer,
          item.salesperson,
          item.board_code,
          item.board_type,
          item.note,
          item.return_time,
          item.mold_code,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(combinedSearch)) return false;
      }
      return true;
    });
  }, [items, statusFilter, salespersonFilter, combinedSearch]);

  // Reset về trang 1 khi thay đổi bộ lọc
  useEffect(() => {
    setPage(1);
  }, [combinedSearch, statusFilter, salespersonFilter, pageSize]);

  const pageItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, page, pageSize]);

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectPage = (rows: SalesTrackingItem[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected = rows.every((r) => next.has(r.id));
      if (allSelected) {
        rows.forEach((r) => next.delete(r.id));
      } else {
        rows.forEach((r) => next.add(r.id));
      }
      return next;
    });
  };

  const handleFormSubmit = async (form: SalesTrackingFormData) => {
    if (editingItem) {
      await updateItem({ id: editingItem.id, form });
    } else {
      await createItem(form);
    }
  };

  const handleDeleteOne = async (item: SalesTrackingItem) => {
    const ok = window.confirm(
      `Xác nhận xóa dòng STT #${item.stt} (${item.board_code || item.customer || 'Không rõ'})?`
    );
    if (!ok) return;
    await deleteItems([item.id]);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(item.id);
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const ok = window.confirm(`Xác nhận xóa vĩnh viễn ${ids.length} dòng đã chọn?`);
    if (!ok) return;
    await deleteItems(ids);
    setSelectedIds(new Set());
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refetchAll();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4">
      {/* Hàng 1: 4 ô thống kê + cụm nút hành động (chuẩn DESIGN.md) */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="px-3.5 py-2.5 rounded-[10px] bg-surface border border-[var(--border)] min-w-[116px]">
            <div className="text-[11.5px] text-muted-text">Tổng theo dõi</div>
            <div className="text-[16px] font-semibold font-mono text-text mt-0.5">
              {stats.total.toLocaleString('vi-VN')}
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-[10px] bg-surface border border-[var(--border)] min-w-[116px]">
            <div className="text-[11.5px] text-muted-text flex items-center gap-1.5">
              <span className="w-[7px] h-[7px] rounded-full bg-dot-mold inline-block" />
              <span>Đã xuất</span>
            </div>
            <div className="text-[16px] font-semibold font-mono text-text mt-0.5">
              {stats.exportedCount.toLocaleString('vi-VN')}
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-[10px] bg-surface border border-[var(--border)] min-w-[116px]">
            <div className="text-[11.5px] text-muted-text flex items-center gap-1.5">
              <span className="w-[7px] h-[7px] rounded-full bg-dot-po inline-block" />
              <span>Xuất 1 phần</span>
            </div>
            <div className="text-[16px] font-semibold font-mono text-text mt-0.5">
              {stats.partialCount.toLocaleString('vi-VN')}
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-[10px] bg-surface border border-[var(--border)] min-w-[116px]">
            <div className="text-[11.5px] text-muted-text flex items-center gap-1.5">
              <span className="w-[7px] h-[7px] rounded-full bg-subtle inline-block" />
              <span>Chưa xuất</span>
            </div>
            <div className="text-[16px] font-semibold font-mono text-text mt-0.5">
              {stats.notExportedCount.toLocaleString('vi-VN')}
            </div>
          </div>
        </div>

        {/* Cụm nút hành động bên phải */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => exportSalesToExcel(filteredItems)}
            disabled={filteredItems.length === 0}
            className="h-10 px-3.5 rounded-[10px] border-[var(--border)] bg-surface text-text hover:bg-row-hover text-[13px] gap-1.5"
          >
            <Download className="w-4 h-4 text-subtle" strokeWidth={1.8} />
            <span>Xuất Excel</span>
          </Button>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="w-10 h-10 rounded-[10px] flex items-center justify-center text-subtle hover:text-text hover:bg-row-hover transition-colors"
            title="Tải lại & Đồng bộ trạng thái xuất"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}
              strokeWidth={1.8}
            />
          </button>

          {canEdit && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsImportOpen(true)}
                className="h-10 px-3.5 rounded-[10px] bg-ai-bg border-ai-border text-ai-text hover:brightness-105 text-[13px] font-medium gap-1.5"
              >
                <FileSpreadsheet className="w-4 h-4" strokeWidth={1.8} />
                <span>Nhập từ Excel</span>
              </Button>

              <Button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setIsFormOpen(true);
                }}
                className="h-10 px-4 rounded-[10px] bg-primary hover:brightness-110 text-on-primary text-[13px] font-semibold gap-1.5"
              >
                <Plus className="w-4 h-4" strokeWidth={2} />
                <span>Thêm mới</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Hàng 2: Ô lọc tìm kiếm + lọc Trạng thái + lọc Nghiệp vụ + xóa hàng loạt */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          {/* Ô tìm kiếm */}
          <div className="relative flex-1 min-w-[220px] max-w-[340px]">
            <Search
              className="w-4 h-4 text-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.8}
            />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Tìm STT, Khách hàng, MS bảng, MS khuôn..."
              className="w-full h-9 pl-9 pr-3 rounded-[10px] bg-surface border border-[var(--border)] text-[13px] text-text placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {/* Segmented filter trạng thái */}
          <div className="inline-flex items-center p-[3px] rounded-[10px] bg-track border border-[var(--border)]">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'not_exported', label: 'Chưa xuất' },
                { id: 'partial', label: 'Xuất 1 phần' },
                { id: 'exported', label: 'Đã xuất' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`h-8 px-3 rounded-[8px] text-[12.5px] transition-colors whitespace-nowrap ${
                  statusFilter === opt.id
                    ? 'bg-selected text-selected-text font-medium shadow-xs'
                    : 'text-muted-text hover:text-text'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Lọc theo nhân viên Nghiệp vụ */}
          {salespersons.length > 0 && (
            <select
              value={salespersonFilter}
              onChange={(e) => setSalespersonFilter(e.target.value)}
              className="h-9 px-3 rounded-[10px] bg-surface border border-[var(--border)] text-[12.5px] text-text focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="all">Tất cả nghiệp vụ</option>
              {salespersons.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {canEdit && selectedIds.size > 0 && (
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={handleDeleteSelected}
              className="h-9 px-3 rounded-[10px] bg-pdf-bg border-pdf-border text-pdf-text hover:brightness-105 text-[12.5px] gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa {selectedIds.size} dòng</span>
            </Button>
          )}

          <span className="text-[12.5px] font-mono text-muted-text whitespace-nowrap">
            {filteredItems.length.toLocaleString('vi-VN')} kết quả
          </span>
        </div>
      </div>

      {/* Trạng thái Lỗi / Đang tải / Bảng */}
      {error ? (
        <div className="rounded-[12px] border border-pdf-border bg-pdf-bg p-5 flex items-start gap-3 text-pdf-text">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1 text-[13px]">
            <div className="font-semibold">Chưa tải được dữ liệu bảng Theo dõi nghiệp vụ</div>
            <div className="opacity-90">{(error as Error).message}</div>
          </div>
        </div>
      ) : isLoading ? (
        <div className="flex-1 flex items-center justify-center rounded-[12px] border border-[var(--border)] bg-surface text-muted-text gap-2 text-[13px]">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Đang tải bảng theo dõi & đồng bộ trạng thái xuất...</span>
        </div>
      ) : (
        <SalesTable
          items={pageItems}
          totalCount={filteredItems.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          canEdit={canEdit}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onToggleSelectPage={handleToggleSelectPage}
          onEdit={(item) => {
            setEditingItem(item);
            setIsFormOpen(true);
          }}
          onDelete={handleDeleteOne}
        />
      )}

      {/* Modal Thêm / Sửa */}
      <SalesFormModal
        isOpen={isFormOpen}
        onOpenChange={setIsFormOpen}
        editingItem={editingItem}
        defaultSalesperson={account?.display_name || ''}
        isSaving={isSaving}
        onSubmit={handleFormSubmit}
      />

      {/* Modal Import Excel */}
      <ExcelImportModal
        isOpen={isImportOpen}
        onOpenChange={setIsImportOpen}
        isImporting={isImporting}
        onImport={(rows, onProgress) => bulkImport({ rows, onProgress })}
      />
    </div>
  );
};
