import React from 'react';
import { Pencil, Trash2, CheckCircle2, Clock, CircleDashed, ChevronLeft, ChevronRight } from 'lucide-react';
import type { SalesTrackingItem } from '../types';

interface SalesTableProps {
  items: SalesTrackingItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  canEdit: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectPage: (pageItems: SalesTrackingItem[]) => void;
  onEdit: (item: SalesTrackingItem) => void;
  onDelete: (item: SalesTrackingItem) => void;
}

export const SalesTable: React.FC<SalesTableProps> = ({
  items,
  totalCount,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  canEdit,
  selectedIds,
  onToggleSelect,
  onToggleSelectPage,
  onEdit,
  onDelete,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const allPageSelected =
    items.length > 0 && items.every((item) => selectedIds.has(item.id));

  const renderStatusBadge = (item: SalesTrackingItem) => {
    const { sync } = item;
    if (sync.status === 'exported') {
      const dateHint = sync.boardExportedDate || sync.moldExportedDate || '';
      return (
        <div className="inline-flex flex-col items-start gap-0.5">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[11.5px] font-medium bg-dot-mold/15 text-dot-mold border border-dot-mold/25 whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3 shrink-0" strokeWidth={2} />
            <span>Đã xuất</span>
          </span>
          {dateHint && (
            <span className="text-[10.5px] font-mono text-subtle pl-0.5 whitespace-nowrap">
              {dateHint}
            </span>
          )}
        </div>
      );
    }

    if (sync.status === 'partial') {
      return (
        <div className="inline-flex flex-col items-start gap-0.5">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[11.5px] font-medium bg-tag-po-bg text-tag-po-text whitespace-nowrap">
            <Clock className="w-3 h-3 shrink-0" strokeWidth={2} />
            <span>Xuất 1 phần</span>
          </span>
          <span className="text-[10.5px] font-mono text-subtle pl-0.5 whitespace-nowrap">
            {sync.boardExported ? 'Bảng ✓' : 'Bảng —'} · {sync.moldExported ? 'Khuôn ✓' : 'Khuôn —'}
          </span>
        </div>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[11.5px] font-medium bg-track text-muted-text border border-[var(--border)] whitespace-nowrap">
        <CircleDashed className="w-3 h-3 shrink-0 text-subtle" strokeWidth={2} />
        <span>Chưa xuất</span>
      </span>
    );
  };

  if (items.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center rounded-[12px] border border-[var(--border)] bg-surface p-10 text-center">
        <div className="text-[14px] font-medium text-text">
          Chưa có dữ liệu theo dõi bảng khuôn nào
        </div>
        <div className="text-[12.5px] text-muted-text mt-1 max-w-md">
          Bấm nút <strong className="text-text">+ Thêm mới</strong> để nhập tay hoặc{' '}
          <strong className="text-text">Nhập từ Excel</strong> để tải hàng loạt dữ liệu từ file của anh.
        </div>
      </div>
    );
  }

  const startIndex = (page - 1) * pageSize + 1;
  const endIndex = Math.min(page * pageSize, totalCount);

  return (
    <div className="flex-1 min-h-0 flex flex-col rounded-[12px] border border-[var(--border)] bg-surface overflow-hidden">
      {/* Vùng cuộn bảng */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-20 bg-track border-b border-[var(--border)]">
            <tr className="text-[11.5px] text-muted-text">
              {canEdit && (
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={() => onToggleSelectPage(items)}
                    className="accent-primary rounded cursor-pointer"
                    title="Chọn tất cả trang này"
                  />
                </th>
              )}
              <th className="px-3 py-2.5 font-mono font-semibold whitespace-nowrap">
                <div>STT</div>
                <div className="text-[10px] font-normal text-subtle">序号</div>
              </th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                <div>Ngày gửi đơn</div>
                <div className="text-[10px] font-normal text-subtle">发出日期</div>
              </th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                <div>Khách hàng</div>
                <div className="text-[10px] font-normal text-subtle">客户</div>
              </th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                <div>Nghiệp vụ</div>
                <div className="text-[10px] font-normal text-subtle">跟单员</div>
              </th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                <div>MS bảng</div>
                <div className="text-[10px] font-normal text-subtle">版号</div>
              </th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                <div>Mới/Cũ</div>
                <div className="text-[10px] font-normal text-subtle">新/旧版</div>
              </th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                <div>Ghi chú</div>
                <div className="text-[10px] font-normal text-subtle">备注</div>
              </th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                <div>Thời gian</div>
                <div className="text-[10px] font-normal text-subtle">版回厂时间</div>
              </th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                <div>MS khuôn</div>
                <div className="text-[10px] font-normal text-subtle">模号</div>
              </th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                <div>Trạng thái xuất</div>
                <div className="text-[10px] font-normal text-subtle">Đồng bộ tự động</div>
              </th>
              {canEdit && (
                <th className="sticky right-0 z-20 bg-track px-3 py-2.5 text-right font-semibold whitespace-nowrap border-l border-[var(--border)]">
                  Thao tác
                </th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--border)] text-[13px]">
            {items.map((item) => {
              const isSelected = selectedIds.has(item.id);
              return (
                <tr
                  key={item.id}
                  className={`group transition-colors ${
                    isSelected
                      ? 'bg-primary/10'
                      : 'bg-row hover:bg-row-hover'
                  }`}
                >
                  {canEdit && (
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelect(item.id)}
                        className="accent-primary rounded cursor-pointer"
                      />
                    </td>
                  )}

                  {/* STT */}
                  <td className="px-3 py-2.5 font-mono text-[12.5px] text-subtle whitespace-nowrap">
                    {item.stt}
                  </td>

                  {/* Ngày gửi đơn */}
                  <td className="px-3 py-2.5 font-mono text-[12px] text-muted-text whitespace-nowrap">
                    {item.order_date || '—'}
                  </td>

                  {/* Khách hàng */}
                  <td className="px-3 py-2.5 font-medium text-text whitespace-nowrap">
                    {item.customer || '—'}
                  </td>

                  {/* Nghiệp vụ */}
                  <td className="px-3 py-2.5 text-text whitespace-nowrap">
                    {item.salesperson || '—'}
                  </td>

                  {/* MS bảng */}
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {item.board_code ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] font-mono text-[11.5px] font-medium bg-tag-board-bg text-tag-board-text">
                        {item.board_code}
                      </span>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>

                  {/* Mới / Cũ */}
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {item.board_type ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] text-[11.5px] font-medium bg-track text-text border border-[var(--border)]">
                        {item.board_type}
                      </span>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>

                  {/* Ghi chú */}
                  <td
                    className="px-3 py-2.5 text-[12.5px] text-muted-text max-w-[220px] truncate"
                    title={item.note || ''}
                  >
                    {item.note || '—'}
                  </td>

                  {/* Thời gian */}
                  <td className="px-3 py-2.5 font-mono text-[12px] text-muted-text whitespace-nowrap">
                    {item.return_time || '—'}
                  </td>

                  {/* MS khuôn */}
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {item.mold_code ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] font-mono text-[11.5px] font-medium bg-dot-mold/15 text-dot-mold">
                        {item.mold_code}
                      </span>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>

                  {/* Trạng thái xuất */}
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {renderStatusBadge(item)}
                  </td>

                  {/* Hành động ghim bên phải */}
                  {canEdit && (
                    <td
                      className={`sticky right-0 z-10 px-3 py-2.5 text-right whitespace-nowrap border-l border-[var(--border)] ${
                        isSelected
                          ? 'bg-primary/10'
                          : 'bg-row group-hover:bg-row-hover'
                      }`}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(item)}
                          className="w-8 h-8 rounded-[8px] flex items-center justify-center text-subtle hover:text-text hover:bg-selected transition-colors"
                          title="Chỉnh sửa"
                        >
                          <Pencil className="w-[15px] h-[15px]" strokeWidth={1.8} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(item)}
                          className="w-8 h-8 rounded-[8px] flex items-center justify-center text-subtle hover:text-pdf-text hover:bg-pdf-bg transition-colors"
                          title="Xóa dòng này"
                        >
                          <Trash2 className="w-[15px] h-[15px]" strokeWidth={1.8} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Thanh phân trang dưới cùng (tối ưu cho 2.000+ dòng) */}
      <div className="shrink-0 px-4 py-2.5 border-t border-[var(--border)] bg-surface flex flex-wrap items-center justify-between gap-3 text-[12px] text-muted-text">
        <div className="flex items-center gap-3">
          <span>
            Hiển thị{' '}
            <strong className="font-mono text-text">
              {startIndex.toLocaleString('vi-VN')}–{endIndex.toLocaleString('vi-VN')}
            </strong>{' '}
            / <strong className="font-mono text-text">{totalCount.toLocaleString('vi-VN')}</strong> dòng
          </span>

          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-7 rounded-[8px] bg-bg border border-[var(--border)] text-text px-2 text-[12px] font-mono focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value={50}>50 / trang</option>
            <option value={100}>100 / trang</option>
            <option value={200}>200 / trang</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="h-8 px-2.5 rounded-[8px] border border-[var(--border)] bg-bg text-text hover:bg-row-hover disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Trước</span>
          </button>

          <span className="px-2.5 font-mono text-text">
            {page} / {totalPages}
          </span>

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="h-8 px-2.5 rounded-[8px] border border-[var(--border)] bg-bg text-text hover:bg-row-hover disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
          >
            <span>Sau</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
