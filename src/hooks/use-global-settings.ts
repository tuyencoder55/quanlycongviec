import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from './use-auth';

// Client untyped cho bảng/RPC mới từ migration 0010_sales_tracking.sql
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

export interface GlobalModuleVisibility {
  showSalesTracking: boolean;
}

const LOCAL_STORAGE_KEY = 'nexus_global_module_visibility';
const SETTING_KEY = 'module_visibility';

const DEFAULT_VISIBILITY: GlobalModuleVisibility = {
  showSalesTracking: true,
};

function readLocalVisibility(): GlobalModuleVisibility {
  if (typeof window === 'undefined') return DEFAULT_VISIBILITY;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return DEFAULT_VISIBILITY;
    const parsed = JSON.parse(raw);
    return {
      showSalesTracking:
        typeof parsed.showSalesTracking === 'boolean'
          ? parsed.showSalesTracking
          : DEFAULT_VISIBILITY.showSalesTracking,
    };
  } catch {
    return DEFAULT_VISIBILITY;
  }
}

function writeLocalVisibility(next: GlobalModuleVisibility) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

async function fetchGlobalVisibility(): Promise<GlobalModuleVisibility> {
  if (!isSupabaseConfigured) {
    return readLocalVisibility();
  }

  const { data, error } = await sb
    .from('app_settings')
    .select('value')
    .eq('key', SETTING_KEY)
    .maybeSingle();

  if (error || !data?.value) {
    // Nếu chưa chạy migration 0010 trên Supabase, fallback về localStorage
    return readLocalVisibility();
  }

  const val = data.value as Partial<GlobalModuleVisibility>;
  const resolved: GlobalModuleVisibility = {
    showSalesTracking:
      typeof val.showSalesTracking === 'boolean'
        ? val.showSalesTracking
        : DEFAULT_VISIBILITY.showSalesTracking,
  };
  writeLocalVisibility(resolved);
  return resolved;
}

/**
 * Hook quản lý cấu hình hiển thị module toàn hệ thống (Admin bật/tắt → áp dụng cho mọi tài khoản)
 */
export function useGlobalSettings() {
  const queryClient = useQueryClient();
  const { account, isAdmin } = useAuth();
  const queryKey = ['global_module_visibility'];

  const { data: globalVisibility = DEFAULT_VISIBILITY, isLoading } = useQuery({
    queryKey,
    queryFn: fetchGlobalVisibility,
    staleTime: 30_000,
  });

  const updateMutation = useMutation({
    mutationFn: async (next: GlobalModuleVisibility) => {
      if (!isAdmin || !account?.id) {
        throw new Error('Chỉ Admin mới có quyền bật/tắt module toàn hệ thống.');
      }

      writeLocalVisibility(next);

      if (!isSupabaseConfigured) {
        return next;
      }

      const { data, error } = await sb.rpc('update_app_setting', {
        p_actor_id: account.id,
        p_key: SETTING_KEY,
        p_value: next,
      });

      if (error) {
        console.warn('Chưa có bảng app_settings trên Supabase, tạm lưu cục bộ:', error.message);
        return next;
      }

      const res = data as { success?: boolean; error?: string } | null;
      if (res && res.success === false) {
        throw new Error(res.error || 'Không thể cập nhật cấu hình hệ thống.');
      }

      return next;
    },
    onSuccess: (next) => {
      queryClient.setQueryData(queryKey, next);
    },
  });

  const toggleSalesTracking = async () => {
    const next: GlobalModuleVisibility = {
      ...globalVisibility,
      showSalesTracking: !globalVisibility.showSalesTracking,
    };
    await updateMutation.mutateAsync(next);
  };

  return {
    globalVisibility,
    isLoading,
    isUpdating: updateMutation.isPending,
    toggleSalesTracking,
  };
}
