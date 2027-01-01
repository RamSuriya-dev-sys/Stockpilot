import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, SlidersHorizontal, Search, AlertTriangle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { adjustStockAtomic } from '../lib/db';
import { extractFriendlyError } from '../lib/firebase';
import { formatDateTime, formatNumber, stockStatus, LIMITS } from '../lib/format';
import type { MovementType } from '../lib/types';

export function StockPage() {
  const { profile, canRecord } = useAuth();
  const { products, stockMovements } = useData();
  const toast = useToast();

  const [tab, setTab] = useState<'overview' | 'history'>('overview');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MovementType>('all');
  const [modalMode, setModalMode] = useState<'stock_in' | 'stock_out' | 'adjustment' | null>(null);
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const openModal = (mode: 'stock_in' | 'stock_out' | 'adjustment', presetProductId?: string) => {
    setModalMode(mode);
    setProductId(presetProductId || products[0]?.id || '');
    setQty('');
    setReason('');
    setFormErr(null);
  };

  const selectedProduct = products.find((p) => p.id === productId);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.productCode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, search]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockMovements.filter((m) => {
      if (typeFilter !== 'all' && m.movementType !== typeFilter) return false;
      if (!q) return true;
      return (
        m.productName.toLowerCase().includes(q) ||
        m.productCode.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q) ||
        m.performedByName.toLowerCase().includes(q)
      );
    });
  }, [stockMovements, search, typeFilter]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !modalMode) return;
    setFormErr(null);
    const numQty = Number(qty);
    if (!productId) {
      setFormErr('Please select a product.');
      return;
    }
    if (!Number.isFinite(numQty) || (modalMode === 'adjustment' ? numQty < 0 : numQty <= 0)) {
      setFormErr(
        modalMode === 'adjustment'
          ? 'Adjusted stock level must be 0 or greater.'
          : 'Quantity must be greater than 0.'
      );
      return;
    }
    if (!reason.trim()) {
      setFormErr('Please enter a reason for this stock movement.');
      return;
    }

    setSaving(true);
    try {
      await adjustStockAtomic(profile, {
        productId,
        movementType: modalMode,
        quantity: numQty,
        reason: reason.trim(),
      });
      toast.success('Stock updated and recorded in movement ledger.');
      setModalMode(null);
    } catch (err) {
      setFormErr(extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === 'overview' ? 'bg-white text-[#142D4E]' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Current Stock Overview
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === 'history' ? 'bg-white text-[#142D4E]' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Movement History ({stockMovements.length})
          </button>
        </div>

        {canRecord && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={products.length === 0}
              onClick={() => openModal('stock_in')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0D9488] text-white text-xs font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Stock In
            </button>
            <button
              type="button"
              disabled={products.length === 0}
              onClick={() => openModal('stock_out')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-[#1E293B] text-xs font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <ArrowUpRight className="w-3.5 h-3.5 text-red-600" />
              Stock Out
            </button>
            <button
              type="button"
              disabled={products.length === 0}
              onClick={() => openModal('adjustment')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B] disabled:opacity-50 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Adjustment
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === 'overview' ? 'Search product or SKU...' : 'Search product, reason, user...'}
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        {tab === 'history' && (
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | MovementType)}
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="all">All Movement Types</option>
            <option value="purchase">Purchase</option>
            <option value="sale">Sale</option>
            <option value="stock_in">Stock In</option>
            <option value="stock_out">Stock Out</option>
            <option value="adjustment">Adjustment</option>
            <option value="initial">Opening Stock</option>
          </select>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {tab === 'overview' ? (
          filteredProducts.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-slate-500">No products found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500 font-medium">
                    <th className="px-5 py-3">SKU</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">Minimum</th>
                    <th className="px-4 py-3">Level</th>
                    {canRecord && <th className="px-5 py-3 text-right">Quick Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((p) => {
                    const st = stockStatus(p.currentStock, p.minStockLevel);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">{p.productCode}</td>
                        <td className="px-4 py-3 font-medium text-[#1E293B]">{p.name}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                          {formatNumber(p.currentStock)} <span className="text-slate-400 font-sans font-normal">{p.unit}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                          {formatNumber(p.minStockLevel)} {p.unit}
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          {st === 'critical' ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                              <AlertTriangle className="w-3.5 h-3.5" /> Critical
                            </span>
                          ) : st === 'low' ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <AlertTriangle className="w-3.5 h-3.5" /> Low
                            </span>
                          ) : (
                            <span className="text-teal-700 font-medium">Normal</span>
                          )}
                        </td>
                        {canRecord && (
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openModal('adjustment', p.id)}
                              className="text-xs font-medium text-[#2563EB] hover:underline"
                            >
                              Adjust stock
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : filteredMovements.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">No stock movements recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500 font-medium">
                  <th className="px-5 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Before → After</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-5 py-3">Performed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMovements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#1E293B]">{m.productName}</p>
                      <p className="font-mono text-[11px] text-slate-400">{m.productCode}</p>
                    </td>
                    <td className="px-4 py-3 text-xs capitalize whitespace-nowrap font-medium text-slate-700">
                      {m.movementType.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums font-semibold whitespace-nowrap">
                      {m.updatedStock >= m.previousStock ? (
                        <span className="text-teal-700">+{formatNumber(m.quantity)}</span>
                      ) : (
                        <span className="text-red-700">-{formatNumber(m.quantity)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatNumber(m.previousStock)} → {formatNumber(m.updatedStock)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-[240px] truncate">{m.reason}</td>
                    <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">{m.performedByName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stock Action Modal */}
      <Modal
        open={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={
          modalMode === 'stock_in'
            ? 'Record Stock In'
            : modalMode === 'stock_out'
              ? 'Record Stock Out'
              : 'Manual Stock Adjustment'
        }
        subtitle="Negative stock balances are strictly blocked."
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formErr && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {formErr}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Product *</label>
            <select
              required
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:border-[#2563EB]"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.productCode}) — Available: {p.currentStock} {p.unit}
                </option>
              ))}
            </select>
          </div>
          {selectedProduct && (
            <p className="text-xs text-slate-500">
              Current available stock: <strong className="font-mono tabular-nums text-[#142D4E]">{formatNumber(selectedProduct.currentStock)} {selectedProduct.unit}</strong>
            </p>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {modalMode === 'adjustment' ? 'New Stock Level *' : 'Quantity *'}
            </label>
            <input
              type="number"
              step="0.01"
              min={modalMode === 'adjustment' ? '0' : '0.01'}
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder={modalMode === 'adjustment' ? 'Enter counted physical stock' : 'Enter quantity'}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason *</label>
            <textarea
              rows={2}
              required
              maxLength={LIMITS.REASON_MAX}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Physical audit count, damaged bags, internal site transfer..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalMode(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#142D4E] rounded-lg hover:bg-[#1E3F6B] disabled:opacity-60"
            >
              {saving ? 'Updating...' : 'Save Movement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
