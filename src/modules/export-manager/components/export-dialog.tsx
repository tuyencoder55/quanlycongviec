import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input';
import { Button } from '../../../components/ui/button';
import type { ExportItem, ExportFormData } from '../types';
import type { ExportType } from '../../../types/database';
import { parseTaskTitle } from '../../kanban/utils/parser';
import {
  FileImage,
  UploadCloud,
  X,
  RefreshCw,
  Folder,
  Layers,
  Box,
  Hash,
  Split,
} from 'lucide-react';
import { optimizeImage, formatBytes } from '../utils/image-optimizer';
import { uploadExportImage } from '../utils/storage-upload';

type SaveMode = 'both' | 'board' | 'mold' | 'po';

interface ExportDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  initialItem?: ExportItem | null;
  defaultSubfolder?: string;
  defaultDate?: string;
  onSave: (items: ExportFormData[], id?: string) => Promise<void>;
  isAdmin: boolean;
}

const DEFAULT_BOARD_FOLDER = 'Xuất Bảng';
const DEFAULT_MOLD_FOLDER = 'Xuất Khuôn';

function guessInitialMode(defaultSubfolder?: string): SaveMode {
  const lower = (defaultSubfolder || '').toLowerCase();
  if (lower.includes('khuôn') || lower.includes('khuon') || lower.includes('mold')) {
    return 'mold';
  }
  if (lower === 'po' || lower.includes('xuất po') || lower.includes('xuat po')) {
    return 'po';
  }
  if (lower.includes('bảng') || lower.includes('bang') || lower.includes('board')) {
    return 'board';
  }
  return 'board';
}

export const ExportDialog: React.FC<ExportDialogProps> = ({
  isOpen,
  onOpenChange,
  initialItem,
  defaultSubfolder,
  defaultDate,
  onSave,
  isAdmin,
}) => {
  const [saveMode, setSaveMode] = useState<SaveMode>('board');
  const [userPickedMode, setUserPickedMode] = useState<boolean>(false);
  const [type, setType] = useState<ExportType>('board');
  const [fullName, setFullName] = useState('');
  const [boardCode, setBoardCode] = useState('');
  const [moldCode, setMoldCode] = useState('');
  const [refValue, setRefValue] = useState('');
  const [exportedAt, setExportedAt] = useState(new Date().toISOString().split('T')[0]);
  const [subfolder, setSubfolder] = useState('');
  const [boardSubfolder, setBoardSubfolder] = useState(DEFAULT_BOARD_FOLDER);
  const [moldSubfolder, setMoldSubfolder] = useState(DEFAULT_MOLD_FOLDER);
  const [note, setNote] = useState('');
  const [isLegacy, setIsLegacy] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialItem) {
      setType(initialItem.type);
      setSaveMode(
        initialItem.type === 'mold'
          ? 'mold'
          : initialItem.type === 'po'
          ? 'po'
          : 'board'
      );
      setUserPickedMode(true);
      setFullName(initialItem.full_name);
      setBoardCode(initialItem.board_code);
      setMoldCode(initialItem.mold_code || '');
      setRefValue(initialItem.ref_value || '');
      setExportedAt(initialItem.exported_at || new Date().toISOString().split('T')[0]);
      setSubfolder(initialItem.subfolder || '');
      setNote(initialItem.note || '');
      setIsLegacy(Boolean(initialItem.is_legacy));
      setImageUrl(initialItem.image_url || null);
      setFileSizeBytes(initialItem.file_size_bytes || null);
    } else {
      const guessed = guessInitialMode(defaultSubfolder);
      setType(guessed === 'both' ? 'board' : guessed);
      setSaveMode(guessed);
      setUserPickedMode(Boolean(defaultSubfolder));
      setFullName('');
      setBoardCode('');
      setMoldCode('');
      setRefValue('');
      setExportedAt(defaultDate || new Date().toISOString().split('T')[0]);
      setSubfolder(defaultSubfolder || '');
      setBoardSubfolder(
        defaultSubfolder && guessInitialMode(defaultSubfolder) === 'board'
          ? defaultSubfolder
          : DEFAULT_BOARD_FOLDER
      );
      setMoldSubfolder(
        defaultSubfolder && guessInitialMode(defaultSubfolder) === 'mold'
          ? defaultSubfolder
          : DEFAULT_MOLD_FOLDER
      );
      setNote('');
      setIsLegacy(false);
      setImageUrl(null);
      setFileSizeBytes(null);
    }
  }, [initialItem, isOpen, defaultSubfolder, defaultDate]);

  // Tự động chọn chế độ lưu phù hợp khi người dùng nhập mã (trừ khi đã tự bấm chọn tay)
  useEffect(() => {
    if (initialItem || userPickedMode) return;
    const hasBoard = Boolean(boardCode.trim());
    const hasMold = Boolean(moldCode.trim());
    const hasPo = Boolean(refValue.trim());

    if (hasBoard && hasMold) {
      setSaveMode('both');
    } else if (hasMold && !hasBoard) {
      setSaveMode('mold');
    } else if (hasPo && !hasBoard && !hasMold) {
      setSaveMode('po');
    } else if (hasBoard) {
      setSaveMode('board');
    }
  }, [boardCode, moldCode, refValue, initialItem, userPickedMode]);

  // Hỗ trợ dán ảnh trực tiếp từ clipboard (Ctrl + V) khi đang mở dialog
  useEffect(() => {
    if (!isOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            handleProcessOrderImage(file);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, exportedAt, subfolder, boardCode, moldCode]);

  // Xử lý nén và tải ảnh đơn xuất
  const handleProcessOrderImage = async (file: File) => {
    setIsUploadingImage(true);
    try {
      const optimized = await optimizeImage(file, {
        maxWidth: 1920,
        maxHeight: 1920,
        quality: 0.85,
        outputFormat: 'image/webp',
      });

      const folderArr = [
        exportedAt.slice(0, 4),
        exportedAt.slice(0, 7),
        exportedAt.slice(5, 10),
        subfolder.trim() || undefined,
      ].filter(Boolean) as string[];

      const cleanCode = (boardCode.trim() || moldCode.trim() || 'don-xuat').toLowerCase();
      const uploadedUrl = await uploadExportImage(
        optimized.blob,
        optimized.dataUrl,
        `don_xuat_${cleanCode}`,
        folderArr
      );

      setImageUrl(uploadedUrl);
      setFileSizeBytes(optimized.optimizedSize);
    } catch (err: unknown) {
      console.error('Lỗi khi tải ảnh đơn xuất:', err);
      alert('Không thể xử lý ảnh đơn xuất: ' + ((err as Error)?.message || 'Lỗi không xác định'));
    } finally {
      setIsUploadingImage(false);
    }
  };

  // Phân tích tự động khi gõ tên file
  const handleNameChange = (val: string) => {
    setFullName(val);
    if (!initialItem) {
      if (!val.trim()) {
        setBoardCode('');
        setMoldCode('');
        setRefValue('');
        return;
      }
      const parsed = parseTaskTitle(val);
      if (parsed.board_code) setBoardCode(parsed.board_code);
      if (parsed.mold_code) setMoldCode(parsed.mold_code);
      if (parsed.ref_value) setRefValue(parsed.ref_value);
    }
  };

  const hasAnyIdentifier = Boolean(
    boardCode.trim() || moldCode.trim() || refValue.trim() || fullName.trim()
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAnyIdentifier || !isAdmin) return;

    const cleanBoard = boardCode.trim();
    const cleanMold = moldCode.trim();
    const cleanPo = refValue.trim();
    const cleanFullName = fullName.trim() || cleanBoard || cleanMold || cleanPo;

    setIsSubmitting(true);
    try {
      // Nếu đang chỉnh sửa 1 dòng đã có
      if (initialItem) {
        const finalType: ExportType =
          saveMode === 'mold' ? 'mold' : saveMode === 'po' ? 'po' : 'board';
        await onSave(
          [
            {
              type: finalType,
              board_code: cleanBoard,
              mold_code: cleanMold || undefined,
              ref_kind: cleanPo ? 'po' : undefined,
              ref_value: cleanPo || undefined,
              full_name: cleanFullName,
              exported_at: exportedAt,
              subfolder: subfolder.trim() || undefined,
              image_url: imageUrl,
              file_size_bytes: fileSizeBytes,
              is_legacy: isLegacy,
              note: note.trim() || undefined,
            },
          ],
          initialItem.id
        );
        onOpenChange(false);
        return;
      }

      // Tạo mới: nếu chọn tách riêng Bảng & Khuôn vào 2 thư mục
      if (saveMode === 'both' && cleanBoard && cleanMold) {
        const records: ExportFormData[] = [
          {
            type: 'board',
            board_code: cleanBoard,
            mold_code: cleanMold,
            ref_kind: cleanPo ? 'po' : undefined,
            ref_value: cleanPo || undefined,
            full_name: cleanFullName,
            exported_at: exportedAt,
            subfolder: boardSubfolder.trim() || DEFAULT_BOARD_FOLDER,
            image_url: imageUrl,
            file_size_bytes: fileSizeBytes,
            is_legacy: isLegacy,
            note: note.trim() || 'Xuất Bảng (tách riêng từ đơn Bảng + Khuôn)',
          },
          {
            type: 'mold',
            board_code: cleanBoard,
            mold_code: cleanMold,
            ref_kind: cleanPo ? 'po' : undefined,
            ref_value: cleanPo || undefined,
            full_name: cleanFullName,
            exported_at: exportedAt,
            subfolder: moldSubfolder.trim() || DEFAULT_MOLD_FOLDER,
            image_url: imageUrl,
            file_size_bytes: fileSizeBytes,
            is_legacy: false,
            note: note.trim() || 'Xuất Khuôn dao (tách riêng từ đơn Bảng + Khuôn)',
          },
        ];
        await onSave(records);
        onOpenChange(false);
        return;
      }

      // Tạo mới 1 dòng duy nhất (Bảng, Khuôn, hoặc PO)
      const resolvedType: ExportType =
        saveMode === 'mold'
          ? 'mold'
          : saveMode === 'po'
          ? 'po'
          : !cleanBoard && cleanMold
          ? 'mold'
          : type === 'image'
          ? 'image'
          : 'board';

      const defaultFolderForSingle =
        subfolder.trim() ||
        (resolvedType === 'mold'
          ? DEFAULT_MOLD_FOLDER
          : resolvedType === 'board'
          ? DEFAULT_BOARD_FOLDER
          : undefined);

      await onSave([
        {
          type: resolvedType,
          board_code: cleanBoard,
          mold_code: cleanMold || undefined,
          ref_kind: cleanPo ? 'po' : undefined,
          ref_value: cleanPo || undefined,
          full_name: cleanFullName,
          exported_at: exportedAt,
          subfolder: defaultFolderForSingle,
          image_url: imageUrl,
          file_size_bytes: fileSizeBytes,
          is_legacy: isLegacy,
          note: note.trim() || undefined,
        },
      ]);
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>
              {initialItem ? 'Chỉnh Sửa Dòng Xuất Khuôn Bảng' : 'Ghi Nhận Xuất Khuôn Bảng Mới'}
            </DialogTitle>
            <DialogDescription>
              Lưu trữ thông tin xuất bảng/khuôn (không bắt buộc nhập Mã Bảng khi chỉ xuất khuôn).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3 text-xs">
            {/* Tên đầy đủ */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground flex items-center justify-between">
                <span>Tên đầy đủ của file xuất</span>
                <span className="text-[10px] text-muted-foreground font-normal">
                  (Dán tên file để tự bóc tách mã)
                </span>
              </label>
              <Input
                value={fullName}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="VD: 15299-W2 VL-4560 FTS81689"
                className="font-mono text-xs"
              />
            </div>

            {/* Các trường mã cụ thể (không bắt buộc Mã Bảng) */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-foreground">
                  Mã Bảng
                </label>
                <Input
                  value={boardCode}
                  onChange={(e) => setBoardCode(e.target.value)}
                  placeholder="15299-W2"
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-foreground">Mã Khuôn</label>
                <Input
                  value={moldCode}
                  onChange={(e) => setMoldCode(e.target.value)}
                  placeholder="VL-4560"
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-foreground">Số PO</label>
                <Input
                  value={refValue}
                  onChange={(e) => setRefValue(e.target.value)}
                  placeholder="22144368"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            {/* Chọn loại xuất & cách tách thư mục */}
            <div className="space-y-2 p-2.5 rounded-xl border border-[var(--border)] bg-track/50">
              <div className="text-[11px] font-medium text-muted-text">
                Loại xuất & Thư mục lưu trữ
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {!initialItem && (
                  <button
                    type="button"
                    disabled={!boardCode.trim() || !moldCode.trim()}
                    onClick={() => {
                      setSaveMode('both');
                      setUserPickedMode(true);
                    }}
                    className={`h-8 px-2 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1 border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                      saveMode === 'both'
                        ? 'bg-selected text-selected-text border-[var(--border-strong)]'
                        : 'bg-surface text-muted-text border-[var(--border)] hover:text-text'
                    }`}
                    title="Tách thành 2 dòng: Bảng lưu vào thư mục Xuất Bảng, Khuôn lưu vào thư mục Xuất Khuôn"
                  >
                    <Split className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="truncate">Bảng + Khuôn</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSaveMode('board');
                    setUserPickedMode(true);
                  }}
                  className={`h-8 px-2 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1 border transition-colors ${
                    saveMode === 'board'
                      ? 'bg-selected text-selected-text border-[var(--border-strong)]'
                      : 'bg-surface text-muted-text border-[var(--border)] hover:text-text'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-dot-board shrink-0" />
                  <span>Chỉ Bảng</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSaveMode('mold');
                    setUserPickedMode(true);
                  }}
                  className={`h-8 px-2 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1 border transition-colors ${
                    saveMode === 'mold'
                      ? 'bg-selected text-selected-text border-[var(--border-strong)]'
                      : 'bg-surface text-muted-text border-[var(--border)] hover:text-text'
                  }`}
                >
                  <Box className="w-3.5 h-3.5 text-dot-mold shrink-0" />
                  <span>Chỉ Khuôn</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSaveMode('po');
                    setUserPickedMode(true);
                  }}
                  className={`h-8 px-2 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1 border transition-colors ${
                    saveMode === 'po'
                      ? 'bg-selected text-selected-text border-[var(--border-strong)]'
                      : 'bg-surface text-muted-text border-[var(--border)] hover:text-text'
                  }`}
                >
                  <Hash className="w-3.5 h-3.5 text-dot-po shrink-0" />
                  <span>Chỉ PO</span>
                </button>
              </div>

              {/* Ô nhập tên thư mục tương ứng */}
              {!initialItem && saveMode === 'both' ? (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="space-y-1">
                    <label className="text-[10.5px] text-muted-text flex items-center gap-1">
                      <Folder className="w-3 h-3 text-dot-board" />
                      <span>Thư mục Xuất Bảng</span>
                    </label>
                    <Input
                      value={boardSubfolder}
                      onChange={(e) => setBoardSubfolder(e.target.value)}
                      placeholder="Xuất Bảng"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10.5px] text-muted-text flex items-center gap-1">
                      <Folder className="w-3 h-3 text-dot-mold" />
                      <span>Thư mục Xuất Khuôn</span>
                    </label>
                    <Input
                      value={moldSubfolder}
                      onChange={(e) => setMoldSubfolder(e.target.value)}
                      placeholder="Xuất Khuôn"
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1 pt-1">
                  <label className="text-[10.5px] text-muted-text flex items-center gap-1">
                    <Folder className="w-3 h-3 text-subtle" />
                    <span>Thư mục con (tùy chọn)</span>
                  </label>
                  <Input
                    value={subfolder}
                    onChange={(e) => setSubfolder(e.target.value)}
                    placeholder={
                      saveMode === 'mold'
                        ? 'Xuất Khuôn'
                        : saveMode === 'po'
                        ? 'PO'
                        : 'Xuất Bảng'
                    }
                    className="h-8 text-xs"
                  />
                </div>
              )}
            </div>

            {/* Đánh dấu Bảng đã xuất từ trước (hồ sơ cũ) */}
            <div className="p-2.5 rounded-lg border border-border/60 bg-secondary/30 hover:bg-secondary/50 transition-colors">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isLegacy}
                  onChange={(e) => setIsLegacy(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer shrink-0"
                />
                <div className="text-[11px] leading-snug">
                  <span className="font-semibold text-foreground">
                    Bảng này đã xuất từ trước (hồ sơ cũ)
                  </span>
                  <span className="block text-[10px] text-muted-foreground mt-0.5">
                    Hệ thống sẽ ghi nhận nhãn <strong>"Đã xuất trước đây"</strong> trong bảng tra cứu mà không phụ thuộc ngày tháng.
                  </span>
                </div>
              </label>
            </div>

            {/* ĐÍNH KÈM ẢNH ĐƠN XUẤT ĐỐI CHIẾU */}
            <div className="space-y-1.5 p-3 rounded-xl border border-emerald-500/30 bg-emerald-950/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                  <FileImage className="w-4 h-4" />
                  <span>Ảnh Đơn Xuất Kèm Theo (Phiếu Xuất Đối Chiếu)</span>
                </div>
                {imageUrl && fileSizeBytes && (
                  <span className="text-[10px] font-mono text-muted-foreground">
                    {formatBytes(fileSizeBytes)} • WebP
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) handleProcessOrderImage(e.target.files[0]);
                }}
              />

              {isUploadingImage ? (
                <div className="p-3 text-center rounded-lg bg-card/60 border border-border/50 text-xs flex items-center justify-center gap-2 text-muted-foreground">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                  <span>Đang nén và tải ảnh đơn xuất...</span>
                </div>
              ) : imageUrl ? (
                <div className="flex items-center justify-between p-2 rounded-lg bg-card/80 border border-border/50">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={imageUrl}
                      alt="Đơn xuất"
                      className="w-10 h-10 object-cover rounded-lg border border-border/60 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground text-xs truncate">
                        Đã đính kèm ảnh đơn xuất
                      </div>
                      <div className="text-[10px] text-emerald-400 font-mono">
                        Nén WebP nét căng để đối chiếu
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                    >
                      Đổi ảnh
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setImageUrl(null);
                        setFileSizeBytes(null);
                      }}
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                      title="Xóa ảnh đơn xuất"
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="p-3 border border-dashed border-emerald-500/40 hover:border-emerald-500 rounded-lg text-center cursor-pointer bg-card/20 hover:bg-card/40 transition-all text-xs"
                >
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <UploadCloud className="w-4 h-4 text-emerald-400" />
                    <span>
                      Bấm chọn ảnh hoặc ấn{' '}
                      <kbd className="px-1 py-0.2 rounded bg-muted font-mono text-[10px]">Ctrl+V</kbd>{' '}
                      để dán ảnh đơn xuất
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Ngày xuất */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Ngày xuất xưởng</label>
              <Input
                type="date"
                value={exportedAt}
                onChange={(e) => setExportedAt(e.target.value)}
                required
                className="font-mono text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting || isUploadingImage}
              className="text-xs"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="gradient"
              disabled={isSubmitting || isUploadingImage || !hasAnyIdentifier}
              className="text-xs"
            >
              {isSubmitting
                ? 'Đang lưu...'
                : initialItem
                ? 'Cập nhật'
                : saveMode === 'both' && boardCode.trim() && moldCode.trim()
                ? 'Ghi nhận (Tách 2 thư mục)'
                : 'Ghi nhận xuất'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
