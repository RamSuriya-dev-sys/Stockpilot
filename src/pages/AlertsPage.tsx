import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, ShoppingCart } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { formatCurrency, formatNumber, stockStatus } from '../lib/format';

export function AlertsPage({ onCreatePurchaseFor }: { onCreatePurchaseFor: (productId: string) => void }) {
  const { canRecord } = useAuth();
  const { products, settings } = useData();
  const sym = settings.currencySymbol || '₹';

  const { critical, low, normalCount } = useMemo(() => {
    const crit = products.filter((p) => stockStatus(p.currentStock, p.minStockLevel) === 'critical');
    const lw = products.filter((p) => stockStatus(p.currentStock, p.minStockLevel) === 'low');
    const norm = products.length - crit.length - lw.length;
    return { critical: crit, low: lw, normalCount: norm };
  }, [products]);

  const alertRows = [...critical, ...low];

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Critical Stock</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-red-700">{critical.length}</p>
          <p className="text-xs text-slate-500 mt-1">At 0 or &le;50% of minimum level</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Low Stock Warning</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-700">{low.length}</p>
          <p className="text-xs text-slate-500 mt-1">At or below minimum threshold</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Healthy Stock</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-teal-700">{normalCount}</p>
          <p className="text-xs text-slate-500 mt-1">Above minimum stock threshold</p>
        </div>
      </div>

      {/* Alert List */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-[#142D4E]">Items Requiring Restock Attention</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatically calculated by comparing live product quantities against minimum stock thresholds.
          </p>
        </div>

        {alertRows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#0D9488] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#142D4E]">All inventory levels look healthy</p>
            <p className="text-xs text-slate-500 mt-1">No products are currently at or below their minimum threshold.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500 font-medium">
                  <th className="px-5 py-3">Severity</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3 text-right">Minimum</th>
                  <th className="px-4 py-3 text-right">Est. Restock Cost</th>
                  {canRecord && <th className="px-5 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {alertRows.map((p) => {
                  const st = stockStatus(p.currentStock, p.minStockLevel);
                  const deficit = Math.max(0, p.minStockLevel - p.currentStock);
                  return (
                    <tr key={p.id} className={st === 'critical' ? 'bg-red-50/30' : ''}>
                      <td className="px-5 py-3 text-xs whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 font-semibold ${
                          st === 'critical' ? 'text-red-700' : 'text-amber-700'
                        }`}>
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {st === 'critical' ? 'Critical' : 'Low'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#1E293B]">{p.name}</p>
                        <p className="text-[11px] font-mono text-slate-400">{p.productCode} · {p.category}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{p.supplierName || '—'}</td>
                      <td className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                        st === 'critical' ? 'text-red-700' : 'text-amber-700'
                      }`}>
                        {formatNumber(p.currentStock)} {p.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {formatNumber(p.minStockLevel)} {p.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                        {formatCurrency(deficit * p.purchasePrice, sym)}
                      </td>
                      {canRecord && (
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onCreatePurchaseFor(p.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B]"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            Create Purchase
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
