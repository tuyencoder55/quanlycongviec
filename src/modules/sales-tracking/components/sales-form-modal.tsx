import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../../components/ui/dialog';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { ClipboardList, Loader2 } from 'lucide-react';
import type { SalesTrackingFormData, SalesTrackingItem } from '../types';

interface SalesFormModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem: SalesTrackingItem | null;
  defaultSalesperson?: string;
  isSaving: boolean;
  onSubmit: (form: SalesTrackingFormData) => Promise<void>;
}

const getTodayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const SalesFormModal: React.FC<SalesFormModalProps> = ({
  isOpen,
  onOpenChange,
  editingItem,
  defaultSalesperson = '',
  isSaving,
  onSubmit,
}) => {
  const [form, setForm] = useState<SalesTrackingFormData>({
    order_date: getTodayStr(),
    customer: '',
    salesperson: defaultSalesperson,
    board_code: '',
    board_type: '新',
    note: '',
    return_time: '',
    mold_code: '',
  });
  const [errMsg, setErrMsg] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setErrMsg('');
    if (editingItem) {
      setForm({
        order_date: editingItem.order_date || '',
        customer: editingItem.customer || '',
        salesperson: editingItem.salesperson || '',
        board_code: editingItem.board_code || '',
        board_type: editingItem.board_type || '',
        note: editingItem.note || '',
        return_time: editingItem.return_time || '',
        mold_code: editingItem.mold_code || '',
      });
    } else {
      setForm({
        order_date: getTodayStr(),
        customer: '',
        salesperson: defaultSalesperson,
        board_code: '',
        board_type: '新',
        note: '',
        return_time: '',
        mold_code: '',
      });
    }
  }, [isOpen, editingItem, defaultSalesperson]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');

    if (!form.customer.trim() && !form.board_code.trim() && !form.mold_code.trim()) {
      setErrMsg('Vui lòng nhập ít nhất Khách hàng, MS bảng hoặc MS khuôn.');
      return;
    }

    try {
      await onSubmit(form);
      onOpenChange(false);
    } catch (err) {
      setErrMsg((err as Error)?.message || 'Không thể lưu dữ liệu.');
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-surface border border-[var(--border-strong)] rounded-[14px] p-6 text-text">
        <DialogHeader className="text-left space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[10px] bg-ai-bg border border-ai-border text-ai-text flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" strokeWidth={1.8} />
            </div>
            <div>
              <DialogTitle className="text-[15px] font-semibold text-text">
                {editingItem
                  ? `Cập nhật dòng #${editingItem.stt}`
                  : 'Thêm đơn theo dõi bảng khuôn mới'}
              </DialogTitle>
              <DialogDescription className="text-[12px] text-muted-text">
                {editingItem
                  ? 'Chỉnh sửa thông tin theo các cột bảng theo dõi (版模追踪表)'
                  : 'STT sẽ tự động tăng dần khi lưu. Trạng thái xuất tự đồng bộ theo MS bảng & MS khuôn.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {errMsg && (
            <div className="px-3 py-2 rounded-[10px] bg-pdf-bg border border-pdf-border text-pdf-text text-[12px]">
              {errMsg}
            </div>
          )}

          {/* Hàng 1: STT (auto) + Ngày gửi đơn + Mới/Cũ */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-[12px] text-muted-text block">STT (序号)</label>
              <Input
                value={editingItem ? String(editingItem.stt) : 'Tự động tăng'}
                disabled
                className="h-9 rounded-[10px] bg-track border-[var(--border)] text-subtle font-mono text-[13px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] text-muted-text block">Ngày gửi đơn (发出日期)</label>
              <Input
                type="date"
                value={form.order_date}
                onChange={(e) => setForm((p) => ({ ...p, order_date: e.target.value }))}
                className="h-9 rounded-[10px] bg-bg border-[var(--border)] text-text font-mono text-[13px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] text-muted-text block">Mới / Cũ (新/旧版)</label>
              <div className="flex gap-1.5">
                {['新', '旧', '改版'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, board_type: opt }))}
                    className={`flex-1 h-9 rounded-[10px] text-[12.5px] font-medium border transition-colors ${
                      form.board_type === opt
                        ? 'bg-selected text-selected-text border-[var(--border-strong)]'
                        : 'bg-bg text-muted-text border-[var(--border)] hover:text-text'
                    }`}
                  >
                    {opt === '新' ? 'Mới (新)' : opt === '旧' ? 'Cũ (旧)' : 'Sửa (改版)'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Hàng 2: Khách hàng + Nghiệp vụ */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[12px] text-muted-text block">Khách hàng (客户)</label>
              <Input
                placeholder="VD: BESTWAY, GLORY..."
                value={form.customer}
                onChange={(e) => setForm((p) => ({ ...p, customer: e.target.value }))}
                className="h-9 rounded-[10px] bg-bg border-[var(--border)] text-text text-[13px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] text-muted-text block">Nghiệp vụ (跟单员)</label>
              <Input
                placeholder="Tên nhân viên Sale / Nghiệp vụ..."
                value={form.salesperson}
                onChange={(e) => setForm((p) => ({ ...p, salesperson: e.target.value }))}
                className="h-9 rounded-[10px] bg-bg border-[var(--border)] text-text text-[13px]"
              />
            </div>
          </div>

          {/* Hàng 3: MS bảng + MS khuôn */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[12px] text-muted-text block">MS bảng (版号)</label>
              <Input
                placeholder="VD: 15120-W4"
                value={form.board_code}
                onChange={(e) => setForm((p) => ({ ...p, board_code: e.target.value }))}
                className="h-9 rounded-[10px] bg-bg border-[var(--border)] text-text font-mono text-[13px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] text-muted-text block">MS khuôn (模号)</label>
              <Input
                placeholder="VD: VY-1305"
                value={form.mold_code}
                onChange={(e) => setForm((p) => ({ ...p, mold_code: e.target.value }))}
                className="h-9 rounded-[10px] bg-bg border-[var(--border)] text-text font-mono text-[13px]"
              />
            </div>
          </div>

          {/* Hàng 4: Thời gian bảng về xưởng + Ghi chú */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-[12px] text-muted-text block">Thời gian (版回厂时间)</label>
              <Input
                placeholder="VD: 2026-12-15 hoặc 12/15"
                value={form.return_time}
                onChange={(e) => setForm((p) => ({ ...p, return_time: e.target.value }))}
                className="h-9 rounded-[10px] bg-bg border-[var(--border)] text-text font-mono text-[13px]"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[12px] text-muted-text block">Ghi chú (备注)</label>
              <Input
                placeholder="Nhập ghi chú thêm..."
                value={form.note}
                onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                className="h-9 rounded-[10px] bg-bg border-[var(--border)] text-text text-[13px]"
              />
            </div>
          </div>

          <DialogFooter className="pt-3 border-t border-[var(--border)] flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-9 px-4 rounded-[10px] text-[13px] text-muted-text hover:text-text"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="h-9 px-5 rounded-[10px] text-[13px] font-semibold bg-primary hover:brightness-110 text-on-primary gap-2"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editingItem ? 'Lưu thay đổi' : 'Thêm mới'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
