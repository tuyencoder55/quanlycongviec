import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../hooks/use-auth';
import { useExports } from '../../export-manager/hooks/use-exports';
import {
  fetchSalesTrackingApi,
  createSalesTrackingApi,
  updateSalesTrackingApi,
  deleteSalesTrackingApi,
  bulkImportSalesTrackingApi,
} from '../api';
import { buildExportLookupIndex, computeSyncStatus } from '../utils/export-sync';
import type {
  SalesTrackingFormData,
  SalesImportRow,
  SalesTrackingItem,
  SalesStats,
} from '../types';

export function useSalesTracking() {
  const queryClient = useQueryClient();
  const { account } = useAuth();
  const { exportsList, isLoading: isExportsLoading, refetch: refetchExports } = useExports();
  const queryKey = ['sales_tracking'];

  const {
    data: rawRows = [],
    isLoading: isSalesLoading,
    error,
    refetch: refetchSales,
  } = useQuery({
    queryKey,
    queryFn: fetchSalesTrackingApi,
    staleTime: 20_000,
  });

  // Kết hợp bảng sales_tracking với bảng exports để đồng bộ trạng thái "Đã xuất" tự động
  const items: SalesTrackingItem[] = useMemo(() => {
    const lookupIndex = buildExportLookupIndex(exportsList);
    return rawRows.map((row) => ({
      ...row,
      sync: computeSyncStatus(row, lookupIndex),
    }));
  }, [rawRows, exportsList]);

  // Danh sách các nhân viên nghiệp vụ (Sale) duy nhất để lọc nhanh
  const salespersons: string[] = useMemo(() => {
    const set = new Set<string>();
    for (const item of rawRows) {
      const name = item.salesperson.trim();
      if (name) set.add(name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [rawRows]);

  // Thống kê nhanh
  const stats: SalesStats = useMemo(() => {
    let exportedCount = 0;
    let partialCount = 0;
    let notExportedCount = 0;

    for (const item of items) {
      if (item.sync.status === 'exported') exportedCount++;
      else if (item.sync.status === 'partial') partialCount++;
      else notExportedCount++;
    }

    return {
      total: items.length,
      exportedCount,
      partialCount,
      notExportedCount,
    };
  }, [items]);

  const createMutation = useMutation({
    mutationFn: async (form: SalesTrackingFormData) => {
      if (!account?.id) throw new Error('Vui lòng đăng nhập lại.');
      return createSalesTrackingApi(account.id, form);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, form }: { id: string; form: SalesTrackingFormData }) => {
      if (!account?.id) throw new Error('Vui lòng đăng nhập lại.');
      return updateSalesTrackingApi(account.id, id, form);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!account?.id) throw new Error('Vui lòng đăng nhập lại.');
      return deleteSalesTrackingApi(account.id, ids);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const bulkImportMutation = useMutation({
    mutationFn: async ({
      rows,
      onProgress,
    }: {
      rows: SalesImportRow[];
      onProgress?: (done: number, total: number) => void;
    }) => {
      if (!account?.id) throw new Error('Vui lòng đăng nhập lại.');
      return bulkImportSalesTrackingApi(account.id, rows, onProgress);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const refetchAll = async () => {
    await Promise.all([refetchSales(), refetchExports()]);
  };

  return {
    items,
    stats,
    salespersons,
    isLoading: isSalesLoading || isExportsLoading,
    error,
    refetchAll,
    createItem: createMutation.mutateAsync,
    updateItem: updateMutation.mutateAsync,
    deleteItems: deleteMutation.mutateAsync,
    bulkImport: bulkImportMutation.mutateAsync,
    isSaving: createMutation.isPending || updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
    isImporting: bulkImportMutation.isPending,
  };
}
