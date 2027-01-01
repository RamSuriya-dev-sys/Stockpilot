import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import {
  exportToCSV,
  exportToExcel,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  stockStatus,
  todayISO,
} from '../lib/format';

type ReportType =
  | 'daily_stock'
  | 'monthly_stock'
  | 'purchases'
  | 'sales'
  | 'suppliers'
  | 'low_stock'
  | 'valuation';

const REPORT_TABS: Array<{ id: ReportType; label: string }> = [
  { id: 'valuation', label: 'Inventory Valuation' },
  { id: 'purchases', label: 'Purchase Report' },
  { id: 'sales', label: 'Sales Report' },
  { id: 'low_stock', label: 'Low Stock Report' },
  { id: 'suppliers', label: 'Supplier Report' },
  { id: 'daily_stock', label: 'Daily Stock' },
  { id: 'monthly_stock', label: 'Monthly Stock' },
];

export function ReportsPage() {
  const { products, suppliers, purchases, sales, stockMovements, settings } = useData();
  const sym = settings.currencySymbol || '₹';

  const [reportType, setReportType] = useState<ReportType>('valuation');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))).sort((a, b) => a.localeCompare(b)),
    [products]
  );

  const reportData = useMemo(() => {
    const prodByCat = products.filter((p) => categoryFilter === 'all' || p.category === categoryFilter);
    const today = todayISO();
    const thisMonth = today.slice(0, 7);

    const movementDateStr = (m: { createdAt?: { toDate?: () => Date } }) => {
      if (!m.createdAt || typeof m.createdAt.toDate !== 'function') return '';
      const d = m.createdAt.toDate();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    switch (reportType) {
      case 'valuation': {
        const rows = prodByCat.map((p) => ({
          SKU: p.productCode,
          Product: p.name,
          Category: p.category,
          Stock: p.currentStock,
          Unit: p.unit,
          'Cost Price': p.purchasePrice,
          'Valuation': Number((p.currentStock * p.purchasePrice).toFixed(2)),
          'Potential Revenue': Number((p.currentStock * p.sellingPrice).toFixed(2)),
        }));
        const totalCost = rows.reduce((s, r) => s + r.Valuation, 0);
        const totalRev = rows.reduce((s, r) => s + r['Potential Revenue'], 0);
        const chartMap = new Map<string, number>();
        rows.forEach((r) => chartMap.set(r.Category, (chartMap.get(r.Category) || 0) + r.Valuation));
        return {
          title: 'Inventory Valuation Report',
          summary: [
            { label: 'Total SKUs', value: formatNumber(rows.length) },
            { label: 'Total Cost Valuation', value: formatCurrency(totalCost, sym) },
            { label: 'Potential Sales Value', value: formatCurrency(totalRev, sym) },
          ],
          rows,
          chart: Array.from(chartMap.entries()).map(([name, value]) => ({ name, value: Number(value.toFixed(2)) })),
        };
      }
      case 'purchases': {
        const filtered = purchases.filter((p) => {
          if (dateFrom && p.purchaseDate < dateFrom) return false;
          if (dateTo && p.purchaseDate > dateTo) return false;
          return true;
        });
        const rows = filtered.map((p) => ({
          PO: p.purchaseNumber,
          Date: formatDate(p.purchaseDate, settings.dateFormat),
          Supplier: p.supplierName,
          Items: p.items.length,
          Total: p.totalAmount,
          Paid: p.paidAmount,
          Pending: p.pendingAmount,
          Status: p.paymentStatus,
        }));
        const total = filtered.reduce((s, p) => s + p.totalAmount, 0);
        const pending = filtered.reduce((s, p) => s + p.pendingAmount, 0);
        return {
          title: 'Purchase Report',
          summary: [
            { label: 'Total Orders', value: formatNumber(filtered.length) },
            { label: 'Total Spend', value: formatCurrency(total, sym) },
            { label: 'Pending Payable', value: formatCurrency(pending, sym) },
          ],
          rows,
          chart: [],
        };
      }
      case 'sales': {
        const filtered = sales.filter((s) => {
          if (dateFrom && s.saleDate < dateFrom) return false;
          if (dateTo && s.saleDate > dateTo) return false;
          return true;
        });
        const rows = filtered.map((s) => ({
          Invoice: s.saleNumber,
          Date: formatDate(s.saleDate, settings.dateFormat),
          Customer: s.customerName,
          Items: s.items.length,
          Total: s.totalAmount,
          Paid: s.paidAmount,
          Pending: s.pendingAmount,
          Status: s.paymentStatus,
        }));
        const total = filtered.reduce((s, x) => s + x.totalAmount, 0);
        const pending = filtered.reduce((s, x) => s + x.pendingAmount, 0);
        return {
          title: 'Sales Report',
          summary: [
            { label: 'Total Invoices', value: formatNumber(filtered.length) },
            { label: 'Total Revenue', value: formatCurrency(total, sym) },
            { label: 'Pending Receivable', value: formatCurrency(pending, sym) },
          ],
          rows,
          chart: [],
        };
      }
      case 'low_stock': {
        const rows = prodByCat
          .filter((p) => stockStatus(p.currentStock, p.minStockLevel) !== 'normal')
          .map((p) => ({
            SKU: p.productCode,
            Product: p.name,
            Category: p.category,
            Severity: stockStatus(p.currentStock, p.minStockLevel).toUpperCase(),
            Available: p.currentStock,
            Minimum: p.minStockLevel,
            Unit: p.unit,
            Supplier: p.supplierName || '',
          }));
        return {
          title: 'Low Stock Report',
          summary: [
            { label: 'Items Below Min', value: formatNumber(rows.length) },
            { label: 'Critical', value: formatNumber(rows.filter((r) => r.Severity === 'CRITICAL').length) },
            { label: 'Low Warning', value: formatNumber(rows.filter((r) => r.Severity === 'LOW').length) },
          ],
          rows,
          chart: [],
        };
      }
      case 'suppliers': {
        const rows = suppliers.map((sup) => {
          const orders = purchases.filter((p) => p.supplierId === sup.id);
          const total = orders.reduce((s, o) => s + o.totalAmount, 0);
          const pending = orders.reduce((s, o) => s + o.pendingAmount, 0);
          return {
            Code: sup.supplierCode,
            Supplier: sup.name,
            Company: sup.companyName || '',
            Orders: orders.length,
            'Total Purchased': Number(total.toFixed(2)),
            Pending: Number(pending.toFixed(2)),
          };
        });
        return {
          title: 'Supplier Report',
          summary: [
            { label: 'Total Suppliers', value: formatNumber(suppliers.length) },
            { label: 'Combined Spend', value: formatCurrency(rows.reduce((s, r) => s + r['Total Purchased'], 0), sym) },
            { label: 'Total Pending', value: formatCurrency(rows.reduce((s, r) => s + r.Pending, 0), sym) },
          ],
          rows,
          chart: [],
        };
      }
      case 'daily_stock': {
        const moves = stockMovements.filter((m) => movementDateStr(m) === (dateFrom || today));
        const rows = moves.map((m) => ({
          Time: formatDateTime(m.createdAt),
          SKU: m.productCode,
          Product: m.productName,
          Type: m.movementType,
          Quantity: m.quantity,
          Previous: m.previousStock,
          Updated: m.updatedStock,
          Reason: m.reason,
          User: m.performedByName,
        }));
        return {
          title: `Daily Stock Report (${dateFrom || today})`,
          summary: [
            { label: 'Movements Today', value: formatNumber(rows.length) },
            { label: 'Stock Added', value: formatNumber(moves.filter((m) => m.updatedStock > m.previousStock).reduce((s, m) => s + m.quantity, 0)) },
            { label: 'Stock Deducted', value: formatNumber(moves.filter((m) => m.updatedStock < m.previousStock).reduce((s, m) => s + m.quantity, 0)) },
          ],
          rows,
          chart: [],
        };
      }
      case 'monthly_stock': {
        const targetMonth = (dateFrom || today).slice(0, 7) || thisMonth;
        const moves = stockMovements.filter((m) => movementDateStr(m).startsWith(targetMonth));
        const rows = moves.map((m) => ({
          Time: formatDateTime(m.createdAt),
          SKU: m.productCode,
          Product: m.productName,
          Type: m.movementType,
          Quantity: m.quantity,
          Previous: m.previousStock,
          Updated: m.updatedStock,
          Reason: m.reason,
          User: m.performedByName,
        }));
        return {
          title: `Monthly Stock Report (${targetMonth})`,
          summary: [
            { label: 'Movements', value: formatNumber(rows.length) },
            { label: 'Total Added', value: formatNumber(moves.filter((m) => m.updatedStock > m.previousStock).reduce((s, m) => s + m.quantity, 0)) },
            { label: 'Total Deducted', value: formatNumber(moves.filter((m) => m.updatedStock < m.previousStock).reduce((s, m) => s + m.quantity, 0)) },
          ],
          rows,
          chart: [],
        };
      }
    }
  }, [reportType, products, suppliers, purchases, sales, stockMovements, categoryFilter, dateFrom, dateTo, settings.dateFormat, sym]);

  const headers = reportData.rows.length > 0 ? Object.keys(reportData.rows[0]) : [];

  return (
    <div className="space-y-5">
      {/* Report Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 no-print">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setReportType(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              reportType === t.id
                ? 'bg-[#142D4E] text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filter & Export Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5">
          {(reportType === 'valuation' || reportType === 'low_stock') && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
          {(reportType === 'purchases' || reportType === 'sales' || reportType === 'daily_stock' || reportType === 'monthly_stock') && (
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Filter start date"
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
            />
          )}
          {(reportType === 'purchases' || reportType === 'sales') && (
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Filter end date"
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={reportData.rows.length === 0}
            onClick={() => exportToCSV(`stockpilot-${reportType}`, reportData.rows as Array<Record<string, unknown>>)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            disabled={reportData.rows.length === 0}
            onClick={() => exportToExcel(`stockpilot-${reportType}`, reportData.title, reportData.rows as Array<Record<string, unknown>>)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#142D4E] text-white rounded-lg text-xs font-semibold hover:bg-[#1E3F6B]"
          >
            <Printer className="w-3.5 h-3.5" /> Print Report
          </button>
        </div>
      </div>

      {/* Report Title for Print */}
      <div className="hidden print:block pb-3 border-b border-slate-300">
        <h1 className="text-xl font-bold text-[#142D4E]">{settings.businessName} — {reportData.title}</h1>
        <p className="text-xs text-slate-600">Generated on {formatDate(new Date(), settings.dateFormat)}</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {reportData.summary.map((s) => (
          <div key={s.label} className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">{s.label}</p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#142D4E]">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Optional Chart */}
      {reportData.chart.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#142D4E] mb-4">Valuation by Category</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={reportData.chart} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(v) => [formatCurrency(Number(v), sym), 'Valuation']}
                contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
              />
              <Bar dataKey="value" fill="#142D4E" radius={[4, 4, 0, 0]} maxBarSize={52} />
            </BarChart>
          </ResponsiveContainer>
        </section>
      )}

      {/* Data Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-[#142D4E]">{reportData.title}</h2>
        </div>
        {reportData.rows.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">No records match this report filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-slate-500 font-medium">
                  {headers.map((h) => (
                    <th key={h} className="px-4 py-3 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    {headers.map((h) => {
                      const val = (row as Record<string, unknown>)[h];
                      const isNum = typeof val === 'number';
                      return (
                        <td
                          key={h}
                          className={`px-4 py-2.5 whitespace-nowrap ${
                            isNum ? 'font-mono tabular-nums text-slate-800' : 'text-slate-700'
                          }`}
                        >
                          {String(val ?? '')}
                        </td>
                      );
                    })}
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
