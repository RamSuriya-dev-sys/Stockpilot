import { useMemo, useState, type FormEvent } from 'react';
import {
  Plus,
  Search,
  Download,
  Edit2,
  Trash2,
  Eye,
  FolderPlus,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../components/Toast';
import { Modal, ConfirmDialog } from '../components/Modal';
import {
  createProductWithLock,
  updateProductWithLock,
  deleteProductWithLock,
  saveCategory,
  deleteCategory,
} from '../lib/db';
import { extractFriendlyError } from '../lib/firebase';
import {
  formatCurrency,
  formatNumber,
  formatDate,
  stockStatus,
  exportToCSV,
  exportToExcel,
  LIMITS,
} from '../lib/format';
import type { Product } from '../lib/types';

type SortKey = 'newest' | 'name' | 'price_asc' | 'price_desc' | 'stock_asc' | 'stock_desc';

const DEFAULT_CATEGORIES = [
  'Raw Materials',
  'Building Materials',
  'Electrical',
  'Hardware',
  'General Products',
];

const EMPTY_FORM = {
  productCode: '',
  name: '',
  category: 'Raw Materials',
  description: '',
  unit: 'Bag',
  purchasePrice: '',
  sellingPrice: '',
  currentStock: '',
  minStockLevel: '',
  supplierId: '',
};

export function ProductsPage() {
  const { profile, isAdmin } = useAuth();
  const { products, categories, suppliers, settings } = useData();
  const toast = useToast();
  const sym = settings.currencySymbol || '₹';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('newest');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [viewing, setViewing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const categoryOptions = useMemo(() => {
    const names = new Set<string>(categories.map((c) => c.name));
    products.forEach((p) => names.add(p.category));
    if (names.size === 0) DEFAULT_CATEGORIES.forEach((c) => names.add(c));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [categories, products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.productCode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.supplierName || '').toLowerCase().includes(q)
      );
    });
    const sorted = [...list];
    switch (sortKey) {
      case 'name':
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'price_asc':
        sorted.sort((a, b) => a.sellingPrice - b.sellingPrice);
        break;
      case 'price_desc':
        sorted.sort((a, b) => b.sellingPrice - a.sellingPrice);
        break;
      case 'stock_asc':
        sorted.sort((a, b) => a.currentStock - b.currentStock);
        break;
      case 'stock_desc':
        sorted.sort((a, b) => b.currentStock - a.currentStock);
        break;
      default:
        break;
    }
    return sorted;
  }, [products, search, categoryFilter, sortKey]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      category: categoryOptions[0] || 'Raw Materials',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      productCode: p.productCode,
      name: p.name,
      category: p.category,
      description: p.description || '',
      unit: p.unit,
      purchasePrice: String(p.purchasePrice),
      sellingPrice: String(p.sellingPrice),
      currentStock: String(p.currentStock),
      minStockLevel: String(p.minStockLevel),
      supplierId: p.supplierId || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormError(null);

    const purchasePrice = Number(form.purchasePrice);
    const sellingPrice = Number(form.sellingPrice);
    const currentStock = Number(form.currentStock);
    const minStockLevel = Number(form.minStockLevel);

    if (!form.name.trim() || !form.productCode.trim() || !form.unit.trim()) {
      setFormError('Product Name, SKU Code, and Unit are required.');
      return;
    }
    if ([purchasePrice, sellingPrice, currentStock, minStockLevel].some((n) => !Number.isFinite(n) || n < 0)) {
      setFormError('Prices and stock values must be valid non-negative numbers.');
      return;
    }

    const sup = suppliers.find((s) => s.id === form.supplierId);
    setSaving(true);
    try {
      const payload = {
        productCode: form.productCode.trim(),
        name: form.name.trim(),
        category: form.category.trim() || 'General Products',
        description: form.description.trim(),
        unit: form.unit.trim(),
        purchasePrice,
        sellingPrice,
        currentStock,
        minStockLevel,
        supplierId: sup?.id || '',
        supplierName: sup?.name || '',
      };
      if (editing) {
        await updateProductWithLock(profile, editing, payload);
        toast.success(`Updated "${payload.name}".`);
      } else {
        await createProductWithLock(profile, payload);
        toast.success(`Added "${payload.name}" to inventory.`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      await deleteProductWithLock(deleting);
      toast.success(`Deleted "${deleting.name}".`);
      setDeleting(null);
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !newCatName.trim()) return;
    setSaving(true);
    try {
      await saveCategory(profile.uid, { name: newCatName.trim(), description: newCatDesc.trim() });
      setNewCatName('');
      setNewCatDesc('');
      toast.success('Category added.');
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const exportRows = () =>
    filtered.map((p) => ({
      SKU: p.productCode,
      Name: p.name,
      Category: p.category,
      Unit: p.unit,
      'Purchase Price': p.purchasePrice,
      'Selling Price': p.sellingPrice,
      'Current Stock': p.currentStock,
      'Min Stock Level': p.minStockLevel,
      'Inventory Value': Number((p.currentStock * p.purchasePrice).toFixed(2)),
      Supplier: p.supplierName || '',
      Status: stockStatus(p.currentStock, p.minStockLevel),
      'Sample Data': p.isSampleData ? 'Yes' : 'No',
    }));

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, SKU, category, supplier..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="all">All Categories</option>
            {categoryOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            aria-label="Sort products"
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="newest">Sort: Newest</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="stock_asc">Stock: Low to High</option>
            <option value="stock_desc">Stock: High to Low</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportToCSV('stockpilot-products', exportRows())}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportToExcel('stockpilot-products', 'Products', exportRows())}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setCatModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Categories
              </button>
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#142D4E] text-white rounded-lg text-xs font-semibold hover:bg-[#1E3F6B] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Product
              </button>
            </>
          )}
        </div>
      </div>

      {/* Product Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-[#142D4E]">No matching products</p>
            <p className="text-xs text-slate-500 mt-1">
              {products.length === 0
                ? 'Start by adding your first product or loading sample data from the Dashboard.'
                : 'Adjust your search or category filter.'}
            </p>
            {isAdmin && products.length === 0 && (
              <button
                type="button"
                onClick={openAdd}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Product
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500 font-medium">
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Purchase</th>
                  <th className="px-4 py-3 text-right">Selling</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const st = stockStatus(p.currentStock, p.minStockLevel);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {p.productCode}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#1E293B]">
                          {p.name}
                          {p.isSampleData && <span className="ml-2 text-[11px] text-amber-700 font-normal">· Sample</span>}
                        </p>
                        {p.supplierName && (
                          <p className="text-xs text-slate-400 truncate max-w-[220px]">{p.supplierName}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{p.category}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {formatCurrency(p.purchasePrice, sym)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#142D4E] font-medium whitespace-nowrap">
                        {formatCurrency(p.sellingPrice, sym)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                        {formatNumber(p.currentStock)} <span className="text-slate-400 font-sans">{p.unit}</span>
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
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewing(p)}
                            title="View details"
                            className="p-1.5 rounded-md text-slate-500 hover:text-[#142D4E] hover:bg-slate-100"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(p)}
                                title="Edit product"
                                className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleting(p)}
                                title="Delete product"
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

      {/* Add/Edit Product Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Product' : 'Add New Product'}
        subtitle="Product Code / SKU uniqueness is verified atomically in Firestore."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Product Name *</label>
              <input
                required
                maxLength={LIMITS.NAME_MAX}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Cement 50 kg"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Product Code / SKU *</label>
              <input
                required
                maxLength={LIMITS.SKU_MAX}
                value={form.productCode}
                onChange={(e) => setForm({ ...form, productCode: e.target.value })}
                placeholder="e.g., MAT-CEM-001"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:border-[#2563EB]"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit of Measurement *</label>
              <input
                required
                maxLength={LIMITS.UNIT_MAX}
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="Bag, Kg, Piece, Cubic Ft..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Price ({sym}) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.purchasePrice}
                onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Selling Price ({sym}) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {editing ? 'Current Stock *' : 'Opening Stock *'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.currentStock}
                onChange={(e) => setForm({ ...form, currentStock: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Minimum Stock Level *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.minStockLevel}
                onChange={(e) => setForm({ ...form, minStockLevel: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Default Supplier</label>
              <select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:border-[#2563EB]"
              >
                <option value="">None selected</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={3}
                maxLength={LIMITS.DESC_MAX}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Material grade, dimensions, specifications..."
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Product Details Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name || 'Product Details'}
        subtitle={viewing ? `SKU: ${viewing.productCode}` : undefined}
        size="md"
      >
        {viewing && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Detail label="Category" value={viewing.category} />
              <Detail label="Unit" value={viewing.unit} />
              <Detail label="Purchase Price" value={formatCurrency(viewing.purchasePrice, sym)} mono />
              <Detail label="Selling Price" value={formatCurrency(viewing.sellingPrice, sym)} mono />
              <Detail label="Current Stock" value={`${formatNumber(viewing.currentStock)} ${viewing.unit}`} mono />
              <Detail label="Minimum Stock" value={`${formatNumber(viewing.minStockLevel)} ${viewing.unit}`} mono />
              <Detail label="Stock Value" value={formatCurrency(viewing.currentStock * viewing.purchasePrice, sym)} mono />
              <Detail label="Supplier" value={viewing.supplierName || '—'} />
              <Detail label="Date Added" value={formatDate(viewing.createdAt, settings.dateFormat)} mono />
              {viewing.standardizedFrom && (
                <Detail label="Standardized From" value={viewing.standardizedFrom} />
              )}
            </dl>
            {viewing.description && (
              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs font-medium text-slate-500 mb-1">Description</p>
                <p className="text-slate-700 leading-relaxed">{viewing.description}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Category Manager Modal */}
      <Modal open={catModalOpen} onClose={() => setCatModalOpen(false)} title="Manage Categories" size="md">
        <form onSubmit={handleAddCategory} className="space-y-3 mb-5 pb-5 border-b border-slate-100">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              required
              maxLength={LIMITS.CATEGORY_MAX}
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name"
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
            />
            <input
              maxLength={300}
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B] disabled:opacity-60"
          >
            Add Category
          </button>
        </form>
        <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
          {categories.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No custom categories saved yet.</p>
          ) : (
            categories.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-[#1E293B]">
                    {c.name}
                    {c.isSampleData && <span className="ml-2 text-[11px] text-amber-700 font-normal">· Sample</span>}
                  </p>
                  {c.description && <p className="text-xs text-slate-500">{c.description}</p>}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await deleteCategory(c.id);
                      toast.success(`Removed category "${c.name}".`);
                    } catch (err) {
                      toast.error(extractFriendlyError(err));
                    }
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Product"
        description={`Are you sure you want to permanently delete "${deleting?.name}" (${deleting?.productCode})? Existing purchase/sales history will remain intact.`}
        confirmLabel="Delete Product"
      />
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`mt-0.5 text-sm font-medium text-[#1E293B] ${mono ? 'font-mono tabular-nums' : ''}`}>
        {value}
      </dd>
    </div>
  );
}
