import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Package,
  Sparkles,
  ArrowLeftRight,
  Truck,
  ShoppingCart,
  ReceiptIndianRupee,
  Bell,
  BarChart3,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  Check,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { markAllNotificationsRead, markNotificationRead } from '../lib/db';
import { stockStatus, formatDateTime } from '../lib/format';
import { BrandMark } from './Logo';
import type { NavSection } from '../lib/types';

interface NavItem {
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'alerts', label: 'Low Stock Alerts', icon: Bell },
    ],
  },
  {
    title: 'Inventory',
    items: [
      { id: 'products', label: 'Products', icon: Package },
      { id: 'standardization', label: 'AI Standardization', icon: Sparkles },
      { id: 'stock', label: 'Stock Movements', icon: ArrowLeftRight },
    ],
  },
  {
    title: 'Operations',
    items: [
      { id: 'suppliers', label: 'Suppliers', icon: Truck },
      { id: 'purchases', label: 'Purchases', icon: ShoppingCart },
      { id: 'sales', label: 'Sales', icon: ReceiptIndianRupee },
    ],
  },
  {
    title: 'System',
    items: [
      { id: 'reports', label: 'Reports', icon: BarChart3 },
      { id: 'users', label: 'Users', icon: Users, adminOnly: true },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  products: 'Product Management',
  standardization: 'AI Material Standardization',
  stock: 'Stock Management',
  suppliers: 'Supplier Management',
  purchases: 'Purchase Management',
  sales: 'Sales Management',
  alerts: 'Low Stock Alerts',
  reports: 'Reports & Analytics',
  users: 'User Management',
  settings: 'Settings',
};

interface AppShellProps {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  children: ReactNode;
}

export function AppShell({ active, onNavigate, children }: AppShellProps) {
  const { profile, isAdmin, logout } = useAuth();
  const { products, notifications, suggestions, settings } = useData();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const lowStockCount = products.filter((p) => stockStatus(p.currentStock, p.minStockLevel) !== 'normal').length;
  const pendingSuggestionsCount = suggestions.filter((s) => s.status === 'pending').length;
  const unreadNotifs = notifications.filter((n) => !n.isRead);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSelect = (id: NavSection) => {
    onNavigate(id);
    setSidebarOpen(false);
  };

  const initials = (profile?.displayName || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#142D4E] text-white">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg"
        >
          <BrandMark size={32} inverted />
          <div className="min-w-0">
            <span className="block font-display text-sm font-extrabold tracking-wider text-white leading-none">
              STOCKPILOT
            </span>
            <span className="block text-[11px] text-slate-300 mt-1 truncate">
              {settings.businessName}
            </span>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => !item.adminOnly || isAdmin);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              <p className="px-3 mb-2 text-[11px] font-medium text-slate-400">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = active === item.id;
                  const count =
                    item.id === 'alerts'
                      ? lowStockCount
                      : item.id === 'standardization'
                        ? pendingSuggestionsCount
                        : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#2563EB] text-white'
                          : 'text-slate-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="flex-1 text-left truncate">{item.label}</span>
                      {count > 0 && (
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            isActive
                              ? 'text-white/90'
                              : item.id === 'alerts'
                                ? 'text-amber-300'
                                : 'text-teal-300'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 shrink-0">
        <div className="flex items-center gap-3 px-2 py-2">
          <div className="w-8 h-8 rounded-lg bg-[#0D9488] text-white text-xs font-bold flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{profile?.displayName || 'User'}</p>
            <p className="text-[11px] text-slate-300 capitalize">{profile?.role || 'staff'}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#0E2038]/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-sm">
              <span className="hidden sm:inline text-slate-400">StockPilot</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <h1 className="font-display font-bold text-[#142D4E] truncate">
                {SECTION_TITLES[active]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label={`Notifications (${unreadNotifs.length} unread)`}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadNotifs.length > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadNotifs.length > 9 ? '9+' : unreadNotifs.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#142D4E]">Notifications</span>
                    {unreadNotifs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllNotificationsRead(unreadNotifs.map((n) => n.id))}
                        className="text-xs font-medium text-[#2563EB] hover:underline flex items-center gap-1 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-xs text-slate-500 text-center">
                        No alerts right now.
                      </p>
                    ) : (
                      notifications.slice(0, 10).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.isRead) void markNotificationRead(n.id);
                            if (n.type === 'low_stock' || n.type === 'critical_stock') {
                              handleSelect('alerts');
                            } else if (n.type === 'standardization') {
                              handleSelect('standardization');
                            }
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                            n.isRead ? 'opacity-70' : 'bg-blue-50/30'
                          }`}
                        >
                          <p className={`text-xs font-semibold ${n.type === 'critical_stock' ? 'text-red-700' : 'text-[#142D4E]'}`}>
                            {n.title}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.message}</p>
                          <p className="text-[11px] text-slate-400 mt-1 tabular-nums">{formatDateTime(n.createdAt)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleSelect('products')}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B] transition-colors whitespace-nowrap shrink-0"
            >
              Manage Products
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto print-full">
          {children}
        </main>
      </div>
    </div>
  );
}
