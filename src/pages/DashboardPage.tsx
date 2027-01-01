import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
} from 'recharts';
import {
  Plus,
  ShoppingCart,
  ReceiptIndianRupee,
  Sparkles,
  ArrowRight,
  Database,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../components/Toast';
import { loadSampleData } from '../lib/db';
import { extractFriendlyError } from '../lib/firebase';
import {
  formatCurrency,
  formatNumber,
  formatDate,
  stockStatus,
  todayISO,
  monthLabel,
} from '../lib/format';
import type { NavSection } from '../lib/types';

const CHART_COLORS = ['#142D4E', '#2563EB', '#0D9488', '#475569', '#3B82F6', '#14B8A6', '#64748B'];

export function DashboardPage({ onNavigate }: { onNavigate: (s: NavSection) => void }) {
  const { profile, isAdmin } = useAuth();
  const { products, suppliers, purchases, sales, settings, loading, hasSampleData } = useData();
  const toast = useToast();
  const [seeding, setSeeding] = useState(false);

  const sym = settings.currencySymbol || '₹';
  const today = todayISO();

  const metrics = useMemo(() => {
    const totalProducts = products.length;
    const totalStockQty = products.reduce((sum, p) => sum + Number(p.currentStock || 0), 0);
    const totalInventoryValue = products.reduce(
      (sum, p) => sum + Number(p.currentStock || 0) * Number(p.purchasePrice || 0),
      0
    );
    const totalSuppliers = suppliers.length;
    const todaysPurchases = purchases
      .filter((p) => p.purchaseDate === today)
      .reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
    const todaysSales = sales
      .filter((s) => s.saleDate === today)
      .reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
    const lowStockProducts = products.filter(
      (p) => stockStatus(p.currentStock, p.minStockLevel) !== 'normal'
    );
    return {
      totalProducts,
      totalStockQty,
      totalInventoryValue,
      totalSuppliers,
      todaysPurchases,
      todaysSales,
      lowStockProducts,
    };
  }, [products, suppliers, purchases, sales, today]);

  const monthlyPurchasesData = useMemo(() => {
    const map = new Map<string, number>();
    purchases.forEach((p) => {
      const key = (p.purchaseDate || '').slice(0, 7);
      if (key.length === 7) map.set(key, (map.get(key) || 0) + Number(p.totalAmount || 0));
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([k, value]) => ({ month: monthLabel(k), amount: Number(value.toFixed(2)) }));
  }, [purchases]);

  const monthlySalesData = useMemo(() => {
    const map = new Map<string, number>();
    sales.forEach((s) => {
      const key = (s.saleDate || '').slice(0, 7);
      if (key.length === 7) map.set(key, (map.get(key) || 0) + Number(s.totalAmount || 0));
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([k, value]) => ({ month: monthLabel(k), amount: Number(value.toFixed(2)) }));
  }, [sales]);

  const categoryDistribution = useMemo(() => {
    const map = new Map<string, { qty: number; value: number }>();
    products.forEach((p) => {
      const key = p.category || 'Uncategorized';
      const prev = map.get(key) || { qty: 0, value: 0 };
      map.set(key, {
        qty: prev.qty + Number(p.currentStock || 0),
        value: prev.value + Number(p.currentStock || 0) * Number(p.purchasePrice || 0),
      });
    });
    return Array.from(map.entries())
      .map(([name, info]) => ({ name, qty: info.qty, value: Number(info.value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value);
  }, [products]);

  const recentTransactions = useMemo(() => {
    const combined = [
      ...purchases.map((p) => ({
        id: `po-${p.id}`,
        ref: p.purchaseNumber,
        type: 'Purchase' as const,
        party: p.supplierName,
        date: p.purchaseDate,
        amount: p.totalAmount,
        status: p.paymentStatus,
      })),
      ...sales.map((s) => ({
        id: `sl-${s.id}`,
        ref: s.saleNumber,
        type: 'Sale' as const,
        party: s.customerName,
        date: s.saleDate,
        amount: s.totalAmount,
        status: s.paymentStatus,
      })),
    ];
    return combined.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  }, [purchases, sales]);

  const handleLoadSample = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      await loadSampleData(profile, settings);
      toast.success('Sample inventory, suppliers, and transactions loaded.');
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Row & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#142D4E]">
            Welcome back, {profile?.displayName?.split(' ')[0] || 'Team'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Smart Inventory. Better Decisions.
            {hasSampleData && (
              <span className="ml-2 text-amber-700 font-medium">
                · Sample demo data active
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Product
          </button>
          <button
            type="button"
            onClick={() => onNavigate('purchases')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-[#1E293B] text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-[#2563EB]" />
            New Purchase
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sales')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-[#1E293B] text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <ReceiptIndianRupee className="w-3.5 h-3.5 text-[#0D9488]" />
            New Sale
          </button>
          <button
            type="button"
            onClick={() => onNavigate('standardization')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-[#1E293B] text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#0D9488]" />
            AI Match
          </button>
        </div>
      </div>

      {/* Empty Workspace Sample Data Callout */}
      {products.length === 0 && suppliers.length === 0 && isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#142D4E]">Your inventory is empty</h3>
              <p className="text-xs text-slate-600 mt-1 max-w-xl">
                Add your first product manually, or load clearly labeled sample data (Cement, M-Sand, Gravel, Hollow Blocks, Steel Rods, suppliers, and demo transactions) for testing. You can remove sample data anytime from Settings.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLoadSample}
            disabled={seeding}
            className="px-4 py-2 bg-[#0D9488] text-white text-xs font-semibold rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {seeding ? 'Loading...' : 'Load Sample Data'}
          </button>
        </div>
      )}

      {/* 7 KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 sm:gap-4">
        <KpiCard label="Total Products" value={formatNumber(metrics.totalProducts)} />
        <KpiCard label="Total Stock Qty" value={formatNumber(metrics.totalStockQty)} />
        <KpiCard label="Inventory Value" value={formatCurrency(metrics.totalInventoryValue, sym)} accent="navy" />
        <KpiCard label="Total Suppliers" value={formatNumber(metrics.totalSuppliers)} />
        <KpiCard label="Today's Purchases" value={formatCurrency(metrics.todaysPurchases, sym)} accent="blue" />
        <KpiCard label="Today's Sales" value={formatCurrency(metrics.todaysSales, sym)} accent="teal" />
        <KpiCard
          label="Low Stock Items"
          value={formatNumber(metrics.lowStockProducts.length)}
          accent={metrics.lowStockProducts.length > 0 ? 'amber' : 'normal'}
          onClick={() => onNavigate('alerts')}
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Monthly Purchase Analysis" subtitle="Procurement spend grouped by month">
          {monthlyPurchasesData.length === 0 ? (
            <EmptyChart label="Record purchases to populate this chart." />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={monthlyPurchasesData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [formatCurrency(Number(v), sym), 'Purchases']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Bar dataKey="amount" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Monthly Sales Analysis" subtitle="Sales revenue grouped by month">
          {monthlySalesData.length === 0 ? (
            <EmptyChart label="Record sales to populate this chart." />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={monthlySalesData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [formatCurrency(Number(v), sym), 'Sales']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Line type="monotone" dataKey="amount" stroke="#0D9488" strokeWidth={2.5} dot={{ r: 4, fill: '#0D9488' }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Stock Category Distribution" subtitle="Inventory value share across categories">
          {categoryDistribution.length === 0 ? (
            <EmptyChart label="Add products to see category distribution." />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={categoryDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {categoryDistribution.map((entry, idx) => (
                      <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v) => formatCurrency(Number(v), sym)}
                    contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2.5 text-xs">
                {categoryDistribution.slice(0, 6).map((c, idx) => (
                  <div key={c.name} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="text-slate-700 truncate">{c.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 font-medium shrink-0">
                      {formatCurrency(c.value, sym)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </ChartCard>

        <ChartCard title="Inventory Value Overview" subtitle="Stock valuation (purchase cost) by category">
          {categoryDistribution.length === 0 ? (
            <EmptyChart label="No valuation data available yet." />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={categoryDistribution} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [formatCurrency(Number(v), sym), 'Valuation']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="value" stroke="#142D4E" fill="#142D4E" fillOpacity={0.1} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* Bottom Tables Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Recent Transactions */}
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#142D4E]">Recent Transactions</h3>
            <button
              type="button"
              onClick={() => onNavigate('purchases')}
              className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {recentTransactions.length === 0 ? (
            <p className="px-5 py-10 text-sm text-slate-500 text-center">No purchases or sales recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500 font-medium">
                    <th className="px-5 py-2.5">Reference</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Party</th>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs font-medium text-[#142D4E] whitespace-nowrap">{tx.ref}</td>
                      <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${tx.type === 'Purchase' ? 'text-[#2563EB]' : 'text-[#0D9488]'}`}>
                        {tx.type}
                      </td>
                      <td className="px-4 py-3 text-slate-700 truncate max-w-[180px]">{tx.party}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDate(tx.date, settings.dateFormat)}
                      </td>
                      <td className={`px-4 py-3 text-xs capitalize whitespace-nowrap ${
                        tx.status === 'paid' ? 'text-teal-700' : tx.status === 'partial' ? 'text-amber-700' : 'text-red-700'
                      }`}>
                        {tx.status}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#1E293B] whitespace-nowrap">
                        {formatCurrency(tx.amount, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Low Stock Products */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#142D4E]">Low Stock Products</h3>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
            >
              Manage alerts
            </button>
          </div>
          {metrics.lowStockProducts.length === 0 ? (
            <p className="px-5 py-10 text-sm text-slate-500 text-center">
              All products are above their minimum stock threshold.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 flex-1">
              {metrics.lowStockProducts.slice(0, 6).map((p) => {
                const status = stockStatus(p.currentStock, p.minStockLevel);
                return (
                  <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1E293B] truncate">{p.name}</p>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {formatNumber(p.currentStock)} {p.unit} · Min {formatNumber(p.minStockLevel)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${
                        status === 'critical' ? 'text-red-700' : 'text-amber-700'
                      }`}>
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {status === 'critical' ? 'Critical' : 'Low'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recently Added Products */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#142D4E]">Recently Added Products</h3>
          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            All products <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        {products.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500 text-center">No products added yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs text-slate-500 font-medium">
                  <th className="px-5 py-2.5">SKU</th>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5 text-right">Stock</th>
                  <th className="px-5 py-2.5 text-right">Purchase Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.slice(0, 5).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap">{p.productCode}</td>
                    <td className="px-4 py-2.5 font-medium text-[#1E293B]">
                      {p.name}
                      {p.isSampleData && <span className="ml-2 text-[11px] text-amber-700 font-normal">· Sample</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{p.category}</td>
                    <td className="px-4 py-2.5 text-right text-xs font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatNumber(p.currentStock)} {p.unit}
                    </td>
                    <td className="px-5 py-2.5 text-right text-xs font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatCurrency(p.purchasePrice, sym)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  accent = 'normal',
  onClick,
}: {
  label: string;
  value: string;
  accent?: 'normal' | 'navy' | 'blue' | 'teal' | 'amber';
  onClick?: () => void;
}) {
  const valueColor =
    accent === 'navy'
      ? 'text-[#142D4E]'
      : accent === 'blue'
        ? 'text-[#2563EB]'
        : accent === 'teal'
          ? 'text-[#0D9488]'
          : accent === 'amber'
            ? 'text-amber-700'
            : 'text-[#1E293B]';

  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left bg-white border border-slate-200 rounded-xl p-4 ${
        onClick ? 'hover:border-amber-300 transition-colors cursor-pointer' : ''
      }`}
    >
      <p className="text-xs text-slate-500 font-medium truncate">{label}</p>
      <p className={`mt-2 font-mono text-lg sm:text-xl font-semibold tabular-nums truncate ${valueColor}`}>
        {value}
      </p>
    </Wrapper>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#142D4E]">{title}</h3>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="h-[220px] flex items-center justify-center text-xs text-slate-400">
      {label}
    </div>
  );
}
