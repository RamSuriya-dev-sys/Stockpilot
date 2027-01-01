import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2, Edit2, Eye, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { createPurchaseAtomic, updatePurchasePayment } from '../lib/db';
import { extractFriendlyError } from '../lib/firebase';
import { formatCurrency, formatDate, formatNumber, todayISO, LIMITS } from '../lib/format';
import type { Purchase, TransactionItem } from '../lib/types';

interface DraftLine {
  productId: string;
  quantity: string;
  unitPrice: string;
}

export function PurchasesPage({
  preselectedProductId,
  onClearPreselect,
}: {
  preselectedProductId?: string | null;
  onClearPreselect?: () => void;
}) {
  const { profile, canRecord, isAdmin } = useAuth();
  const { purchases, products, suppliers, settings } = useData();
  const toast = useToast();
  const sym = settings.currencySymbol || '₹';

  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [viewing, setViewing] = useState<Purchase | null>(null);
  const [editingPay, setEditingPay] = useState<Purchase | null>(null);
  const [editPaid, setEditPaid] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const [supplierId, setSupplierId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayISO());
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const openCreate = (presetProdId?: string) => {
    const firstProd = products.find((p) => p.id === presetProdId) || products[0];
    setSupplierId(firstProd?.supplierId || suppliers[0]?.id || '');
    setPurchaseDate(todayISO());
    setLines(
      firstProd
        ? [{ productId: firstProd.id, quantity: String(Math.max(10, firstProd.minStockLevel)), unitPrice: String(firstProd.purchasePrice) }]
        : []
    );
    setPaidAmount('');
    setNotes('');
    setFormErr(null);
    setCreateOpen(true);
  };

  useEffect(() => {
    if (preselectedProductId && products.length > 0 && canRecord) {
      openCreate(preselectedProductId);
      onClearPreselect?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedProductId, products.length]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchases.filter((p) => {
      if (supplierFilter !== 'all' && p.supplierId !== supplierFilter) return false;
      if (dateFrom && p.purchaseDate < dateFrom) return false;
      if (dateTo && p.purchaseDate > dateTo) return false;
      if (!q) return true;
      return (
        p.purchaseNumber.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        p.items.some((i) => i.productName.toLowerCase().includes(q))
      );
    });
  }, [purchases, search, supplierFilter, dateFrom, dateTo]);

  const draftTotal = useMemo(
    () =>
      lines.reduce((sum, l) => {
        const q = Number(l.quantity) || 0;
        const p = Number(l.unitPrice) || 0;
        return sum + q * p;
      }, 0),
    [lines]
  );

  const addLine = () => {
    const first = products[0];
    if (!first) return;
    setLines([...lines, { productId: first.id, quantity: '1', unitPrice: String(first.purchasePrice) }]);
  };

  const updateLine = (idx: number, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.productId) {
          const prod = products.find((p) => p.id === patch.productId);
          if (prod) next.unitPrice = String(prod.purchasePrice);
        }
        return next;
      })
    );
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormErr(null);

    const sup = suppliers.find((s) => s.id === supplierId);
    if (!sup) {
      setFormErr('Please select a supplier.');
      return;
    }
    if (lines.length === 0) {
      setFormErr('Add at least one product line item.');
      return;
    }

    const items: TransactionItem[] = [];
    for (const l of lines) {
      const prod = products.find((p) => p.id === l.productId);
      const q = Number(l.quantity);
      const price = Number(l.unitPrice);
      if (!prod || !Number.isFinite(q) || q <= 0 || !Number.isFinite(price) || price < 0) {
        setFormErr('Every line item needs a valid product, positive quantity, and non-negative price.');
        return;
      }
      items.push({
        productId: prod.id,
        productName: prod.name,
        productCode: prod.productCode,
        unit: prod.unit,
        quantity: q,
        unitPrice: price,
        lineTotal: Number((q * price).toFixed(2)),
      });
    }

    const paid = paidAmount.trim() === '' ? 0 : Number(paidAmount);
    if (!Number.isFinite(paid) || paid < 0) {
      setFormErr('Paid amount must be a valid non-negative number.');
      return;
    }

    setSaving(true);
    try {
      await createPurchaseAtomic(profile, {
        supplierId: sup.id,
        supplierName: sup.name,
        purchaseDate,
        items,
        paidAmount: paid,
        notes,
      });
      toast.success('Purchase saved and stock quantities updated automatically.');
      setCreateOpen(false);
    } catch (err) {
      setFormErr(extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPay) return;
    const paid = Number(editPaid);
    if (!Number.isFinite(paid) || paid < 0) {
      toast.error('Enter a valid paid amount.');
      return;
    }
    setSaving(true);
    try {
      await updatePurchasePayment(editingPay, paid, editNotes);
      toast.success('Payment details updated (stock quantities were not modified).');
      setEditingPay(null);
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search PO, supplier, product..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            aria-label="Filter by supplier"
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="all">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
          />
        </div>

        {canRecord && (
          <button
            type="button"
            disabled={products.length === 0 || suppliers.length === 0}
            onClick={() => openCreate()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B] disabled:opacity-50 whitespace-nowrap self-start xl:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            New Purchase
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[#142D4E]">No purchase records found</p>
            <p className="text-xs text-slate-500 mt-1">
              {products.length === 0 || suppliers.length === 0
                ? 'Add at least one supplier and one product before recording a purchase.'
                : 'Click "New Purchase" to log incoming stock from a supplier.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500 font-medium">
                  <th className="px-5 py-3">PO Number</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Pending</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs font-medium text-[#142D4E] whitespace-nowrap">
                      {po.purchaseNumber}
                      {po.isSampleData && <span className="ml-2 text-[11px] text-amber-700 font-sans">· Sample</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-800">{po.supplierName}</td>
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDate(po.purchaseDate, settings.dateFormat)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{po.items.length} item(s)</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      {formatCurrency(po.totalAmount, sym)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatCurrency(po.pendingAmount, sym)}
                    </td>
                    <td className={`px-4 py-3 text-xs font-medium capitalize whitespace-nowrap ${
                      po.paymentStatus === 'paid' ? 'text-teal-700' : po.paymentStatus === 'partial' ? 'text-amber-700' : 'text-red-700'
                    }`}>
                      {po.paymentStatus}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewing(po)}
                          title="View purchase"
                          className="p-1.5 rounded-md text-slate-500 hover:text-[#142D4E] hover:bg-slate-100"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {(isAdmin || po.createdBy === profile?.uid) && canRecord && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPay(po);
                              setEditPaid(String(po.paidAmount));
                              setEditNotes(po.notes || '');
                            }}
                            title="Update payment status"
                            className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Purchase Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record New Purchase"
        subtitle="Saving will atomically increase stock for every included product."
        size="xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formErr && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {formErr}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier *</label>
              <select
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:border-[#2563EB]"
              >
                <option value="">Select supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Date *</label>
              <input
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="border-t border-b border-slate-100 py-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#142D4E]">Purchase Line Items</p>
              <button
                type="button"
                onClick={addLine}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Product Row
              </button>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={line.productId}
                  onChange={(e) => updateLine(idx, { productId: e.target.value })}
                  className="col-span-12 sm:col-span-6 px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.productCode}) · Stock: {p.currentStock} {p.unit}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="Qty"
                  value={line.quantity}
                  onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                  className="col-span-4 sm:col-span-2 px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono tabular-nums"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Unit Price"
                  value={line.unitPrice}
                  onChange={(e) => updateLine(idx, { unitPrice: e.target.value })}
                  className="col-span-6 sm:col-span-3 px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove line"
                  className="col-span-2 sm:col-span-1 flex justify-center p-2 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <textarea
                rows={2}
                maxLength={LIMITS.NOTES_MAX}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Invoice reference, delivery details..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal / Total</span>
                <span className="font-mono font-bold tabular-nums text-[#142D4E]">{formatCurrency(draftTotal, sym)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-slate-600 text-xs">Paid Amount ({sym})</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={draftTotal}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder="0"
                  className="w-32 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-right text-xs font-mono tabular-nums"
                />
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200">
                <span className="text-slate-600 text-xs">Pending Balance</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-amber-700">
                  {formatCurrency(Math.max(0, draftTotal - (Number(paidAmount) || 0)), sym)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-lg hover:bg-slate-50">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#142D4E] rounded-lg hover:bg-[#1E3F6B] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Purchase & Update Stock'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Purchase Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={`Purchase ${viewing?.purchaseNumber || ''}`}
        subtitle={viewing ? `${viewing.supplierName} · ${formatDate(viewing.purchaseDate, settings.dateFormat)}` : undefined}
        size="lg"
      >
        {viewing && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Unit Price</th>
                    <th className="py-2 pl-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewing.items.map((item, i) => (
                    <tr key={i}>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-[#1E293B]">{item.productName}</p>
                        <p className="text-[11px] font-mono text-slate-400">{item.productCode}</p>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">{formatNumber(item.quantity)} {item.unit}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">{formatCurrency(item.unitPrice, sym)}</td>
                      <td className="py-2.5 pl-3 text-right font-mono text-xs font-semibold tabular-nums">{formatCurrency(item.lineTotal, sym)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pt-3 border-t border-slate-200 flex flex-col items-end gap-1 text-xs">
              <p>Total: <strong className="font-mono text-sm text-[#142D4E]">{formatCurrency(viewing.totalAmount, sym)}</strong></p>
              <p>Paid: <strong className="font-mono text-teal-700">{formatCurrency(viewing.paidAmount, sym)}</strong></p>
              <p>Pending: <strong className="font-mono text-amber-700">{formatCurrency(viewing.pendingAmount, sym)}</strong></p>
            </div>
            {viewing.notes && <p className="text-xs text-slate-600 pt-2 border-t border-slate-100">Notes: {viewing.notes}</p>}
          </div>
        )}
      </Modal>

      {/* Update Payment Modal */}
      <Modal
        open={Boolean(editingPay)}
        onClose={() => setEditingPay(null)}
        title={`Update Payment — ${editingPay?.purchaseNumber || ''}`}
        subtitle="Only payment amounts and notes are updated; stock quantities remain unchanged."
        size="sm"
      >
        <form onSubmit={handleSavePayment} className="space-y-4">
          <p className="text-xs text-slate-600">
            Order Total: <strong className="font-mono">{formatCurrency(editingPay?.totalAmount || 0, sym)}</strong>
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Paid Amount ({sym})</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max={editingPay?.totalAmount}
              required
              value={editPaid}
              onChange={(e) => setEditPaid(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              maxLength={LIMITS.NOTES_MAX}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingPay(null)} className="px-4 py-2 text-sm border border-slate-200 rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold text-white bg-[#142D4E] rounded-lg disabled:opacity-60">
              Save Payment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
