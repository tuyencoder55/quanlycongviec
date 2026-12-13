import React, { useState, useRef, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../../components/ui/dialog';
import { Button } from '../../../components/ui/button';
import { FileSpreadsheet, Upload, CheckCircle2, AlertCircle, Loader2, X } from 'lucide-react';
import {
  parseExcelFile,
  buildImportRows,
  SALES_COLUMN_META,
  type ParsedExcelSheet,
  type SalesColumnKey,
} from '../utils/excel-parser';
import type { SalesImportRow } from '../types';

interface ExcelImportModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  isImporting: boolean;
  onImport: (
    rows: SalesImportRow[],
    onProgress: (done: number, total: number) => void
  ) => Promise<number>;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  isOpen,
  onOpenChange,
  isImporting,
  onImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [parsed, setParsed] = useState<ParsedExcelSheet | null>(null);
  const [columnMap, setColumnMap] = useState<Record<SalesColumnKey, number> | null>(null);
  const [keepExcelStt, setKeepExcelStt] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [successCount, setSuccessCount] = useState<number | null>(null);

  const resetState = () => {
    setFileName('');
    setParsed(null);
    setColumnMap(null);
    setErrorMsg('');
    setProgress(null);
    setSuccessCount(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = (open: boolean) => {
    if (isImporting) return;
    if (!open) resetState();
    onOpenChange(open);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    setSuccessCount(null);
    try {
      const sheet = await parseExcelFile(file);
      setFileName(file.name);
      setParsed(sheet);
      setColumnMap(sheet.columnMap);
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Không thể đọc file Excel này.');
    }
  };

  const mappedRows = useMemo(() => {
    if (!parsed || !columnMap) return [];
    return buildImportRows(parsed.rawRows, columnMap, keepExcelStt);
  }, [parsed, columnMap, keepExcelStt]);

  const previewRows = useMemo(() => mappedRows.slice(0, 8), [mappedRows]);

  const handleStartImport = async () => {
    if (mappedRows.length === 0) {
      setErrorMsg('Không tìm thấy dòng dữ liệu hợp lệ nào để import.');
      return;
    }

    setErrorMsg('');
    setProgress({ done: 0, total: mappedRows.length });

    try {
      const inserted = await onImport(mappedRows, (done, total) => {
        setProgress({ done, total });
      });
      setSuccessCount(inserted);
      setProgress(null);
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Import thất bại.');
      setProgress(null);
    }
  };

  const percent =
    progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl bg-surface border border-[var(--border-strong)] rounded-[14px] p-6 text-text max-h-[90vh] flex flex-col">
        <DialogHeader className="text-left space-y-1 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[10px] bg-ai-bg border border-ai-border text-ai-text flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" strokeWidth={1.8} />
            </div>
            <div>
              <DialogTitle className="text-[15px] font-semibold text-text">
                Nhập dữ liệu hàng loạt từ Excel (.xlsx / .xls / .csv)
              </DialogTitle>
              <DialogDescription className="text-[12px] text-muted-text">
                Hỗ trợ import 2.000+ dòng nhanh chóng. Hệ thống tự nhận diện tiêu đề tiếng Việt & tiếng Trung.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 py-2 pr-1">
          {errorMsg && (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-[10px] bg-pdf-bg border border-pdf-border text-pdf-text text-[12.5px]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successCount !== null && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-[10px] bg-dot-mold/10 border border-dot-mold/30 text-dot-mold text-[13px]">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Đã import thành công {successCount.toLocaleString('vi-VN')} dòng vào hệ thống!</span>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => handleClose(false)}
                className="h-8 px-3 rounded-[8px] bg-primary text-on-primary text-[12px]"
              >
                Đóng & Xem bảng
              </Button>
            </div>
          )}

          {/* Vùng chọn file */}
          {!parsed && (
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileChange(e.dataTransfer.files?.[0]);
              }}
              className="border-2 border-dashed border-[var(--border-strong)] hover:border-primary/60 rounded-[12px] p-10 text-center cursor-pointer transition-colors bg-bg/60"
            >
              <Upload className="w-8 h-8 text-subtle mx-auto mb-3" strokeWidth={1.6} />
              <div className="text-[13.5px] font-medium text-text">
                Bấm để chọn file Excel hoặc kéo thả file vào đây
              </div>
              <div className="text-[12px] text-muted-text mt-1">
                Hỗ trợ .xlsx, .xls, .csv — tự bỏ qua dòng tiêu đề lớn đầu bảng
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            </div>
          )}

          {/* Sau khi đọc file thành công: Ánh xạ cột + Xem trước */}
          {parsed && columnMap && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[10px] bg-bg border border-[var(--border)]">
                <div className="flex items-center gap-2 text-[13px] min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-dot-mold shrink-0" />
                  <span className="font-mono font-medium text-text truncate">{fileName}</span>
                  <span className="text-[12px] text-muted-text shrink-0">
                    (Sheet: {parsed.sheetName} ·{' '}
                    <strong className="text-text font-mono">
                      {mappedRows.length.toLocaleString('vi-VN')}
                    </strong>{' '}
                    dòng hợp lệ)
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={resetState}
                  className="text-[12px] text-muted-text hover:text-text flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Chọn file khác</span>
                </button>
              </div>

              {/* Ánh xạ cột */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-[12.5px] font-semibold text-text">
                    Kiểm tra khớp cột (đã tự động nhận diện)
                  </div>
                  <label className="flex items-center gap-2 text-[12px] text-muted-text cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={keepExcelStt}
                      onChange={(e) => setKeepExcelStt(e.target.checked)}
                      className="accent-primary rounded"
                    />
                    <span>Giữ nguyên số STT từ file Excel (nếu có)</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {SALES_COLUMN_META.map((col) => (
                    <div
                      key={col.key}
                      className="p-2.5 rounded-[10px] bg-bg border border-[var(--border)] space-y-1"
                    >
                      <div className="text-[11.5px] text-muted-text truncate">{col.label}</div>
                      <select
                        value={columnMap[col.key]}
                        onChange={(e) =>
                          setColumnMap((prev) =>
                            prev ? { ...prev, [col.key]: Number(e.target.value) } : prev
                          )
                        }
                        className="w-full h-8 rounded-[8px] bg-surface border border-[var(--border)] text-text text-[12px] px-2 focus:outline-none focus:ring-2 focus:ring-primary"
                      >
                        <option value={-1}>— Bỏ qua —</option>
                        {parsed.headers.map((h, idx) => (
                          <option key={idx} value={idx}>
                            Cột {idx + 1}: {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Xem trước 8 dòng đầu */}
              <div className="space-y-1.5">
                <div className="text-[12.5px] font-semibold text-text">
                  Xem trước 8 dòng đầu tiên
                </div>
                <div className="overflow-x-auto rounded-[10px] border border-[var(--border)]">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-track text-muted-text border-b border-[var(--border)]">
                        <th className="px-2.5 py-2 font-mono font-medium whitespace-nowrap">STT</th>
                        <th className="px-2.5 py-2 font-medium whitespace-nowrap">Ngày gửi</th>
                        <th className="px-2.5 py-2 font-medium whitespace-nowrap">Khách hàng</th>
                        <th className="px-2.5 py-2 font-medium whitespace-nowrap">Nghiệp vụ</th>
                        <th className="px-2.5 py-2 font-mono font-medium whitespace-nowrap">MS bảng</th>
                        <th className="px-2.5 py-2 font-medium whitespace-nowrap">Mới/Cũ</th>
                        <th className="px-2.5 py-2 font-medium whitespace-nowrap">Ghi chú</th>
                        <th className="px-2.5 py-2 font-medium whitespace-nowrap">Thời gian</th>
                        <th className="px-2.5 py-2 font-mono font-medium whitespace-nowrap">MS khuôn</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)] bg-row">
                      {previewRows.map((r, i) => (
                        <tr key={i} className="hover:bg-row-hover">
                          <td className="px-2.5 py-1.5 font-mono text-subtle whitespace-nowrap">
                            {r.stt ?? `Auto`}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono text-muted-text whitespace-nowrap">
                            {r.order_date || '—'}
                          </td>
                          <td className="px-2.5 py-1.5 text-text whitespace-nowrap">{r.customer || '—'}</td>
                          <td className="px-2.5 py-1.5 text-text whitespace-nowrap">{r.salesperson || '—'}</td>
                          <td className="px-2.5 py-1.5 font-mono text-tag-board-text whitespace-nowrap">
                            {r.board_code || '—'}
                          </td>
                          <td className="px-2.5 py-1.5 text-muted-text whitespace-nowrap">{r.board_type || '—'}</td>
                          <td className="px-2.5 py-1.5 text-muted-text max-w-[160px] truncate">{r.note || '—'}</td>
                          <td className="px-2.5 py-1.5 font-mono text-muted-text whitespace-nowrap">
                            {r.return_time || '—'}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono text-dot-mold whitespace-nowrap">
                            {r.mold_code || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Thanh tiến trình import */}
              {progress && (
                <div className="space-y-1.5 p-3 rounded-[10px] bg-ai-bg border border-ai-border">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-ai-text font-medium flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Đang đẩy dữ liệu lên Supabase...
                    </span>
                    <span className="font-mono text-text font-semibold">
                      {progress.done.toLocaleString('vi-VN')} / {progress.total.toLocaleString('vi-VN')} ({percent}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-bg overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-200"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="pt-3 border-t border-[var(--border)] flex items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            variant="ghost"
            disabled={isImporting}
            onClick={() => handleClose(false)}
            className="h-9 px-4 rounded-[10px] text-[13px] text-muted-text hover:text-text"
          >
            Đóng
          </Button>
          {parsed && successCount === null && (
            <Button
              type="button"
              disabled={isImporting || mappedRows.length === 0}
              onClick={handleStartImport}
              className="h-9 px-5 rounded-[10px] text-[13px] font-semibold bg-primary hover:brightness-110 text-on-primary gap-2"
            >
              {isImporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                Bắt đầu Import ({mappedRows.length.toLocaleString('vi-VN')} dòng)
              </span>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
