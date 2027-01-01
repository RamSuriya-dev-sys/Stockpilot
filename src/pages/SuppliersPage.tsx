import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, Edit2, Trash2, History } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../components/Toast';
import { Modal, ConfirmDialog } from '../components/Modal';
import { saveSupplier, deleteSupplier } from '../lib/db';
import { extractFriendlyError } from '../lib/firebase';
import { formatCurrency, formatDate, LIMITS } from '../lib/format';
import type { Supplier } from '../lib/types';

const EMPTY_SUPPLIER = {
  supplierCode: '',
  name: '',
  companyName: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
};

export function SuppliersPage() {
  const { profile, isAdmin } = useAuth();
  const { suppliers, purchases, settings } = useData();
  const toast = useToast();
  const sym = settings.currencySymbol || '₹';

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [historyFor, setHistoryFor] = useState<Supplier | null>(null);
  const [deleting, setDeleting] = useState<Supplier | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_SUPPLIER);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.companyName || '').toLowerCase().includes(q) ||
        (s.contactPerson || '').toLowerCase().includes(q) ||
        s.supplierCode.toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const supplierStats = useMemo(() => {
    const map = new Map<string, { count: number; total: number; pending: number }>();
    purchases.forEach((p) => {
      const prev = map.get(p.supplierId) || { count: 0, total: 0, pending: 0 };
      map.set(p.supplierId, {
        count: prev.count + 1,
        total: prev.total + Number(p.totalAmount || 0),
        pending: prev.pending + Number(p.pendingAmount || 0),
      });
    });
    return map;
  }, [purchases]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_SUPPLIER);
    setModalOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setForm({
      supplierCode: s.supplierCode,
      name: s.name,
      companyName: s.companyName || '',
      contactPerson: s.contactPerson || '',
      phone: s.phone || '',
      email: s.email || '',
      address: s.address || '',
      notes: s.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !form.name.trim()) return;
    setSaving(true);
    try {
      await saveSupplier(profile.uid, form, editing?.id);
      toast.success(editing ? `Updated supplier "${form.name}".` : `Added supplier "${form.name}".`);
      setModalOpen(false);
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      await deleteSupplier(deleting.id);
      toast.success(`Deleted supplier "${deleting.name}".`);
      setDeleting(null);
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const historyPurchases = historyFor ? purchases.filter((p) => p.supplierId === historyFor.id) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier, company, contact..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B] whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Supplier
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[#142D4E]">No suppliers found</p>
            <p className="text-xs text-slate-500 mt-1">Add your suppliers to link them to products and purchase orders.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500 font-medium">
                  <th className="px-5 py-3">Code</th>
                  <th className="px-4 py-3">Supplier / Company</th>
                  <th className="px-4 py-3">Contact Person</th>
                  <th className="px-4 py-3">Phone &amp; Email</th>
                  <th className="px-4 py-3 text-right">Purchases</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const st = supplierStats.get(s.id) || { count: 0, total: 0, pending: 0 };
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">{s.supplierCode}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#1E293B]">
                          {s.name}
                          {s.isSampleData && <span className="ml-2 text-[11px] text-amber-700 font-normal">· Sample</span>}
                        </p>
                        {s.companyName && <p className="text-xs text-slate-400">{s.companyName}</p>}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">{s.contactPerson || '—'}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p className="tabular-nums">{s.phone || '—'}</p>
                        {s.email && <p className="text-slate-400">{s.email}</p>}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-[#142D4E]">{formatCurrency(st.total, sym)}</p>
                        <p className="text-[11px] text-slate-400 font-sans">{st.count} order(s)</p>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setHistoryFor(s)}
                            title="Purchase history"
                            className="p-1.5 rounded-md text-slate-500 hover:text-[#142D4E] hover:bg-slate-100"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(s)}
                                title="Edit supplier"
                                className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleting(s)}
                                title="Delete supplier"
                                className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Supplier Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Supplier' : 'Add Supplier'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Name *</label>
              <input
                required
                maxLength={LIMITS.SHORT_NAME_MAX}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Code</label>
              <input
                maxLength={40}
                value={form.supplierCode}
                onChange={(e) => setForm({ ...form, supplierCode: e.target.value })}
                placeholder="Auto-generated if blank"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Company Name</label>
              <input
                maxLength={LIMITS.NAME_MAX}
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Person</label>
              <input
                maxLength={LIMITS.SHORT_NAME_MAX}
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                maxLength={LIMITS.PHONE_MAX}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                maxLength={LIMITS.EMAIL_MAX}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
              <input
                maxLength={LIMITS.ADDRESS_MAX}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <textarea
                rows={2}
                maxLength={LIMITS.NOTES_MAX}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#142D4E] rounded-lg hover:bg-[#1E3F6B] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Supplier Purchase History Modal */}
      <Modal
        open={Boolean(historyFor)}
        onClose={() => setHistoryFor(null)}
        title={`Purchase History — ${historyFor?.name || ''}`}
        size="lg"
      >
        {historyPurchases.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No purchases recorded from this supplier yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs text-slate-500 font-medium">
                  <th className="py-2 pr-3">PO Number</th>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Items</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 pl-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyPurchases.map((po) => (
                  <tr key={po.id}>
                    <td className="py-2.5 pr-3 font-mono text-xs text-[#142D4E]">{po.purchaseNumber}</td>
                    <td className="py-2.5 px-3 text-xs tabular-nums text-slate-600">{formatDate(po.purchaseDate, settings.dateFormat)}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{po.items.length} item(s)</td>
                    <td className="py-2.5 px-3 text-xs capitalize">{po.paymentStatus}</td>
                    <td className="py-2.5 pl-3 text-right font-mono text-xs tabular-nums font-semibold">{formatCurrency(po.totalAmount, sym)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Supplier"
        description={`Delete "${deleting?.name}" from your supplier directory? Existing purchase records remain preserved.`}
        confirmLabel="Delete Supplier"
      />
    </div>
  );
}
