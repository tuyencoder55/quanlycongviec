import React, { useState, useMemo, useEffect, useRef } from 'react';
import type { ExportItem } from '../types';
import type { AccountPermissions } from '../../auth/types';
import { FolderItemCard } from './folder-item-card';
import { FileItemCard } from './file-item-card';
import { ImageUploadModal } from './image-upload-modal';
import { ImageLightboxModal } from './image-lightbox-modal';
import { MoveFilesModal } from './move-files-modal';
import { useExports } from '../hooks/use-exports';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../../components/ui/dialog';
import {
  Folder,
  FolderPlus,
  FolderInput,
  ArrowLeft,
  ChevronRight,
  HardDrive,
  Plus,
  FileImage,
  FileText,
  Trash2,
  X,
  ArrowDownToLine,
  Pencil,
} from 'lucide-react';

interface FolderExplorerViewProps {
  items: ExportItem[];
  isAdmin: boolean;
  permissions?: AccountPermissions;
  onEdit?: (item: ExportItem) => void;
  onDelete?: (id: string) => void;
  onNewExportInFolder?: (subfolder?: string, date?: string) => void;
  targetPath?: string[];
  highlightItemId?: string | null;
  revealTrigger?: number;
  onPathChange?: (path: string[]) => void;
}

export const FolderExplorerView: React.FC<FolderExplorerViewProps> = ({
  items,
  isAdmin,
  permissions,
  onEdit,
  onDelete,
  onNewExportInFolder,
  targetPath,
  highlightItemId,
  revealTrigger,
  onPathChange,
}) => {
  const canUpload = permissions ? permissions.can_upload_files : isAdmin;
  const canCreate = permissions ? permissions.can_create_export : isAdmin;
  const canEdit = permissions ? permissions.can_edit : isAdmin;
  const canDelete = permissions ? permissions.can_delete : isAdmin;
  const { updateExport, batchUpdateExports, batchDeleteExports, deleteFolderExports, refetch } = useExports();

  // Đường dẫn hiện tại: [] = Root, ['2026'], ['2026', '2026-10'], ['2026', '2026-10', '10-15'], ['2026', '2026-10', '10-15', 'bestway']
  const hasRestoredPathRef = useRef<boolean>(false);
  const [currentPath, setCurrentPath] = useState<string[]>(() => {
    if (targetPath && targetPath.length > 0) {
      hasRestoredPathRef.current = true;
      return targetPath;
    }
    // Ưu tiên giữ nguyên thư mục anh đang mở trước khi F5 tải lại trang
    if (typeof window !== 'undefined') {
      try {
        const savedPath = localStorage.getItem('nexus_explorer_last_path');
        if (savedPath) {
          const parsed = JSON.parse(savedPath);
          if (Array.isArray(parsed)) {
            hasRestoredPathRef.current = true;
            return parsed;
          }
        }
      } catch {}
    }
    if (items.length > 0) {
      hasRestoredPathRef.current = true;
      const latestDate = items[0].exported_at; // YYYY-MM-DD
      const year = latestDate.slice(0, 4);
      const month = latestDate.slice(0, 7);
      return [year, month];
    }
    const today = new Date().toISOString().slice(0, 10);
    const year = today.slice(0, 4);
    const month = today.slice(0, 7);
    return [year, month];
  });

  // Nếu lần đầu mở chưa có đường dẫn lưu sẵn và items vừa tải xong từ Supabase → nhảy sang tháng mới nhất có dữ liệu
  useEffect(() => {
    if (hasRestoredPathRef.current) return;
    if (items.length > 0) {
      const latestDate = (items[0].exported_at || '').replace(/\//g, '-').slice(0, 10);
      if (latestDate.length >= 7) {
        hasRestoredPathRef.current = true;
        setCurrentPath([latestDate.slice(0, 4), latestDate.slice(0, 7)]);
      }
    }
  }, [items]);

  // Tự động nhảy tới thư mục mục tiêu khi người dùng bấm "Mở thư mục" từ bảng
  useEffect(() => {
    if (targetPath && targetPath.length > 0) {
      hasRestoredPathRef.current = true;
      setCurrentPath(targetPath);
    }
  }, [targetPath, revealTrigger]);

  // Thông báo thay đổi đường dẫn cho component cha & lưu lại để F5 không bị nhảy sang tháng khác
  useEffect(() => {
    onPathChange?.(currentPath);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('nexus_explorer_last_path', JSON.stringify(currentPath));
      } catch {}
    }
  }, [currentPath, onPathChange]);

  // Danh sách các file được chọn (checkbox / quét chuột)
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  // Khi chuyển thư mục thì xóa danh sách đã chọn
  useEffect(() => {
    setSelectedFileIds([]);
  }, [currentPath]);

  // Modal tạo thư mục mới
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Modal di chuyển file
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);

  // Kéo file vào Thư mục gốc khi đang ở trong thư mục con
  const [isOverRootDrop, setIsOverRootDrop] = useState(false);

  // Modal tải & nén ảnh
  const [isImageUploadOpen, setIsImageUploadOpen] = useState(false);

  // Modal xem ảnh phóng to toàn màn hình (Lightbox)
  const [viewingImage, setViewingImage] = useState<ExportItem | null>(null);

  // Menu ngữ cảnh chuột phải trên Folder
  const [folderContextMenu, setFolderContextMenu] = useState<{
    x: number;
    y: number;
    isOpen: boolean;
    name: string;
    type: 'year' | 'month' | 'day' | 'subfolder';
    itemCount: number;
  } | null>(null);

  // Modal xác nhận xóa Thư mục khỏi Database
  const [folderToDelete, setFolderToDelete] = useState<{
    name: string;
    type: 'year' | 'month' | 'day' | 'subfolder';
    itemCount: number;
  } | null>(null);
  const [isDeleteFolderOpen, setIsDeleteFolderOpen] = useState(false);
  const [isDeletingFolder, setIsDeletingFolder] = useState(false);

  // Modal đổi tên Thư mục (đồng bộ cả Supabase & localStorage)
  const [folderToRename, setFolderToRename] = useState<{
    name: string;
    type: 'year' | 'month' | 'day' | 'subfolder';
    itemCount: number;
  } | null>(null);
  const [isRenameFolderOpen, setIsRenameFolderOpen] = useState(false);
  const [renameFolderValue, setRenameFolderValue] = useState('');
  const [isRenamingFolder, setIsRenamingFolder] = useState(false);
  const [renameError, setRenameError] = useState('');

  // Quét chuột chọn nhiều file (Marquee / Rubber-band selection như trên PC)
  const [selectionBox, setSelectionBox] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  } | null>(null);
  const isMouseDownRef = useRef<boolean>(false);
  const fileListContainerRef = useRef<HTMLDivElement>(null);

  // Lưu trữ các thư mục người dùng tự tạo trên trình duyệt (giữ lại kể cả khi F5)
  const [customYears, setCustomYears] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nexus_custom_years');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  const [customMonths, setCustomMonths] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nexus_custom_months');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  const [customDays, setCustomDays] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nexus_custom_days');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  const [customFolders, setCustomFolders] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nexus_custom_folders');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  // Menu ngữ cảnh chuột phải trên vùng nền (Context Menu phong cách Windows Desktop)
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    isOpen: boolean;
  }>({ x: 0, y: 0, isOpen: false });

  // Đóng Context Menu khi click chuột ra ngoài hoặc ấn phím Esc
  useEffect(() => {
    const handleCloseMenu = () => {
      setContextMenu((prev) => (prev.isOpen ? { ...prev, isOpen: false } : prev));
      setFolderContextMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseMenu();
      }
    };

    window.addEventListener('click', handleCloseMenu);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleCloseMenu);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Lắng nghe mouseup toàn cục để kết thúc quét chuột
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (isMouseDownRef.current) {
        isMouseDownRef.current = false;
        setSelectionBox(null);
      }
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, []);

  // Bắt sự kiện dán ảnh trực tiếp từ clipboard (Ctrl + V) trên trang Explorer
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (isNewFolderOpen || isImageUploadOpen || viewingImage || isMoveModalOpen || isDeleteFolderOpen || isRenameFolderOpen) return;
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          setIsImageUploadOpen(true);
          break;
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isNewFolderOpen, isImageUploadOpen, viewingImage, isMoveModalOpen, isDeleteFolderOpen]);

  // Bắt sự kiện chuột phải trên vùng trống nền Explorer
  const handleContainerContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    setFolderContextMenu(null);
    const menuWidth = 220;
    const menuHeight = 180;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 10);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 10);
    setContextMenu({ x, y, isOpen: true });
  };

  // Bắt sự kiện chuột phải trực tiếp vào thẻ Thư mục
  const handleFolderContextMenu = (
    e: React.MouseEvent,
    name: string,
    type: 'year' | 'month' | 'day' | 'subfolder',
    itemCount: number
  ) => {
    e.preventDefault();
    e.stopPropagation();

    setContextMenu((prev) => ({ ...prev, isOpen: false }));
    const menuWidth = 220;
    const menuHeight = 160;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 10);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 10);
    setFolderContextMenu({
      x,
      y,
      isOpen: true,
      name,
      type,
      itemCount,
    });
  };

  // Lọc items theo đường dẫn hiện tại
  const level = currentPath.length;
  const currentYear = currentPath[0];
  const currentMonth = currentPath[1];
  const currentDay = currentPath[2];
  const currentSubfolder = currentPath[3];

  // Danh sách các năm có trong dữ liệu + năm người dùng tự tạo
  const availableYears = useMemo(() => {
    const set = new Set<string>();
    customYears.forEach((y) => set.add(y));
    items.forEach((item) => {
      if (item.exported_at) {
        const d = item.exported_at.replace(/\//g, '-').slice(0, 10);
        if (d.length >= 4) set.add(d.slice(0, 4));
      }
    });
    if (set.size === 0) set.add(new Date().getFullYear().toString());
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [items, customYears]);

  // Danh sách các tháng trong năm được chọn + tháng tự tạo
  const availableMonths = useMemo(() => {
    if (!currentYear) return [];
    const set = new Set<string>();
    customMonths.forEach((m) => {
      if (m.startsWith(currentYear)) set.add(m);
    });
    items.forEach((item) => {
      if (item.exported_at) {
        const d = item.exported_at.replace(/\//g, '-').slice(0, 10);
        if (d.startsWith(currentYear) && d.length >= 7) {
          set.add(d.slice(0, 7));
        }
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [items, currentYear, customMonths]);

  // Danh sách các ngày trong tháng được chọn + ngày tự tạo (chỉ lấy đúng ngày thuộc tháng đang mở)
  const availableDays = useMemo(() => {
    if (!currentMonth) return [];
    const map = new Map<string, number>();
    const monthNum = currentMonth.slice(5, 7); // VD: '11' hoặc '12'

    // Thêm các ngày người dùng tự tạo thuộc đúng tháng đang mở
    customDays.forEach((d) => {
      if (d.length >= 10) {
        if (!d.startsWith(currentMonth)) return;
        const tag = d.slice(5, 10);
        if (!map.has(tag)) map.set(tag, 0);
      } else {
        const tag = d.includes('-') && d.length === 5 ? d : d.slice(5, 10);
        if (tag.startsWith(`${monthNum}-`) && !map.has(tag)) {
          map.set(tag, 0);
        }
      }
    });

    items.forEach((item) => {
      if (item.exported_at) {
        const d = item.exported_at.replace(/\//g, '-').slice(0, 10);
        if (d.startsWith(currentMonth) && d.length >= 10) {
          const dayTag = d.slice(5, 10);
          map.set(dayTag, (map.get(dayTag) || 0) + 1);
        }
      }
    });
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dayTag, count]) => ({ dayTag, count }));
  }, [items, currentMonth, customDays]);

  // Các thư mục con và file trong ngày được chọn
  const dayContents = useMemo(() => {
    if (!currentMonth || !currentDay) return { subfolders: [], directFiles: [] };
    const fullDate = `${currentMonth.slice(0, 4)}-${currentDay}`; // YYYY-MM-DD
    const dayItems = items.filter((item) => {
      const d = (item.exported_at || '').replace(/\//g, '-').slice(0, 10);
      return d === fullDate;
    });

    const subfolderMap = new Map<string, number>();
    const directFiles: ExportItem[] = [];

    // Thêm các custom folder người dùng vừa tạo
    customFolders.forEach((f) => subfolderMap.set(f, 0));

    dayItems.forEach((item) => {
      if (item.subfolder && item.subfolder.trim()) {
        const folderName = item.subfolder.trim();
        subfolderMap.set(folderName, (subfolderMap.get(folderName) || 0) + 1);
      } else {
        directFiles.push(item);
      }
    });

    // Sắp xếp file mới tạo nhất lên đầu
    directFiles.sort((a, b) => {
      const timeA = new Date(a.created_at || a.exported_at).getTime();
      const timeB = new Date(b.created_at || b.exported_at).getTime();
      return timeB - timeA;
    });

    const subfolders = Array.from(subfolderMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({
        name,
        count,
      }));

    return { subfolders, directFiles };
  }, [items, currentMonth, currentDay, customFolders]);

  // Các file khi đã vào sâu trong thư mục con
  const subfolderFiles = useMemo(() => {
    if (!currentMonth || !currentDay || !currentSubfolder) return [];
    const fullDate = `${currentMonth.slice(0, 4)}-${currentDay}`;
    return items
      .filter((item) => {
        const d = (item.exported_at || '').replace(/\//g, '-').slice(0, 10);
        return (
          d === fullDate &&
          item.subfolder &&
          item.subfolder.toLowerCase() === currentSubfolder.toLowerCase()
        );
      })
      .sort((a, b) => {
        const timeA = new Date(a.created_at || a.exported_at).getTime();
        const timeB = new Date(b.created_at || b.exported_at).getTime();
        return timeB - timeA;
      });
  }, [items, currentMonth, currentDay, currentSubfolder]);

  // Điều hướng
  const handleNavigateUp = () => {
    if (currentPath.length > 0) {
      setCurrentPath((prev) => prev.slice(0, -1));
    }
  };

  const handleNavigateToBreadcrumb = (index: number) => {
    if (index === -1) {
      setCurrentPath([]); // Về thư mục Gốc
    } else {
      setCurrentPath((prev) => prev.slice(0, index + 1));
    }
  };

  // Tạo thư mục linh hoạt theo cấp hiện tại
  const handleCreateFolder = () => {
    const rawName = newFolderName.trim();
    if (!rawName) return;

    if (level === 0) {
      const yearStr = rawName.slice(0, 4);
      if (!customYears.includes(yearStr)) {
        const updated = [...customYears, yearStr];
        setCustomYears(updated);
        localStorage.setItem('nexus_custom_years', JSON.stringify(updated));
      }
      setCurrentPath([yearStr]);
      setNewFolderName('');
      setIsNewFolderOpen(false);
      return;
    }

    if (level === 1) {
      let monthStr = rawName;
      if (!monthStr.includes('-')) {
        const padded = monthStr.padStart(2, '0');
        monthStr = `${currentYear}-${padded}`;
      }
      if (!customMonths.includes(monthStr)) {
        const updated = [...customMonths, monthStr];
        setCustomMonths(updated);
        localStorage.setItem('nexus_custom_months', JSON.stringify(updated));
      }
      setCurrentPath([currentYear, monthStr]);
      setNewFolderName('');
      setIsNewFolderOpen(false);
      return;
    }

    if (level === 2) {
      let dayStr = rawName;
      if (dayStr.length <= 2) {
        const monthNum = currentMonth.slice(5, 7);
        dayStr = `${monthNum}-${dayStr.padStart(2, '0')}`;
      }
      if (!customDays.includes(dayStr)) {
        const updated = [...customDays, dayStr];
        setCustomDays(updated);
        localStorage.setItem('nexus_custom_days', JSON.stringify(updated));
      }
      setCurrentPath([currentYear, currentMonth, dayStr]);
      setNewFolderName('');
      setIsNewFolderOpen(false);
      return;
    }

    if (level >= 3) {
      if (!customFolders.includes(rawName)) {
        const updated = [...customFolders, rawName];
        setCustomFolders(updated);
        localStorage.setItem('nexus_custom_folders', JSON.stringify(updated));
      }
      setCurrentPath([currentYear, currentMonth, currentDay, rawName]);
      setNewFolderName('');
      setIsNewFolderOpen(false);
    }
  };

  // Tiêu đề và placeholder gợi ý tương ứng cho từng cấp
  const modalInfo = useMemo(() => {
    if (level === 0) {
      return {
        title: 'Tạo Thư Mục Năm Mới',
        desc: 'Nhập số năm bạn muốn tạo để phân loại hồ sơ xuất xưởng.',
        label: 'Năm:',
        placeholder: 'VD: 2027, 2025...',
        suggestions: ['2027', '2026', '2025'],
        btnText: 'Tạo Thư Mục Năm',
      };
    }
    if (level === 1) {
      return {
        title: `Tạo Thư Mục Tháng Mới (Năm ${currentYear})`,
        desc: `Thư mục tháng sẽ thuộc năm ${currentYear}. Bạn có thể nhập số tháng (ví dụ 11) hoặc định dạng YYYY-MM.`,
        label: 'Tháng:',
        placeholder: `VD: ${currentYear}-11 hoặc 11`,
        suggestions: [`${currentYear}-11`, `${currentYear}-12`, `${currentYear}-09`],
        btnText: 'Tạo Thư Mục Tháng',
      };
    }
    if (level === 2) {
      const monthNum = currentMonth ? currentMonth.slice(5, 7) : '10';
      return {
        title: `Tạo Thư Mục Ngày Mới (Tháng ${currentMonth})`,
        desc: `Thư mục ngày sẽ nằm trong ${currentMonth}. Bạn có thể nhập ngày trong tháng (ví dụ 16).`,
        label: 'Ngày (MM-DD):',
        placeholder: `VD: ${monthNum}-16 hoặc 16`,
        suggestions: [`${monthNum}-16`, `${monthNum}-17`, `${monthNum}-18`, `${monthNum}-20`],
        btnText: 'Tạo Thư Mục Ngày',
      };
    }
    return {
      title: `Tạo Thư Mục Con (Ngày ${currentDay})`,
      desc: `Thư mục con sẽ nằm trong ngày ${currentDay} (${currentMonth}). Anh có thể tự đặt tên tùy ý.`,
      label: 'Tên thư mục con:',
      placeholder: 'VD: bestway, chiều, sáng, ca 1...',
      suggestions: ['bestway', 'chiều', 'sáng', 'gấp', 'khách A'],
      btnText: 'Tạo Thư Mục Con',
    };
  }, [level, currentYear, currentMonth, currentDay]);

  // Tách riêng File PDF và File Ảnh trong Ngày
  const dayPdfs = useMemo(
    () => dayContents.directFiles.filter((f) => f.type !== 'image' && !f.image_url),
    [dayContents.directFiles]
  );
  const dayImages = useMemo(
    () => dayContents.directFiles.filter((f) => f.type === 'image' || Boolean(f.image_url)),
    [dayContents.directFiles]
  );

  // Tách riêng File PDF và File Ảnh trong Thư mục con
  const subfolderPdfs = useMemo(
    () => subfolderFiles.filter((f) => f.type !== 'image' && !f.image_url),
    [subfolderFiles]
  );
  const subfolderImages = useMemo(
    () => subfolderFiles.filter((f) => f.type === 'image' || Boolean(f.image_url)),
    [subfolderFiles]
  );

  // Xử lý chọn/bỏ chọn từng file (hỗ trợ Shift+Click dải file)
  const handleToggleSelectFile = (id: string, shiftKey: boolean, currentList: ExportItem[]) => {
    if (shiftKey && selectedFileIds.length > 0) {
      const lastSelectedId = selectedFileIds[selectedFileIds.length - 1];
      const lastIndex = currentList.findIndex((f) => f.id === lastSelectedId);
      const currentIndex = currentList.findIndex((f) => f.id === id);
      if (lastIndex !== -1 && currentIndex !== -1) {
        const start = Math.min(lastIndex, currentIndex);
        const end = Math.max(lastIndex, currentIndex);
        const rangeIds = currentList.slice(start, end + 1).map((f) => f.id);
        setSelectedFileIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
        return;
      }
    }

    setSelectedFileIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Chọn tất cả / Bỏ chọn tất cả file ở view hiện tại
  const handleSelectAllFiles = (files: ExportItem[]) => {
    const allIds = files.map((f) => f.id);
    const isAllSelected = allIds.length > 0 && allIds.every((id) => selectedFileIds.includes(id));
    if (isAllSelected) {
      setSelectedFileIds([]);
    } else {
      setSelectedFileIds(allIds);
    }
  };

  // ==========================================
  // XỬ LÝ KÉO THẢ CHUỘT (HTML5 DRAG AND DROP)
  // ==========================================

  // Bắt đầu kéo 1 file hoặc nhóm file đã chọn
  const handleDragStartItem = (e: React.DragEvent, item: ExportItem) => {
    let idsToDrag = selectedFileIds;
    if (!selectedFileIds.includes(item.id)) {
      idsToDrag = [item.id];
      setSelectedFileIds([item.id]);
    }
    e.dataTransfer.setData('application/json', JSON.stringify(idsToDrag));
    e.dataTransfer.effectAllowed = 'move';
  };

  // Thả file vào một thẻ Thư mục con hoặc Thư mục Ngày
  const handleDropFilesOnFolder = async (
    droppedIds: string[],
    targetName: string,
    targetType: 'year' | 'month' | 'day' | 'subfolder'
  ) => {
    if (droppedIds.length === 0) return;

    try {
      if (targetType === 'subfolder') {
        const fullDate = `${currentMonth?.slice(0, 4)}-${currentDay}`;
        await batchUpdateExports({
          ids: droppedIds,
          updates: {
            exported_at: fullDate,
            subfolder: targetName,
          },
        });
      } else if (targetType === 'day') {
        const fullDate = `${currentYear}-${targetName}`;
        await batchUpdateExports({
          ids: droppedIds,
          updates: {
            exported_at: fullDate,
            subfolder: null,
          },
        });
      }

      await refetch();
      setSelectedFileIds([]);
    } catch (err) {
      console.error('Lỗi khi thả file vào thư mục:', err);
    }
  };

  // Xác nhận di chuyển qua Hộp thoại MoveFilesModal
  const handleConfirmMoveModal = async (targetDate: string, targetSubfolder: string | null) => {
    if (selectedFileIds.length === 0) return;

    await batchUpdateExports({
      ids: selectedFileIds,
      updates: {
        exported_at: targetDate,
        subfolder: targetSubfolder,
      },
    });

    if (targetSubfolder && !customFolders.includes(targetSubfolder)) {
      const updated = [...customFolders, targetSubfolder];
      setCustomFolders(updated);
      localStorage.setItem('nexus_custom_folders', JSON.stringify(updated));
    }

    await refetch();
    setSelectedFileIds([]);
  };

  // Xóa hàng loạt file đã chọn
  const handleBatchDelete = async () => {
    if (!canDelete || selectedFileIds.length === 0) return;
    if (window.confirm(`Anh có chắc chắn muốn xóa vĩnh viễn ${selectedFileIds.length} file đã chọn khỏi database không?`)) {
      await batchDeleteExports(selectedFileIds);
      await refetch();
      setSelectedFileIds([]);
    }
  };

  // ==========================================
  // XÓA THƯ MỤC TRIỆT ĐỂ KHỎI DATABASE
  // ==========================================
  const handleConfirmDeleteFolder = async () => {
    if (!folderToDelete || !canDelete) return;
    setIsDeletingFolder(true);
    try {
      const { name, type } = folderToDelete;
      let targetIds: string[] = [];
      let targetDate: string | undefined;
      let targetSubfolder: string | undefined;

      if (type === 'subfolder') {
        targetDate = `${currentMonth?.slice(0, 4)}-${currentDay}`;
        targetSubfolder = name;
        targetIds = items
          .filter(
            (i) =>
              (i.exported_at || '').replace(/\//g, '-').slice(0, 10) === targetDate &&
              i.subfolder?.toLowerCase() === name.toLowerCase()
          )
          .map((i) => i.id);

        const updated = customFolders.filter((f) => f.toLowerCase() !== name.toLowerCase());
        setCustomFolders(updated);
        localStorage.setItem('nexus_custom_folders', JSON.stringify(updated));
      } else if (type === 'day') {
        targetDate = `${currentYear}-${name}`;
        targetIds = items
          .filter((i) => (i.exported_at || '').replace(/\//g, '-').slice(0, 10) === targetDate)
          .map((i) => i.id);

        const updated = customDays.filter((d) => d !== name && d !== targetDate);
        setCustomDays(updated);
        localStorage.setItem('nexus_custom_days', JSON.stringify(updated));
      } else if (type === 'month') {
        targetIds = items
          .filter((i) => (i.exported_at || '').replace(/\//g, '-').startsWith(name))
          .map((i) => i.id);

        const updated = customMonths.filter((m) => m !== name);
        setCustomMonths(updated);
        localStorage.setItem('nexus_custom_months', JSON.stringify(updated));
      } else if (type === 'year') {
        targetIds = items
          .filter((i) => (i.exported_at || '').replace(/\//g, '-').startsWith(name))
          .map((i) => i.id);

        const updated = customYears.filter((y) => y !== name);
        setCustomYears(updated);
        localStorage.setItem('nexus_custom_years', JSON.stringify(updated));
      }

      // Xóa triệt để các file thuộc thư mục này khỏi Database Supabase
      await deleteFolderExports({
        ids: targetIds,
        date: targetDate,
        subfolder: targetSubfolder,
      });

      await refetch();
      setIsDeleteFolderOpen(false);
      setFolderToDelete(null);
    } catch (err) {
      console.error('Lỗi khi xóa thư mục khỏi database:', err);
      alert('Đã xảy ra lỗi khi xóa thư mục. Vui lòng thử lại.');
    } finally {
      setIsDeletingFolder(false);
    }
  };

  // ==========================================
  // ĐỔI TÊN THƯ MỤC (CẬP NHẬT CẢ SUPABASE & LOCALSTORAGE)
  // ==========================================
  const handleConfirmRenameFolder = async () => {
    if (!folderToRename || !canEdit) return;
    const rawNew = renameFolderValue.trim();
    if (!rawNew) {
      setRenameError('Vui lòng nhập tên thư mục mới.');
      return;
    }

    const { name: oldName, type } = folderToRename;
    setRenameError('');
    setIsRenamingFolder(true);

    try {
      if (type === 'subfolder') {
        if (rawNew === oldName) {
          setIsRenameFolderOpen(false);
          return;
        }
        const targetDate = `${currentMonth?.slice(0, 4)}-${currentDay}`;
        const matchingIds = items
          .filter(
            (i) =>
              (i.exported_at || '').replace(/\//g, '-').slice(0, 10) === targetDate &&
              i.subfolder?.toLowerCase() === oldName.toLowerCase()
          )
          .map((i) => i.id);

        if (matchingIds.length > 0) {
          await batchUpdateExports({
            ids: matchingIds,
            updates: { subfolder: rawNew },
          });
        }

        const updated = Array.from(
          new Set([
            ...customFolders.filter((f) => f.toLowerCase() !== oldName.toLowerCase()),
            rawNew,
          ])
        );
        setCustomFolders(updated);
        localStorage.setItem('nexus_custom_folders', JSON.stringify(updated));
      } else if (type === 'day') {
        let newDayTag = rawNew;
        if (newDayTag.length <= 2 && /^\d{1,2}$/.test(newDayTag)) {
          const monthNum = currentMonth.slice(5, 7);
          newDayTag = `${monthNum}-${newDayTag.padStart(2, '0')}`;
        }
        if (!/^\d{2}-\d{2}$/.test(newDayTag)) {
          setRenameError('Định dạng ngày không hợp lệ. Vui lòng nhập kiểu MM-DD (VD: 11-18) hoặc số ngày (VD: 18).');
          setIsRenamingFolder(false);
          return;
        }
        if (newDayTag === oldName) {
          setIsRenameFolderOpen(false);
          return;
        }

        const oldFullDate = `${currentYear}-${oldName}`;
        const newFullDate = `${currentYear}-${newDayTag}`;
        const matchingIds = items
          .filter((i) => (i.exported_at || '').replace(/\//g, '-').slice(0, 10) === oldFullDate)
          .map((i) => i.id);

        if (matchingIds.length > 0) {
          await batchUpdateExports({
            ids: matchingIds,
            updates: { exported_at: newFullDate },
          });
        }

        const updated = Array.from(
          new Set([
            ...customDays.filter((d) => d !== oldName && d !== oldFullDate),
            newDayTag,
          ])
        );
        setCustomDays(updated);
        localStorage.setItem('nexus_custom_days', JSON.stringify(updated));
      } else if (type === 'month') {
        let newMonthStr = rawNew;
        if (!newMonthStr.includes('-') && /^\d{1,2}$/.test(newMonthStr)) {
          newMonthStr = `${currentYear}-${newMonthStr.padStart(2, '0')}`;
        }
        if (!/^\d{4}-\d{2}$/.test(newMonthStr)) {
          setRenameError('Định dạng tháng không hợp lệ. Vui lòng nhập kiểu YYYY-MM (VD: 2026-12) hoặc số tháng (VD: 12).');
          setIsRenamingFolder(false);
          return;
        }
        if (newMonthStr === oldName) {
          setIsRenameFolderOpen(false);
          return;
        }

        const matchingItems = items.filter((i) =>
          (i.exported_at || '').replace(/\//g, '-').startsWith(oldName)
        );
        for (const it of matchingItems) {
          const oldDate = (it.exported_at || '').replace(/\//g, '-').slice(0, 10);
          const dayPart = oldDate.slice(8, 10) || '01';
          await updateExport({
            id: it.id,
            updates: { exported_at: `${newMonthStr}-${dayPart}` },
          });
        }

        const updated = Array.from(
          new Set([...customMonths.filter((m) => m !== oldName), newMonthStr])
        );
        setCustomMonths(updated);
        localStorage.setItem('nexus_custom_months', JSON.stringify(updated));
      } else if (type === 'year') {
        if (!/^\d{4}$/.test(rawNew)) {
          setRenameError('Định dạng năm không hợp lệ. Vui lòng nhập 4 chữ số (VD: 2026).');
          setIsRenamingFolder(false);
          return;
        }
        if (rawNew === oldName) {
          setIsRenameFolderOpen(false);
          return;
        }

        const matchingItems = items.filter((i) =>
          (i.exported_at || '').replace(/\//g, '-').startsWith(oldName)
        );
        for (const it of matchingItems) {
          const oldDate = (it.exported_at || '').replace(/\//g, '-').slice(0, 10);
          const rest = oldDate.slice(4) || '-01-01';
          await updateExport({
            id: it.id,
            updates: { exported_at: `${rawNew}${rest}` },
          });
        }

        const updated = Array.from(
          new Set([...customYears.filter((y) => y !== oldName), rawNew])
        );
        setCustomYears(updated);
        localStorage.setItem('nexus_custom_years', JSON.stringify(updated));
      }

      await refetch();
      setIsRenameFolderOpen(false);
      setFolderToRename(null);
    } catch (err) {
      console.error('Lỗi khi đổi tên thư mục:', err);
      setRenameError('Không thể đổi tên thư mục. Vui lòng thử lại.');
    } finally {
      setIsRenamingFolder(false);
    }
  };

  // ==========================================
  // XỬ LÝ QUÉT CHUỘT VẼ KHUNG CHỌN (MARQUEE)
  // ==========================================
  const handleContainerMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Chỉ nhận chuột trái
    const target = e.target as HTMLElement;
    if (
      target.closest('button') ||
      target.closest('input') ||
      target.closest('a') ||
      target.closest('[data-file-id]') ||
      target.closest('[role="dialog"]')
    ) {
      return;
    }

    isMouseDownRef.current = true;
    setSelectionBox({
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
    });
  };

  const handleContainerMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDownRef.current || !selectionBox) return;

    setSelectionBox((prev) => (prev ? { ...prev, currentX: e.clientX, currentY: e.clientY } : null));

    const boxLeft = Math.min(selectionBox.startX, e.clientX);
    const boxRight = Math.max(selectionBox.startX, e.clientX);
    const boxTop = Math.min(selectionBox.startY, e.clientY);
    const boxBottom = Math.max(selectionBox.startY, e.clientY);

    if (fileListContainerRef.current) {
      const fileElements = fileListContainerRef.current.querySelectorAll('[data-file-id]');
      const newlySelected: string[] = [];

      fileElements.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const isIntersecting = !(
          rect.right < boxLeft ||
          rect.left > boxRight ||
          rect.bottom < boxTop ||
          rect.top > boxBottom
        );

        const fileId = el.getAttribute('data-file-id');
        if (isIntersecting && fileId) {
          newlySelected.push(fileId);
        }
      });

      if (newlySelected.length > 0) {
        setSelectedFileIds((prev) => Array.from(new Set([...prev, ...newlySelected])));
      }
    }
  };

  return (
    <div
      onContextMenu={handleContainerContextMenu}
      className="flex flex-col h-full space-y-5 relative select-none"
    >
      {/* THANH THƯ MỤC (nền --surface, bo 12px, viền --border) theo DESIGN.md mục 5 */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-surface px-3 py-2 rounded-[12px] border border-[var(--border)] shrink-0">
        {/* Nhóm nút Back và Breadcrumb */}
        <div className="flex items-center gap-2 flex-1 min-w-0 overflow-x-auto">
          <button
            type="button"
            onClick={handleNavigateUp}
            disabled={currentPath.length === 0}
            className="h-[34px] w-[34px] rounded-[8px] flex items-center justify-center text-subtle hover:text-text hover:bg-row-hover shrink-0 disabled:opacity-30 transition-colors"
            title="Quay lại thư mục trước (Back)"
          >
            <ArrowLeft className="w-[16px] h-[16px]" strokeWidth={1.8} />
          </button>

          {/* Đường dẫn Cây thư mục: Gốc / 2026 / 2026-11 / 11-02 */}
          <div className="flex items-center gap-1.5 text-[13px] text-muted-text select-none flex-nowrap">
            <button
              type="button"
              onClick={() => handleNavigateToBreadcrumb(-1)}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[6px] transition-colors ${
                currentPath.length === 0
                  ? 'bg-selected text-selected-text font-medium'
                  : 'hover:text-text hover:bg-row-hover'
              }`}
            >
              <Folder className="w-[15px] h-[15px] text-subtle" strokeWidth={1.8} />
              <span>Gốc</span>
            </button>

            {currentPath.map((segment, idx) => (
              <React.Fragment key={idx}>
                <span className="text-faint select-none">/</span>
                <button
                  type="button"
                  onClick={() => handleNavigateToBreadcrumb(idx)}
                  className={`font-mono px-2.5 py-1 rounded-[6px] transition-colors truncate max-w-[140px] ${
                    idx === currentPath.length - 1
                      ? 'bg-selected text-selected-text font-semibold'
                      : 'hover:text-text hover:bg-row-hover'
                  }`}
                >
                  {segment}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Nút thao tác bên phải (nút nhỏ cao 34px, bo 10px; chỉ 1 nút màu đặc --primary) */}
        <div className="flex items-center gap-2 shrink-0">
          {canUpload && (
            <button
              type="button"
              onClick={() => setIsNewFolderOpen(true)}
              className="h-[34px] px-3 rounded-[10px] bg-surface border border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-row-hover text-[13px] font-medium text-text inline-flex items-center gap-1.5 transition-colors"
              title="Tạo thư mục mới (hoặc nhấp chuột phải)"
            >
              <FolderPlus className="w-[15px] h-[15px] text-subtle" strokeWidth={1.8} />
              <span className="hidden sm:inline">Thư mục mới</span>
            </button>
          )}

          {canUpload && (
            <button
              type="button"
              onClick={() => setIsImageUploadOpen(true)}
              className="h-[34px] px-3 rounded-[10px] bg-surface border border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-row-hover text-[13px] font-medium text-text inline-flex items-center gap-1.5 transition-colors"
              title="Tải ảnh lên thư mục này (nén WebP nét căng)"
            >
              <FileImage className="w-[15px] h-[15px] text-subtle" strokeWidth={1.8} />
              <span>Thêm ảnh</span>
            </button>
          )}

          {(canCreate || canUpload) && onNewExportInFolder && (
            <button
              type="button"
              onClick={() => {
                const date =
                  currentMonth && currentDay
                    ? `${currentMonth.slice(0, 4)}-${currentDay}`
                    : undefined;
                onNewExportInFolder(currentSubfolder, date);
              }}
              className="h-[34px] px-3.5 rounded-[10px] bg-primary hover:brightness-110 text-on-primary text-[13px] font-semibold inline-flex items-center gap-1.5 transition-all"
            >
              <Plus className="w-[15px] h-[15px]" strokeWidth={2} />
              <span>Thêm file vào đây</span>
            </button>
          )}
        </div>
      </div>

      {/* VÙNG NỘI DUNG THƯ MỤC / DANH SÁCH FILE CÓ HỖ TRỢ QUÉT CHUỘT VẼ KHUNG */}
      <div
        ref={fileListContainerRef}
        onMouseDown={handleContainerMouseDown}
        onMouseMove={handleContainerMouseMove}
        onContextMenu={handleContainerContextMenu}
        className="flex-1 min-h-0 overflow-y-auto p-4 rounded-[12px] border border-[var(--border)] bg-surface space-y-5 relative"
      >
        {/* CẤP 0: DANH SÁCH CÁC NĂM (GỐC) */}
        {level === 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-mono text-muted-foreground font-medium uppercase tracking-wider flex items-center justify-between">
              <span>Chọn Năm • 年份列表</span>
              <span className="text-[10px] text-muted-foreground font-normal">
                (Chuột phải vào thư mục để xóa khỏi database)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsNewFolderOpen(true)}
                  className="flex items-center gap-3 p-3 rounded-[12px] border border-dashed border-[var(--border-strong)] hover:border-dot-po bg-row hover:bg-row-hover text-tag-po-text transition-colors cursor-pointer select-none group"
                >
                  <div className="w-10 h-10 rounded-[10px] bg-tag-po-bg flex items-center justify-center text-tag-po-text shrink-0">
                    <FolderPlus className="w-[18px] h-[18px]" strokeWidth={1.8} />
                  </div>
                  <div className="text-left">
                    <div className="text-[13px] font-semibold text-text">
                      + Tạo năm mới
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      VD: 2027, 2028...
                    </div>
                  </div>
                </button>
              )}

              {availableYears.map((year) => (
                <FolderItemCard
                  key={year}
                  name={year}
                  type="year"
                  isAdmin={isAdmin}
                  itemCount={
                    items.filter((i) => i.exported_at && i.exported_at.startsWith(year))
                      .length
                  }
                  onClick={() => setCurrentPath([year])}
                  onFolderContextMenu={handleFolderContextMenu}
                />
              ))}
            </div>
          </div>
        )}

        {/* CẤP 1: DANH SÁCH CÁC THÁNG */}
        {level === 1 && (
          <div className="space-y-2">
            <div className="text-[11px] font-mono text-muted-foreground font-medium uppercase tracking-wider flex items-center justify-between">
              <span>Năm {currentYear} &gt; Chọn Tháng • 月份列表</span>
              <span className="text-[10px] text-muted-foreground font-normal">
                (Chuột phải vào thư mục để xóa khỏi database)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsNewFolderOpen(true)}
                  className="flex items-center gap-3 p-3 rounded-[12px] border border-dashed border-[var(--border-strong)] hover:border-dot-po bg-row hover:bg-row-hover text-tag-po-text transition-colors cursor-pointer select-none group"
                >
                  <div className="w-10 h-10 rounded-[10px] bg-tag-po-bg flex items-center justify-center text-tag-po-text shrink-0">
                    <FolderPlus className="w-[18px] h-[18px]" strokeWidth={1.8} />
                  </div>
                  <div className="text-left">
                    <div className="text-[13px] font-semibold text-text">
                      + Tạo tháng mới
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      VD: {currentYear}-11, {currentYear}-12...
                    </div>
                  </div>
                </button>
              )}

              {availableMonths.map((month) => (
                <FolderItemCard
                  key={month}
                  name={month}
                  type="month"
                  isAdmin={isAdmin}
                  itemCount={
                    items.filter((i) => i.exported_at && i.exported_at.startsWith(month))
                      .length
                  }
                  onClick={() => setCurrentPath([currentYear, month])}
                  onFolderContextMenu={handleFolderContextMenu}
                />
              ))}
            </div>
          </div>
        )}

        {/* CẤP 2: DANH SÁCH CÁC NGÀY TRONG THÁNG */}
        {level === 2 && (
          <div className="space-y-2">
            <div className="text-[11px] font-mono text-muted-foreground font-medium uppercase tracking-wider flex items-center justify-between">
              <span>Tháng {currentMonth} &gt; Chọn Ngày • 日期列表</span>
              <span className="text-[10px] text-muted-foreground font-normal">
                (Chuột phải vào thư mục ngày để xóa khỏi database)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsNewFolderOpen(true)}
                  className="flex items-center gap-3 p-3 rounded-[12px] border border-dashed border-[var(--border-strong)] hover:border-dot-po bg-row hover:bg-row-hover text-tag-po-text transition-colors cursor-pointer select-none group"
                >
                  <div className="w-10 h-10 rounded-[10px] bg-tag-po-bg flex items-center justify-center text-tag-po-text shrink-0">
                    <FolderPlus className="w-[18px] h-[18px]" strokeWidth={1.8} />
                  </div>
                  <div className="text-left">
                    <div className="text-[13px] font-semibold text-text">
                      + Tạo ngày mới
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      VD: 10-16, 10-17...
                    </div>
                  </div>
                </button>
              )}

              {availableDays.map(({ dayTag, count }) => (
                <FolderItemCard
                  key={dayTag}
                  name={dayTag}
                  type="day"
                  isAdmin={isAdmin}
                  itemCount={count}
                  onClick={() => setCurrentPath([currentYear, currentMonth, dayTag])}
                  onDropFiles={handleDropFilesOnFolder}
                  onFolderContextMenu={handleFolderContextMenu}
                />
              ))}
            </div>
          </div>
        )}

        {/* CẤP 3: BÊN TRONG THƯ MỤC NGÀY (GỒM THƯ MỤC CON, FILE PDF VÀ HÌNH ẢNH) */}
        {level === 3 && (
          <div className="space-y-5">
            {/* 1. Nhóm thư mục con (ví dụ: bestway, chiều, PO...) - Đóng vai trò Drop Target */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono text-muted-foreground font-medium uppercase tracking-wider flex items-center justify-between">
                <span>Thư Mục Con (Ngày {currentDay}) • 子目录</span>
                <span className="text-[10px] text-muted-foreground font-normal">
                  (Chuột phải vào thư mục con để xóa khỏi database)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsNewFolderOpen(true)}
                    className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-amber-500/40 hover:border-amber-400 bg-amber-500/5 hover:bg-amber-500/10 text-amber-400 transition-all duration-200 cursor-pointer select-none group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-400 group-hover:scale-105 transition-transform shrink-0">
                      <FolderPlus className="w-5 h-5" />
                    </div>
                    <div className="text-left">
                      <div className="text-xs font-semibold text-foreground group-hover:text-amber-400 transition-colors">
                        + Tạo thư mục con
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        bestway, chiều, ca 1...
                      </div>
                    </div>
                  </button>
                )}

                {dayContents.subfolders.map(({ name, count }) => (
                  <FolderItemCard
                    key={name}
                    name={name}
                    type="subfolder"
                    isAdmin={isAdmin}
                    itemCount={count}
                    onClick={() =>
                      setCurrentPath([currentYear, currentMonth, currentDay, name])
                    }
                    onDropFiles={handleDropFilesOnFolder}
                    onFolderContextMenu={handleFolderContextMenu}
                  />
                ))}
              </div>
            </div>

            {/* 2. Nhóm hình ảnh đính kèm trong ngày */}
            {dayImages.length > 0 && (
              <div className="space-y-2.5 pt-4 border-t border-[var(--border)]">
                <div className="text-[11px] font-mono text-dot-mold font-semibold uppercase tracking-wider flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FileImage className="w-3.5 h-3.5" strokeWidth={1.8} />
                    <span>Hình Ảnh Đính Kèm · Ngày {currentDay} • 图片附件</span>
                  </div>
                  <span className="text-[11px] text-subtle font-normal normal-case">
                    {dayImages.length} hình ảnh
                  </span>
                </div>
                <div className="space-y-2">
                  {dayImages.map((file) => (
                    <FileItemCard
                      key={file.id}
                      item={file}
                      isAdmin={isAdmin}
                      isSelected={selectedFileIds.includes(file.id)}
                      onToggleSelect={(id, shiftKey) =>
                        handleToggleSelectFile(id, shiftKey, dayContents.directFiles)
                      }
                      onDragStartItem={handleDragStartItem}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onViewImage={(item) => setViewingImage(item)}
                      isHighlighted={file.id === highlightItemId}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* 3. Nhóm file xuất PDF trực tiếp nằm ở thư mục ngày */}
            <div className="space-y-2.5 pt-4 border-t border-[var(--border)]">
              <div className="text-[11px] font-mono text-muted-text font-medium uppercase tracking-wider flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-pdf-text" strokeWidth={1.8} />
                  <span>File Xuất PDF · Ngày {currentDay} • PDF 文件</span>
                </div>

                <div className="flex items-center gap-3">
                  {dayPdfs.length > 0 && (
                    <label className="flex items-center gap-1.5 cursor-pointer text-muted-text hover:text-text text-[12px] font-sans normal-case select-none">
                      <input
                        type="checkbox"
                        checked={
                          dayPdfs.length > 0 &&
                          dayPdfs.every((p) => selectedFileIds.includes(p.id))
                        }
                        onChange={() => handleSelectAllFiles(dayPdfs)}
                        className="w-3.5 h-3.5 rounded-[4px] border-[var(--border-strong)] cursor-pointer accent-primary"
                      />
                      <span>Chọn tất cả ({dayPdfs.length})</span>
                    </label>
                  )}
                </div>
              </div>

              {/* Hàng tiêu đề cột thẳng hàng theo hình Dashboard đầy đủ (Dark & Light) */}
              {dayPdfs.length > 0 && (
                <div className="hidden lg:grid grid-cols-[minmax(0,1fr)_104px_96px_132px_90px_136px] items-center gap-3 px-3.5 pt-1 pb-0.5 text-[12px] text-subtle font-medium select-none">
                  <span className="pl-[86px]">Tên file</span>
                  <span>Bảng</span>
                  <span>Khuôn</span>
                  <span>PO</span>
                  <span>Ngày</span>
                  <span />
                </div>
              )}

              {dayPdfs.length === 0 && dayImages.length === 0 && dayContents.subfolders.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-xs bg-card/40 rounded-xl border border-dashed border-border space-y-2">
                  <div>Thư mục ngày {currentDay} chưa có file nào.</div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setIsImageUploadOpen(true)}
                      className="text-xs gap-1 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                    >
                      <FileImage className="w-3.5 h-3.5" />
                      <span>Thêm ảnh</span>
                    </Button>
                    {onNewExportInFolder && (
                      <Button
                        size="sm"
                        onClick={() => {
                          const date = `${currentMonth.slice(0, 4)}-${currentDay}`;
                          onNewExportInFolder(undefined, date);
                        }}
                        className="text-xs gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm file PDF</span>
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {dayPdfs.map((file) => (
                    <FileItemCard
                      key={file.id}
                      item={file}
                      isAdmin={isAdmin}
                      isSelected={selectedFileIds.includes(file.id)}
                      onToggleSelect={(id, shiftKey) =>
                        handleToggleSelectFile(id, shiftKey, dayPdfs)
                      }
                      onDragStartItem={handleDragStartItem}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onViewImage={(item) => setViewingImage(item)}
                      onAttachImage={canUpload ? (item) => onEdit?.(item) : undefined}
                      isHighlighted={file.id === highlightItemId}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* CẤP 4: BÊN TRONG THƯ MỤC CON (VÍ DỤ TRONG bestway HOẶC PO) */}
        {level === 4 && (
          <div className="space-y-4">
            {/* Khu vực Drop Target thả chuột để di chuyển ngược ra ngoài Thư mục gốc ngày */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setIsOverRootDrop(true);
              }}
              onDragLeave={() => setIsOverRootDrop(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setIsOverRootDrop(false);
                const raw = e.dataTransfer.getData('application/json');
                if (raw) {
                  try {
                    const ids = JSON.parse(raw);
                    if (Array.isArray(ids) && ids.length > 0) {
                      const fullDate = `${currentMonth.slice(0, 4)}-${currentDay}`;
                      await handleConfirmMoveModal(fullDate, null);
                    }
                  } catch {}
                }
              }}
              onClick={() => setCurrentPath([currentYear, currentMonth, currentDay])}
              className={`p-3 rounded-xl border border-dashed transition-all flex items-center justify-between text-xs cursor-pointer select-none ${
                isOverRootDrop
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 ring-2 ring-emerald-500/60 shadow-lg scale-[1.01]'
                  : 'border-border/70 bg-card/40 text-muted-foreground hover:bg-card hover:border-amber-500/40 hover:text-foreground'
              }`}
              title="Nhấp để quay ra hoặc kéo file thả vào đây để đưa ra ngoài Thư mục gốc ngày"
            >
              <div className="flex items-center gap-2">
                <ArrowLeft className="w-4 h-4 text-amber-400" />
                <span className="font-medium">Thư Mục Gốc Ngày {currentDay}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground">
                <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-400" />
                <span>Kéo thả file vào đây để đưa ra ngoài thư mục gốc</span>
              </div>
            </div>

            {/* Hình ảnh trong thư mục con */}
            {subfolderImages.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-mono text-emerald-400 font-semibold uppercase tracking-wider flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FileImage className="w-3.5 h-3.5" />
                    <span>Hình Ảnh Trong Thư Mục "{currentSubfolder}"</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground font-normal">
                    {subfolderImages.length} hình ảnh
                  </span>
                </div>
                <div className="space-y-2">
                  {subfolderImages.map((file) => (
                    <FileItemCard
                      key={file.id}
                      item={file}
                      isAdmin={isAdmin}
                      isSelected={selectedFileIds.includes(file.id)}
                      onToggleSelect={(id, shiftKey) =>
                        handleToggleSelectFile(id, shiftKey, subfolderFiles)
                      }
                      onDragStartItem={handleDragStartItem}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onViewImage={(item) => setViewingImage(item)}
                      onAttachImage={canUpload ? (item) => onEdit?.(item) : undefined}
                      isHighlighted={file.id === highlightItemId}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* File PDF trong thư mục con */}
            <div className="space-y-2.5 pt-4 border-t border-[var(--border)]">
              <div className="text-[11px] font-mono text-muted-text font-medium uppercase tracking-wider flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-pdf-text" strokeWidth={1.8} />
                  <span>Danh Sách File Xuất Trong Thư Mục "{currentSubfolder}"</span>
                </div>

                <div className="flex items-center gap-3">
                  {subfolderPdfs.length > 0 && (
                    <label className="flex items-center gap-1.5 cursor-pointer text-muted-text hover:text-text text-[12px] font-sans normal-case select-none">
                      <input
                        type="checkbox"
                        checked={
                          subfolderPdfs.length > 0 &&
                          subfolderPdfs.every((p) => selectedFileIds.includes(p.id))
                        }
                        onChange={() => handleSelectAllFiles(subfolderPdfs)}
                        className="w-3.5 h-3.5 rounded-[4px] border-[var(--border-strong)] cursor-pointer accent-primary"
                      />
                      <span>Chọn tất cả ({subfolderPdfs.length})</span>
                    </label>
                  )}
                </div>
              </div>

              {subfolderPdfs.length > 0 && (
                <div className="hidden lg:grid grid-cols-[minmax(0,1fr)_104px_96px_132px_90px_136px] items-center gap-3 px-3.5 pt-1 pb-0.5 text-[12px] text-subtle font-medium select-none">
                  <span className="pl-[86px]">Tên file</span>
                  <span>Bảng</span>
                  <span>Khuôn</span>
                  <span>PO</span>
                  <span>Ngày</span>
                  <span />
                </div>
              )}

              {subfolderPdfs.length === 0 && subfolderImages.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-xs bg-card/40 rounded-xl border border-dashed border-border space-y-2">
                  <div>Thư mục "{currentSubfolder}" chưa có file nào.</div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setIsImageUploadOpen(true)}
                      className="text-xs gap-1 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                    >
                      <FileImage className="w-3.5 h-3.5" />
                      <span>Thêm ảnh</span>
                    </Button>
                    {onNewExportInFolder && (
                      <Button
                        size="sm"
                        onClick={() => {
                          const date = `${currentMonth.slice(0, 4)}-${currentDay}`;
                          onNewExportInFolder(currentSubfolder, date);
                        }}
                        className="text-xs gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm file PDF</span>
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {subfolderPdfs.map((file) => (
                    <FileItemCard
                      key={file.id}
                      item={file}
                      isAdmin={isAdmin}
                      isSelected={selectedFileIds.includes(file.id)}
                      onToggleSelect={(id, shiftKey) =>
                        handleToggleSelectFile(id, shiftKey, subfolderPdfs)
                      }
                      onDragStartItem={handleDragStartItem}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onViewImage={(item) => setViewingImage(item)}
                      onAttachImage={canUpload ? (item) => onEdit?.(item) : undefined}
                      isHighlighted={file.id === highlightItemId}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* KHUNG QUÉT CHỮ NHẬT MARQUEE KHI KÉO CHUỘT (PHONG CÁCH PC) */}
      {selectionBox && (
        <div
          className="fixed border-2 border-primary/70 bg-primary/20 pointer-events-none rounded z-50 shadow-sm backdrop-blur-[1px]"
          style={{
            left: Math.min(selectionBox.startX, selectionBox.currentX),
            top: Math.min(selectionBox.startY, selectionBox.currentY),
            width: Math.abs(selectionBox.currentX - selectionBox.startX),
            height: Math.abs(selectionBox.currentY - selectionBox.startY),
          }}
        />
      )}

      {/* THANH CÔNG CỤ THAO TÁC HÀNG LOẠT (BATCH ACTION BAR NỔI DƯỚI ĐÁY) */}
      {selectedFileIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-card/95 border border-primary/40 shadow-2xl backdrop-blur-xl px-4 py-2.5 rounded-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 text-xs select-none">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            <span className="font-semibold text-foreground">
              Đã chọn <strong className="text-primary font-mono">{selectedFileIds.length}</strong> file
            </span>
          </div>

          <div className="h-4 w-px bg-border/60 mx-1" />

          {canEdit && (
            <Button
              size="sm"
              onClick={() => setIsMoveModalOpen(true)}
              className="h-8 text-xs font-medium gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-xs px-3"
            >
              <FolderInput className="w-3.5 h-3.5" />
              <span>Di chuyển tới...</span>
            </Button>
          )}

          {canDelete && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleBatchDelete}
              className="h-8 text-xs text-rose-400 border-rose-500/30 hover:bg-rose-500/10 rounded-xl gap-1 px-3"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa</span>
            </Button>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelectedFileIds([])}
            className="h-8 text-xs text-muted-foreground hover:text-foreground rounded-xl px-2.5 gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Bỏ chọn</span>
          </Button>
        </div>
      )}

      {/* MENU NGỮ CẢNH CHUỘT PHẢI TRÊN VÙNG NỀN TRỐNG */}
      {contextMenu.isOpen && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          className="fixed z-50 w-56 rounded-xl border border-border/80 bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl animate-in fade-in zoom-in-95 select-none text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-2 py-1 text-[10px] font-mono text-muted-foreground border-b border-border/40 mb-1 flex items-center justify-between">
            <span>Menu thao tác</span>
            <span className="text-amber-400 font-semibold">Explorer</span>
          </div>

          {isAdmin && (
            <button
              onClick={() => {
                setContextMenu((prev) => ({ ...prev, isOpen: false }));
                setIsNewFolderOpen(true);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-foreground hover:bg-accent text-xs font-medium transition-colors text-left"
            >
              <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
              <span>Thư mục mới...</span>
            </button>
          )}

          {isAdmin && (
            <button
              onClick={() => {
                setContextMenu((prev) => ({ ...prev, isOpen: false }));
                setIsImageUploadOpen(true);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-foreground hover:bg-accent text-xs font-medium transition-colors text-left"
            >
              <FileImage className="w-3.5 h-3.5 text-emerald-400" />
              <span>Thêm hình ảnh...</span>
            </button>
          )}

          {isAdmin && onNewExportInFolder && (
            <button
              onClick={() => {
                setContextMenu((prev) => ({ ...prev, isOpen: false }));
                const date =
                  currentMonth && currentDay
                    ? `${currentMonth.slice(0, 4)}-${currentDay}`
                    : undefined;
                onNewExportInFolder(currentSubfolder, date);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-foreground hover:bg-accent text-xs font-medium transition-colors text-left"
            >
              <Plus className="w-3.5 h-3.5 text-primary" />
              <span>Thêm file xuất xưởng...</span>
            </button>
          )}

          <div className="my-1 border-t border-border/40" />

          <button
            onClick={() => {
              setContextMenu((prev) => ({ ...prev, isOpen: false }));
              handleNavigateUp();
            }}
            disabled={currentPath.length === 0}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent text-xs transition-colors disabled:opacity-40 text-left"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Quay lại thư mục trước</span>
          </button>
        </div>
      )}

      {/* MENU NGỮ CẢNH CHUỘT PHẢI TRÊN TỪNG THẺ THƯ MỤC (XÓA KHỎI DATABASE) */}
      {folderContextMenu?.isOpen && (
        <div
          style={{ top: folderContextMenu.y, left: folderContextMenu.x }}
          className="fixed z-50 w-60 rounded-xl border border-border/80 bg-popover/95 backdrop-blur-xl p-1.5 shadow-2xl animate-in fade-in zoom-in-95 select-none text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-2.5 py-1.5 text-[10px] font-mono border-b border-border/40 mb-1 flex items-center justify-between">
            <span className="font-semibold text-foreground truncate max-w-[130px]" title={folderContextMenu.name}>
              📁 {folderContextMenu.name}
            </span>
            <span className="text-amber-400 font-semibold">{folderContextMenu.itemCount} mục</span>
          </div>

          <button
            onClick={() => {
              const { name, type } = folderContextMenu;
              if (type === 'year') setCurrentPath([name]);
              else if (type === 'month') setCurrentPath([currentYear, name]);
              else if (type === 'day') setCurrentPath([currentYear, currentMonth, name]);
              else if (type === 'subfolder') setCurrentPath([currentYear, currentMonth, currentDay, name]);
              setFolderContextMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-foreground hover:bg-accent text-xs font-medium transition-colors text-left cursor-pointer"
          >
            <Folder className="w-3.5 h-3.5 text-amber-400" />
            <span>Mở thư mục này</span>
          </button>

          {canEdit && (
            <button
              onClick={() => {
                setFolderToRename({
                  name: folderContextMenu.name,
                  type: folderContextMenu.type,
                  itemCount: folderContextMenu.itemCount,
                });
                setRenameFolderValue(folderContextMenu.name);
                setRenameError('');
                setFolderContextMenu(null);
                setIsRenameFolderOpen(true);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-foreground hover:bg-accent text-xs font-medium transition-colors text-left cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-primary" />
              <span>Đổi tên thư mục</span>
            </button>
          )}

          {canDelete && (
            <>
              <div className="my-1 border-t border-border/40" />
              <button
                onClick={() => {
                  setFolderToDelete({
                    name: folderContextMenu.name,
                    type: folderContextMenu.type,
                    itemCount: folderContextMenu.itemCount,
                  });
                  setFolderContextMenu(null);
                  setIsDeleteFolderOpen(true);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 text-xs font-medium transition-colors text-left cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span>Xóa thư mục (Khỏi Database)</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* DIALOG ĐỔI TÊN THƯ MỤC */}
      <Dialog open={isRenameFolderOpen} onOpenChange={setIsRenameFolderOpen}>
        <DialogContent className="sm:max-w-md bg-surface border border-[var(--border-strong)]">
          <DialogHeader>
            <div className="w-10 h-10 rounded-xl bg-ai-bg border border-ai-border text-ai-text flex items-center justify-center mb-1">
              <Pencil className="w-4 h-4" />
            </div>
            <DialogTitle className="text-base font-semibold text-text">
              Đổi Tên Thư Mục "{folderToRename?.name}"
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-text">
              {folderToRename?.itemCount && folderToRename.itemCount > 0
                ? `Toàn bộ ${folderToRename.itemCount} file bên trong sẽ tự động cập nhật sang tên thư mục mới trên hệ thống.`
                : 'Nhập tên mới cho thư mục này.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 py-2 text-xs">
            {renameError && (
              <div className="px-3 py-2 rounded-lg bg-pdf-bg border border-pdf-border text-pdf-text text-xs">
                {renameError}
              </div>
            )}
            <div className="space-y-1.5">
              <label className="font-medium text-text text-xs">Tên thư mục mới:</label>
              <Input
                value={renameFolderValue}
                onChange={(e) => {
                  setRenameFolderValue(e.target.value);
                  if (renameError) setRenameError('');
                }}
                placeholder={
                  folderToRename?.type === 'year'
                    ? 'VD: 2026'
                    : folderToRename?.type === 'month'
                    ? 'VD: 2026-11 hoặc 11'
                    : folderToRename?.type === 'day'
                    ? 'VD: 11-18 hoặc 18'
                    : 'Nhập tên thư mục mới...'
                }
                className="font-mono text-xs"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleConfirmRenameFolder();
                  }
                }}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsRenameFolderOpen(false)}
              disabled={isRenamingFolder}
              className="text-xs"
            >
              Hủy
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmRenameFolder}
              disabled={isRenamingFolder || !renameFolderValue.trim()}
              className="text-xs bg-primary hover:brightness-110 text-on-primary font-medium"
            >
              {isRenamingFolder ? 'Đang đổi tên...' : 'Lưu tên mới'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG XÁC NHẬN XÓA THƯ MỤC KHỎI DATABASE */}
      <Dialog open={isDeleteFolderOpen} onOpenChange={setIsDeleteFolderOpen}>
        <DialogContent className="sm:max-w-md bg-card/95 border-rose-500/30">
          <DialogHeader>
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mb-1">
              <Trash2 className="w-5 h-5" />
            </div>
            <DialogTitle className="text-base font-semibold text-foreground">
              Xác Nhận Xóa Thư Mục "{folderToDelete?.name}"?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed pt-1">
              {folderToDelete?.itemCount && folderToDelete.itemCount > 0 ? (
                <span>
                  Thư mục này hiện chứa <strong className="text-primary font-mono">{folderToDelete.itemCount} file</strong> trong hệ thống. Thao tác này sẽ <strong className="text-rose-400 font-semibold">xóa vĩnh viễn toàn bộ {folderToDelete.itemCount} file này khỏi cơ sở dữ liệu Supabase</strong> để giải phóng dung lượng và xóa thư mục hoàn toàn.
                </span>
              ) : (
                <span>
                  Thư mục này hiện đang trống (0 file). Thao tác này sẽ xóa thư mục khỏi hệ thống.
                </span>
              )}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsDeleteFolderOpen(false)}
              disabled={isDeletingFolder}
              className="text-xs"
            >
              Hủy bỏ
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmDeleteFolder}
              disabled={isDeletingFolder}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white font-medium gap-1.5 shadow-sm"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isDeletingFolder ? 'Đang xóa DB...' : 'Xác nhận xóa khỏi Database'}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG TẠO THƯ MỤC LINH HOẠT TẠI MỌI CẤP */}
      <Dialog open={isNewFolderOpen} onOpenChange={setIsNewFolderOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mb-1">
              <FolderPlus className="w-5 h-5" />
            </div>
            <DialogTitle className="text-base font-semibold">
              {modalInfo.title}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {modalInfo.desc}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1.5">
              <label className="font-medium text-foreground text-xs">
                {modalInfo.label}
              </label>
              <Input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={modalInfo.placeholder}
                className="font-mono text-xs"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreateFolder();
                  }
                }}
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap pt-1 text-[11px] text-muted-foreground">
              <span>Gợi ý:</span>
              {modalInfo.suggestions.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setNewFolderName(tag)}
                  className="px-2 py-0.5 rounded-md bg-secondary text-[10px] font-mono border border-border/50 text-foreground hover:bg-accent transition-colors"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsNewFolderOpen(false)}
              className="text-xs"
            >
              Hủy
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleCreateFolder}
              disabled={!newFolderName.trim()}
              className="text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
            >
              {modalInfo.btnText}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL DI CHUYỂN NHIỀU FILE (MOVE FILES MODAL) */}
      <MoveFilesModal
        isOpen={isMoveModalOpen}
        onOpenChange={setIsMoveModalOpen}
        selectedCount={selectedFileIds.length}
        currentDate={
          currentMonth && currentDay
            ? `${currentMonth.slice(0, 4)}-${currentDay}`
            : new Date().toISOString().split('T')[0]
        }
        currentSubfolder={currentSubfolder}
        availableSubfolders={dayContents.subfolders.map((s) => s.name)}
        onConfirmMove={handleConfirmMoveModal}
      />

      {/* MODAL TẢI ẢNH VÀ NÉN TỰ ĐỘNG WEBP */}
      <ImageUploadModal
        isOpen={isImageUploadOpen}
        onOpenChange={setIsImageUploadOpen}
        currentPath={currentPath}
      />

      {/* MODAL PHÓNG TO ẢNH FULL MÀN HÌNH (LIGHTBOX) */}
      <ImageLightboxModal
        item={viewingImage}
        isOpen={Boolean(viewingImage)}
        onClose={() => setViewingImage(null)}
      />
    </div>
  );
};
