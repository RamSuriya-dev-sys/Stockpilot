import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2, Edit2, Eye, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { createSaleAtomic, updateSalePayment } from '../lib/db';
import { extractFriendlyError } from '../lib/firebase';
import { formatCurrency, formatDate, formatNumber, todayISO, LIMITS } from '../lib/format';
import type { Sale, TransactionItem } from '../lib/types';

interface DraftLine {
  productId: string;
  quantity: string;
  unitPrice: string;
}

export function SalesPage() {
  const { profile, canRecord, isAdmin } = useAuth();
  const { sales, products, settings } = useData();
  const toast = useToast();
  const sym = settings.currencySymbol || '₹';

  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [viewing, setViewing] = useState<Sale | null>(null);
  const [editingPay, setEditingPay] = useState<Sale | null>(null);
  const [editPaid, setEditPaid] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [saleDate, setSaleDate] = useState(todayISO());
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const openCreate = () => {
    const first = products.find((p) => p.currentStock > 0) || products[0];
    setCustomerName('');
    setSaleDate(todayISO());
    setLines(first ? [{ productId: first.id, quantity: '1', unitPrice: String(first.sellingPrice) }] : []);
    setPaidAmount('');
    setNotes('');
    setFormErr(null);
    setCreateOpen(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (dateFrom && s.saleDate < dateFrom) return false;
      if (dateTo && s.saleDate > dateTo) return false;
      if (!q) return true;
      return (
        s.saleNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.items.some((i) => i.productName.toLowerCase().includes(q))
      );
    });
  }, [sales, search, dateFrom, dateTo]);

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
    const first = products.find((p) => p.currentStock > 0) || products[0];
    if (!first) return;
    setLines([...lines, { productId: first.id, quantity: '1', unitPrice: String(first.sellingPrice) }]);
  };

  const updateLine = (idx: number, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.productId) {
          const prod = products.find((p) => p.id === patch.productId);
          if (prod) next.unitPrice = String(prod.sellingPrice);
        }
        return next;
      })
    );
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormErr(null);

    if (!customerName.trim()) {
      setFormErr('Please enter the customer name.');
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

    const paid = paidAmount.trim() === '' ? draftTotal : Number(paidAmount);
    if (!Number.isFinite(paid) || paid < 0) {
      setFormErr('Paid amount must be a valid non-negative number.');
      return;
    }

    setSaving(true);
    try {
      await createSaleAtomic(profile, {
        customerName: customerName.trim(),
        saleDate,
        items,
        paidAmount: paid,
        notes,
      });
      toast.success('Sale recorded and stock deducted automatically.');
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
      await updateSalePayment(editingPay, paid, editNotes);
      toast.success('Payment details updated.');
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
              placeholder="Search invoice, customer, product..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>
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
            disabled={products.length === 0}
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0D9488] text-white text-xs font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap self-start xl:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            New Sale
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[#142D4E]">No sales records found</p>
            <p className="text-xs text-slate-500 mt-1">Click &ldquo;New Sale&rdquo; to record an invoice and deduct inventory.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500 font-medium">
                  <th className="px-5 py-3">Invoice</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Pending</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs font-medium text-[#142D4E] whitespace-nowrap">
                      {s.saleNumber}
                      {s.isSampleData && <span className="ml-2 text-[11px] text-amber-700 font-sans">· Sample</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-800">{s.customerName}</td>
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDate(s.saleDate, settings.dateFormat)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{s.items.length} item(s)</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      {formatCurrency(s.totalAmount, sym)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatCurrency(s.pendingAmount, sym)}
                    </td>
                    <td className={`px-4 py-3 text-xs font-medium capitalize whitespace-nowrap ${
                      s.paymentStatus === 'paid' ? 'text-teal-700' : s.paymentStatus === 'partial' ? 'text-amber-700' : 'text-red-700'
                    }`}>
                      {s.paymentStatus}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewing(s)}
                          title="View sale"
                          className="p-1.5 rounded-md text-slate-500 hover:text-[#142D4E] hover:bg-slate-100"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {(isAdmin || s.createdBy === profile?.uid) && canRecord && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPay(s);
                              setEditPaid(String(s.paidAmount));
                              setEditNotes(s.notes || '');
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

      {/* Create Sale Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record New Sale"
        subtitle="Stock availability is verified atomically; insufficient stock sales are blocked."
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name *</label>
              <input
                required
                maxLength={LIMITS.NAME_MAX}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g., Kaveri Builders"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sale Date *</label>
              <input
                type="date"
                required
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="border-t border-b border-slate-100 py-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#142D4E]">Sale Line Items</p>
              <button
                type="button"
                onClick={addLine}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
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
                      {p.name} ({p.productCode}) · Available: {p.currentStock} {p.unit}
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
                placeholder="Site dispatch, reference notes..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Total Amount</span>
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
                  placeholder={String(draftTotal)}
                  className="w-32 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-right text-xs font-mono tabular-nums"
                />
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200">
                <span className="text-slate-600 text-xs">Pending Balance</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-amber-700">
                  {formatCurrency(Math.max(0, draftTotal - (paidAmount.trim() === '' ? draftTotal : Number(paidAmount) || 0)), sym)}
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
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-teal-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Sale & Deduct Stock'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Sale Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={`Invoice ${viewing?.saleNumber || ''}`}
        subtitle={viewing ? `${viewing.customerName} · ${formatDate(viewing.saleDate, settings.dateFormat)}` : undefined}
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
        title={`Update Payment — ${editingPay?.saleNumber || ''}`}
        subtitle="Only payment amounts and notes are updated; stock quantities remain unchanged."
        size="sm"
      >
        <form onSubmit={handleSavePayment} className="space-y-4">
          <p className="text-xs text-slate-600">
            Invoice Total: <strong className="font-mono">{formatCurrency(editingPay?.totalAmount || 0, sym)}</strong>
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
