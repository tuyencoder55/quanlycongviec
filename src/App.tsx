import { useState, useEffect } from 'react';
import { Sidebar, type ActiveTab } from './components/layout/sidebar';
import { Header } from './components/layout/header';
import { KanbanBoard } from './modules/kanban';
import { CompletedTasksScreen } from './modules/completed-tasks';
import { ExportManager } from './modules/export-manager';
import { SalesTrackingModule } from './modules/sales-tracking';
import { AccountManager } from './modules/account-manager';
import { LoginScreen } from './modules/auth';
import { Card } from './components/ui/card';
import { Button } from './components/ui/button';
import { Sparkles } from 'lucide-react';
import { useAuth } from './hooks/use-auth';
import { AiScannerModal } from './modules/export-manager/components/ai-scanner-modal';
import { SettingsModal } from './components/layout/settings-modal';
import { useFeatures } from './hooks/use-features';
import { useGlobalSettings } from './hooks/use-global-settings';

export default function App() {
  const { features, toggleFeature, resetFeatures } = useFeatures();
  const {
    globalVisibility,
    toggleSalesTracking,
    isUpdating: isUpdatingGlobal,
  } = useGlobalSettings();
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    return features.showKanban ? 'kanban' : 'search';
  });
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [newTaskTrigger, setNewTaskTrigger] = useState<number>(0);
  const [isAiScannerOpen, setIsAiScannerOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const { account, isAdmin, permissions, isLoading } = useAuth();
  const canAccessSales =
    globalVisibility.showSalesTracking && (isAdmin || permissions.can_view_sales);

  // Tự động chuyển về tab Tra cứu nếu tab hiện tại bị tắt hoặc không có quyền
  useEffect(() => {
    if (activeTab === 'kanban' && !features.showKanban) {
      setActiveTab('search');
    } else if (activeTab === 'completed' && !features.showCompleted) {
      setActiveTab('search');
    } else if (activeTab === 'sales' && !canAccessSales) {
      setActiveTab('search');
    } else if (activeTab === 'bulk' && (!features.showBulkScanner || !permissions.can_ai_scan)) {
      setActiveTab('search');
    } else if (activeTab === 'accounts' && !isAdmin) {
      setActiveTab('search');
    }
  }, [activeTab, features, isAdmin, permissions.can_ai_scan, canAccessSales]);

  // Trạng thái đang kiểm tra phiên đăng nhập
  if (isLoading) {
    return (
      <div className="min-h-screen w-full bg-bg text-muted-text flex items-center justify-center text-[13px]">
        Đang tải hệ thống...
      </div>
    );
  }

  // Chưa đăng nhập → hiển thị màn hình Đăng nhập
  if (!account) {
    return <LoginScreen />;
  }

  return (
    <div className="flex h-screen w-full bg-bg overflow-hidden text-text">
      {/* Sidebar điều hướng */}
      <div
        className={`fixed inset-y-0 left-0 z-50 transform lg:static lg:translate-x-0 transition-transform duration-200 ease-in-out ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <Sidebar
          activeTab={activeTab}
          features={features}
          showSalesTracking={globalVisibility.showSalesTracking}
          onTabChange={(tab) => {
            setActiveTab(tab);
            setIsMobileMenuOpen(false);
          }}
          onNewTaskClick={() => {
            if (!features.showKanban) return;
            setActiveTab('kanban');
            setNewTaskTrigger((prev) => prev + 1);
          }}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />
      </div>

      {/* Lớp phủ mờ (Backdrop) trên màn hình cảm ứng điện thoại */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm"
        />
      )}

      {/* Vùng hiển thị nội dung chính */}
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0 bg-bg">
        <Header
          activeTab={activeTab}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          onNewTaskClick={() => {
            if (!features.showKanban) return;
            setActiveTab('kanban');
            setNewTaskTrigger((prev) => prev + 1);
          }}
          onMobileMenuToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        />

        <main className="flex-1 overflow-hidden px-4 py-4 sm:px-6 lg:px-8 lg:py-6 flex flex-col min-h-0">
          {/* Nội dung căn giữa rộng tối đa 1280px theo DESIGN.md */}
          <div className="flex-1 min-h-0 flex flex-col w-full max-w-[1280px] mx-auto">
            {activeTab === 'kanban' && features.showKanban && (
              <KanbanBoard
                key={newTaskTrigger}
                externalSearch={searchTerm}
              />
            )}

            {activeTab === 'completed' && features.showCompleted && (
              <CompletedTasksScreen
                externalSearch={searchTerm}
                onNavigateToKanban={() => setActiveTab('kanban')}
              />
            )}

            {activeTab === 'search' && (
              <ExportManager
                externalSearch={searchTerm}
              />
            )}

            {activeTab === 'sales' && canAccessSales && (
              <SalesTrackingModule externalSearch={searchTerm} />
            )}

            {activeTab === 'accounts' && isAdmin && <AccountManager />}

            {activeTab === 'bulk' && features.showBulkScanner && permissions.can_ai_scan && (
              <div className="flex-1 flex items-center justify-center p-4">
                <Card className="border border-[var(--border)] bg-surface p-8 max-w-lg w-full text-center rounded-[14px] space-y-5">
                  <div className="w-14 h-14 rounded-2xl bg-ai-bg border border-ai-border text-ai-text mx-auto flex items-center justify-center">
                    <Sparkles className="w-7 h-7" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-bold text-text">
                      AI Tự Động Quét Ảnh & Đối Chiếu Xuất Xưởng
                    </h3>
                    <p className="text-xs text-muted-text leading-relaxed">
                      Chụp màn hình danh sách tên file (thư mục, Excel, Zalo), AI sẽ tự động phân tích mã Bảng, Khuôn, PO và đối chiếu với lịch sử xuất để tự động chuyển sang Xuất khuôn bảng.
                    </p>
                  </div>

                  <div className="pt-2">
                    <Button
                      onClick={() => setIsAiScannerOpen(true)}
                      className="h-10 px-5 gap-2 text-xs font-semibold rounded-[10px] bg-primary hover:brightness-110 text-on-primary transition-all"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Mở Trình Quét AI (Ctrl + V)</span>
                    </Button>
                  </div>

                  <div className="border-t border-[var(--border)] pt-4 text-[11px] text-muted-text flex items-center justify-center gap-2 font-mono">
                    <span className="w-2 h-2 rounded-full bg-dot-mold animate-pulse" />
                    <span>Hỗ trợ dán ảnh phím tắt Ctrl + V trực tiếp</span>
                  </div>
                </Card>

                <AiScannerModal
                  isOpen={isAiScannerOpen}
                  onOpenChange={setIsAiScannerOpen}
                  isAdmin={permissions.can_ai_scan}
                  onSuccess={() => setActiveTab('search')}
                />
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Modal Cài đặt hiển thị Module */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        features={features}
        onToggleFeature={toggleFeature}
        onResetFeatures={resetFeatures}
        isAdmin={isAdmin}
        showSalesTracking={globalVisibility.showSalesTracking}
        onToggleSalesTracking={toggleSalesTracking}
        isUpdatingGlobal={isUpdatingGlobal}
      />
    </div>
  );
}
