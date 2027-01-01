import { useState } from 'react';
import { LogOut, UserX } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/Toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DataProvider, useData } from './contexts/DataContext';
import { AppShell } from './components/AppShell';
import { BrandMark } from './components/Logo';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProductsPage } from './pages/ProductsPage';
import { StandardizationPage } from './pages/StandardizationPage';
import { StockPage } from './pages/StockPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { SalesPage } from './pages/SalesPage';
import { AlertsPage } from './pages/AlertsPage';
import { ReportsPage } from './pages/ReportsPage';
import { UsersPage } from './pages/UsersPage';
import { SettingsPage } from './pages/SettingsPage';
import type { NavSection } from './lib/types';

function WorkspaceRouter() {
  const { user, profile, authReady, logout } = useAuth();
  const { dataError } = useData();
  const [section, setSection] = useState<NavSection>('dashboard');
  const [purchaseProductPreset, setPurchaseProductPreset] = useState<string | null>(null);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-3 p-6">
        <BrandMark size={40} />
        <p className="font-display text-sm font-bold text-[#142D4E] tracking-wider">STOCKPILOT</p>
        <p className="text-xs text-slate-500">Connecting to workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (profile && !profile.isActive) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4">
            <UserX className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-[#142D4E]">Account Deactivated</h2>
          <p className="text-sm text-slate-600 mt-2 mb-6">
            Your StockPilot account ({profile.email}) is currently inactive. Please contact your administrator to restore access.
          </p>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#142D4E] text-white text-sm font-medium rounded-lg hover:bg-[#1E3F6B]"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </div>
    );
  }

  const handleCreatePurchaseFromAlert = (productId: string) => {
    setPurchaseProductPreset(productId);
    setSection('purchases');
  };

  return (
    <AppShell active={section} onNavigate={setSection}>
      {dataError && (
        <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {dataError}
        </div>
      )}
      {section === 'dashboard' && <DashboardPage onNavigate={setSection} />}
      {section === 'products' && <ProductsPage />}
      {section === 'standardization' && <StandardizationPage />}
      {section === 'stock' && <StockPage />}
      {section === 'suppliers' && <SuppliersPage />}
      {section === 'purchases' && (
        <PurchasesPage
          preselectedProductId={purchaseProductPreset}
          onClearPreselect={() => setPurchaseProductPreset(null)}
        />
      )}
      {section === 'sales' && <SalesPage />}
      {section === 'alerts' && <AlertsPage onCreatePurchaseFor={handleCreatePurchaseFromAlert} />}
      {section === 'reports' && <ReportsPage />}
      {section === 'users' && <UsersPage />}
      {section === 'settings' && <SettingsPage />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <DataProvider>
            <WorkspaceRouter />
          </DataProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
