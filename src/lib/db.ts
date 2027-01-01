import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  runTransaction,
  serverTimestamp,
  query,
  where,
  limit,
} from 'firebase/firestore';
import {
  db,
  OperationType,
  handleFirestoreError,
  BOOTSTRAP_ADMIN_EMAIL,
} from './firebase';
import { clip, LIMITS, skuToSlug, SKU_PATTERN, generateDocCode } from './format';
import type {
  UserProfile,
  Category,
  Supplier,
  Product,
  Purchase,
  Sale,
  TransactionItem,
  PaymentStatus,
  MovementType,
  BusinessSettings,
  StandardizationSuggestion,
  ConfidenceLevel,
} from './types';

function makeId(): string {
  return doc(collection(db, '_ids')).id;
}

export function defaultSettingsData(uid: string): Omit<BusinessSettings, 'updatedAt'> {
  return {
    businessName: 'StockPilot Enterprise',
    tagline: 'Smart Inventory. Better Decisions.',
    address: '',
    phone: '',
    email: '',
    currency: 'INR',
    currencySymbol: '₹',
    dateFormat: 'DD/MM/YYYY',
    sampleDataLoaded: false,
    updatedBy: uid,
  };
}

// --- User Profile ---
export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
  emailVerified: boolean
): Promise<UserProfile> {
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<UserProfile, 'id'>) };
    }
    const isBootstrap =
      email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() && emailVerified;
    const profilePayload = {
      uid,
      email: clip(email, LIMITS.EMAIL_MAX),
      displayName: clip(displayName || email.split('@')[0] || 'User', LIMITS.SHORT_NAME_MAX),
      role: isBootstrap ? ('admin' as const) : ('staff' as const),
      canRecordTransactions: isBootstrap,
      isActive: true,
      department: isBootstrap ? 'Administration' : 'Operations',
      phone: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);
    const fresh = await getDoc(ref);
    return { id: fresh.id, ...(fresh.data() as Omit<UserProfile, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateOwnProfile(
  uid: string,
  data: { displayName: string; department?: string; phone?: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clip(data.displayName, LIMITS.SHORT_NAME_MAX),
      department: clip(data.department || '', 100),
      phone: clip(data.phone || '', LIMITS.PHONE_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminUpdateUser(
  uid: string,
  data: {
    displayName: string;
    role: 'admin' | 'staff';
    canRecordTransactions: boolean;
    isActive: boolean;
    department?: string;
    phone?: string;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clip(data.displayName, LIMITS.SHORT_NAME_MAX),
      role: data.role,
      canRecordTransactions: data.role === 'admin' ? true : Boolean(data.canRecordTransactions),
      isActive: Boolean(data.isActive),
      department: clip(data.department || '', 100),
      phone: clip(data.phone || '', LIMITS.PHONE_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminDeleteUser(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

// --- Categories ---
export async function saveCategory(
  actorUid: string,
  data: { name: string; description?: string },
  existingId?: string
): Promise<string> {
  const id = existingId || makeId();
  const payload = {
    name: clip(data.name, LIMITS.CATEGORY_MAX),
    description: clip(data.description || '', 300),
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'categories', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'categories', id), {
        ...payload,
        isSampleData: false,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `categories/${id}`);
  }
}

export async function deleteCategory(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${id}`);
  }
}

// --- Suppliers ---
export async function saveSupplier(
  actorUid: string,
  data: {
    supplierCode?: string;
    name: string;
    companyName?: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
  },
  existingId?: string
): Promise<string> {
  const id = existingId || makeId();
  const baseFields = {
    supplierCode: clip(data.supplierCode || generateDocCode('SUP'), 40),
    name: clip(data.name, LIMITS.SHORT_NAME_MAX),
    companyName: clip(data.companyName || '', LIMITS.NAME_MAX),
    contactPerson: clip(data.contactPerson || '', LIMITS.SHORT_NAME_MAX),
    phone: clip(data.phone || '', LIMITS.PHONE_MAX),
    email: clip(data.email || '', LIMITS.EMAIL_MAX),
    address: clip(data.address || '', LIMITS.ADDRESS_MAX),
    notes: clip(data.notes || '', LIMITS.NOTES_MAX),
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'suppliers', id), {
        ...baseFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'suppliers', id), {
        ...baseFields,
        isSampleData: false,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `suppliers/${id}`);
  }
}

export async function deleteSupplier(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'suppliers', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `suppliers/${id}`);
  }
}

// --- Products (with atomic SKU uniqueness index) ---
export interface ProductInput {
  productCode: string;
  name: string;
  category: string;
  description?: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  currentStock: number;
  minStockLevel: number;
  supplierId?: string;
  supplierName?: string;
}

export async function createProductWithLock(
  actor: UserProfile,
  input: ProductInput
): Promise<string> {
  const code = clip(input.productCode, LIMITS.SKU_MAX);
  if (!code || !SKU_PATTERN.test(code)) {
    throw new Error('Product Code / SKU may only contain letters, numbers, dashes, underscores, slashes, or dots.');
  }
  if (input.currentStock < 0 || input.minStockLevel < 0 || input.purchasePrice < 0 || input.sellingPrice < 0) {
    throw new Error('Prices and stock quantities cannot be negative.');
  }

  const slug = skuToSlug(code);
  const productId = makeId();
  const productRef = doc(db, 'products', productId);
  const lockRef = doc(db, 'productCodes', slug);

  try {
    await runTransaction(db, async (tx) => {
      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists()) {
        throw new Error(`DUPLICATE_SKU:Product code "${code}" is already in use. Please choose a unique SKU.`);
      }
      tx.set(lockRef, {
        productId,
        productCode: code,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });
      tx.set(productRef, {
        productCode: code,
        name: clip(input.name, LIMITS.NAME_MAX),
        category: clip(input.category, LIMITS.CATEGORY_MAX),
        description: clip(input.description || '', LIMITS.DESC_MAX),
        unit: clip(input.unit, LIMITS.UNIT_MAX),
        purchasePrice: Number(input.purchasePrice),
        sellingPrice: Number(input.sellingPrice),
        currentStock: Number(input.currentStock),
        minStockLevel: Number(input.minStockLevel),
        supplierId: clip(input.supplierId || '', 128),
        supplierName: clip(input.supplierName || '', LIMITS.NAME_MAX),
        standardizedFrom: '',
        isSampleData: false,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (input.currentStock > 0) {
        const moveRef = doc(db, 'stockMovements', makeId());
        tx.set(moveRef, {
          productId,
          productName: clip(input.name, LIMITS.NAME_MAX),
          productCode: code,
          movementType: 'initial' as MovementType,
          quantity: Number(input.currentStock),
          previousStock: 0,
          updatedStock: Number(input.currentStock),
          reason: 'Opening stock recorded on product creation',
          referenceId: productId,
          referenceType: 'product',
          isSampleData: false,
          performedBy: actor.uid,
          performedByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
          createdAt: serverTimestamp(),
        });
      }

      if (input.currentStock <= input.minStockLevel) {
        const isCritical = input.currentStock <= 0 || (input.minStockLevel > 0 && input.currentStock <= input.minStockLevel * 0.5);
        const notifRef = doc(db, 'notifications', makeId());
        tx.set(notifRef, {
          type: isCritical ? 'critical_stock' : 'low_stock',
          title: clip(`${isCritical ? 'Critical' : 'Low'} stock: ${input.name}`, LIMITS.NAME_MAX),
          message: clip(`${input.currentStock} ${input.unit} available (minimum threshold: ${input.minStockLevel} ${input.unit}).`, 400),
          productId,
          isRead: false,
          isSampleData: false,
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
        });
      }
    });
    return productId;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('DUPLICATE_SKU:')) {
      throw new Error(error.message.replace('DUPLICATE_SKU:', ''));
    }
    handleFirestoreError(error, OperationType.WRITE, `products/${productId}`);
  }
}

export async function updateProductWithLock(
  actor: UserProfile,
  existingProduct: Product,
  input: ProductInput
): Promise<void> {
  const newCode = clip(input.productCode, LIMITS.SKU_MAX);
  if (!newCode || !SKU_PATTERN.test(newCode)) {
    throw new Error('Product Code / SKU may only contain letters, numbers, dashes, underscores, slashes, or dots.');
  }
  if (input.currentStock < 0 || input.minStockLevel < 0 || input.purchasePrice < 0 || input.sellingPrice < 0) {
    throw new Error('Prices and stock quantities cannot be negative.');
  }

  const oldSlug = skuToSlug(existingProduct.productCode);
  const newSlug = skuToSlug(newCode);
  const productRef = doc(db, 'products', existingProduct.id);

  try {
    await runTransaction(db, async (tx) => {
      const prodSnap = await tx.get(productRef);
      if (!prodSnap.exists()) throw new Error('PRODUCT_NOT_FOUND:Product record no longer exists.');
      const currentData = prodSnap.data() as Product;

      if (oldSlug !== newSlug) {
        const newLockRef = doc(db, 'productCodes', newSlug);
        const newLockSnap = await tx.get(newLockRef);
        if (newLockSnap.exists() && newLockSnap.data().productId !== existingProduct.id) {
          throw new Error(`DUPLICATE_SKU:Product code "${newCode}" is already used by another product.`);
        }
        tx.delete(doc(db, 'productCodes', oldSlug));
        tx.set(newLockRef, {
          productId: existingProduct.id,
          productCode: newCode,
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
        });
      }

      tx.update(productRef, {
        productCode: newCode,
        name: clip(input.name, LIMITS.NAME_MAX),
        category: clip(input.category, LIMITS.CATEGORY_MAX),
        description: clip(input.description || '', LIMITS.DESC_MAX),
        unit: clip(input.unit, LIMITS.UNIT_MAX),
        purchasePrice: Number(input.purchasePrice),
        sellingPrice: Number(input.sellingPrice),
        currentStock: Number(input.currentStock),
        minStockLevel: Number(input.minStockLevel),
        supplierId: clip(input.supplierId || '', 128),
        supplierName: clip(input.supplierName || '', LIMITS.NAME_MAX),
        updatedAt: serverTimestamp(),
      });

      if (currentData.currentStock !== Number(input.currentStock)) {
        const moveRef = doc(db, 'stockMovements', makeId());
        tx.set(moveRef, {
          productId: existingProduct.id,
          productName: clip(input.name, LIMITS.NAME_MAX),
          productCode: newCode,
          movementType: 'adjustment' as MovementType,
          quantity: Math.abs(Number(input.currentStock) - currentData.currentStock),
          previousStock: currentData.currentStock,
          updatedStock: Number(input.currentStock),
          reason: 'Stock updated during product edit',
          referenceId: existingProduct.id,
          referenceType: 'product_edit',
          isSampleData: existingProduct.isSampleData,
          performedBy: actor.uid,
          performedByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && (error.message.startsWith('DUPLICATE_SKU:') || error.message.startsWith('PRODUCT_NOT_FOUND:'))) {
      throw new Error(error.message.split(':').slice(1).join(':'));
    }
    handleFirestoreError(error, OperationType.UPDATE, `products/${existingProduct.id}`);
  }
}

export async function deleteProductWithLock(product: Product): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', product.id));
    batch.delete(doc(db, 'productCodes', skuToSlug(product.productCode)));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${product.id}`);
  }
}

// --- Stock Movements (Atomic) ---
export async function adjustStockAtomic(
  actor: UserProfile,
  params: {
    productId: string;
    movementType: 'stock_in' | 'stock_out' | 'adjustment';
    quantity: number; // for stock_in/stock_out: delta (>0); for adjustment: target stock level (>=0)
    reason: string;
  }
): Promise<void> {
  const reason = clip(params.reason, LIMITS.REASON_MAX);
  if (!reason) throw new Error('A reason is required for every stock operation.');
  if (params.movementType !== 'adjustment' && params.quantity <= 0) {
    throw new Error('Quantity must be greater than zero.');
  }
  if (params.movementType === 'adjustment' && params.quantity < 0) {
    throw new Error('Adjusted stock cannot be negative.');
  }

  const productRef = doc(db, 'products', params.productId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(productRef);
      if (!snap.exists()) throw new Error('CUSTOM:Selected product was not found.');
      const prod = snap.data() as Product;
      const previousStock = Number(prod.currentStock);
      let updatedStock = previousStock;
      let moveQty = 0;

      if (params.movementType === 'stock_in') {
        updatedStock = previousStock + params.quantity;
        moveQty = params.quantity;
      } else if (params.movementType === 'stock_out') {
        updatedStock = previousStock - params.quantity;
        moveQty = params.quantity;
      } else {
        updatedStock = params.quantity;
        moveQty = Math.abs(updatedStock - previousStock);
      }

      if (updatedStock < 0) {
        throw new Error(`CUSTOM:Insufficient stock for ${prod.name}. Available: ${previousStock} ${prod.unit}.`);
      }

      tx.update(productRef, {
        currentStock: updatedStock,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'stockMovements', makeId()), {
        productId: params.productId,
        productName: prod.name,
        productCode: prod.productCode,
        movementType: params.movementType,
        quantity: moveQty,
        previousStock,
        updatedStock,
        reason,
        referenceId: '',
        referenceType: 'manual',
        isSampleData: prod.isSampleData,
        performedBy: actor.uid,
        performedByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
        createdAt: serverTimestamp(),
      });

      if (updatedStock <= prod.minStockLevel && updatedStock < previousStock) {
        const isCritical = updatedStock <= 0 || (prod.minStockLevel > 0 && updatedStock <= prod.minStockLevel * 0.5);
        tx.set(doc(db, 'notifications', makeId()), {
          type: isCritical ? 'critical_stock' : 'low_stock',
          title: clip(`${isCritical ? 'Critical' : 'Low'} stock: ${prod.name}`, LIMITS.NAME_MAX),
          message: clip(`${updatedStock} ${prod.unit} remaining after ${params.movementType.replace('_', ' ')} (min: ${prod.minStockLevel} ${prod.unit}).`, 400),
          productId: params.productId,
          isRead: false,
          isSampleData: prod.isSampleData,
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('CUSTOM:')) {
      throw new Error(error.message.replace('CUSTOM:', ''));
    }
    handleFirestoreError(error, OperationType.WRITE, `products/${params.productId}`);
  }
}

// --- Purchases (Atomic stock increment) ---
export async function createPurchaseAtomic(
  actor: UserProfile,
  data: {
    supplierId: string;
    supplierName: string;
    purchaseDate: string;
    items: TransactionItem[];
    paidAmount: number;
    notes?: string;
  }
): Promise<string> {
  if (data.items.length === 0) throw new Error('Add at least one product to the purchase.');
  if (data.items.length > LIMITS.MAX_LINE_ITEMS) throw new Error('Maximum 50 line items per purchase.');
  const subtotal = data.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const totalAmount = Number(subtotal.toFixed(2));
  const paidAmount = Math.min(Math.max(0, Number(data.paidAmount)), totalAmount);
  const pendingAmount = Number((totalAmount - paidAmount).toFixed(2));
  const paymentStatus: PaymentStatus =
    pendingAmount <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'pending';

  const purchaseId = makeId();
  const purchaseNumber = generateDocCode('PO');

  // Aggregate quantities per productId so duplicate lines in one PO read/write cleanly
  const qtyByProduct = new Map<string, number>();
  for (const item of data.items) {
    if (item.quantity <= 0 || item.unitPrice < 0) {
      throw new Error('Item quantities must be positive and prices cannot be negative.');
    }
    qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
  }

  try {
    await runTransaction(db, async (tx) => {
      const productIds = Array.from(qtyByProduct.keys());
      const prodSnaps = new Map<string, Product>();
      for (const pid of productIds) {
        const snap = await tx.get(doc(db, 'products', pid));
        if (!snap.exists()) {
          throw new Error('CUSTOM:One or more selected products no longer exist.');
        }
        prodSnaps.set(pid, { id: snap.id, ...(snap.data() as Omit<Product, 'id'>) });
      }

      const normalizedItems: TransactionItem[] = data.items.map((item) => ({
        productId: item.productId,
        productName: clip(item.productName, LIMITS.NAME_MAX),
        productCode: clip(item.productCode, LIMITS.SKU_MAX),
        unit: clip(item.unit, LIMITS.UNIT_MAX),
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        lineTotal: Number((item.quantity * item.unitPrice).toFixed(2)),
      }));

      tx.set(doc(db, 'purchases', purchaseId), {
        purchaseNumber,
        supplierId: clip(data.supplierId, 128),
        supplierName: clip(data.supplierName, LIMITS.NAME_MAX),
        purchaseDate: clip(data.purchaseDate, 32),
        items: normalizedItems,
        subtotal: totalAmount,
        totalAmount,
        paidAmount,
        pendingAmount,
        paymentStatus,
        notes: clip(data.notes || '', LIMITS.NOTES_MAX),
        stockApplied: true,
        isSampleData: false,
        createdBy: actor.uid,
        createdByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const [pid, addQty] of qtyByProduct.entries()) {
        const prod = prodSnaps.get(pid)!;
        const previousStock = Number(prod.currentStock);
        const updatedStock = previousStock + addQty;
        tx.update(doc(db, 'products', pid), {
          currentStock: updatedStock,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'stockMovements', makeId()), {
          productId: pid,
          productName: prod.name,
          productCode: prod.productCode,
          movementType: 'purchase' as MovementType,
          quantity: addQty,
          previousStock,
          updatedStock,
          reason: `Purchase ${purchaseNumber} from ${clip(data.supplierName, 80)}`,
          referenceId: purchaseId,
          referenceType: 'purchase',
          isSampleData: false,
          performedBy: actor.uid,
          performedByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
          createdAt: serverTimestamp(),
        });
      }
    });
    return purchaseId;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('CUSTOM:')) {
      throw new Error(error.message.replace('CUSTOM:', ''));
    }
    handleFirestoreError(error, OperationType.WRITE, `purchases/${purchaseId}`);
  }
}

export async function updatePurchasePayment(
  purchase: Purchase,
  paidAmount: number,
  notes: string
): Promise<void> {
  const safePaid = Math.min(Math.max(0, Number(paidAmount)), purchase.totalAmount);
  const pendingAmount = Number((purchase.totalAmount - safePaid).toFixed(2));
  const paymentStatus: PaymentStatus =
    pendingAmount <= 0 ? 'paid' : safePaid > 0 ? 'partial' : 'pending';
  try {
    await updateDoc(doc(db, 'purchases', purchase.id), {
      paidAmount: safePaid,
      pendingAmount,
      paymentStatus,
      notes: clip(notes, LIMITS.NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchases/${purchase.id}`);
  }
}

// --- Sales (Atomic stock check + decrement) ---
export async function createSaleAtomic(
  actor: UserProfile,
  data: {
    customerName: string;
    saleDate: string;
    items: TransactionItem[];
    paidAmount: number;
    notes?: string;
  }
): Promise<string> {
  if (data.items.length === 0) throw new Error('Add at least one product to the sale.');
  if (data.items.length > LIMITS.MAX_LINE_ITEMS) throw new Error('Maximum 50 line items per sale.');
  const subtotal = data.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const totalAmount = Number(subtotal.toFixed(2));
  const paidAmount = Math.min(Math.max(0, Number(data.paidAmount)), totalAmount);
  const pendingAmount = Number((totalAmount - paidAmount).toFixed(2));
  const paymentStatus: PaymentStatus =
    pendingAmount <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'pending';

  const saleId = makeId();
  const saleNumber = generateDocCode('INV');

  const qtyByProduct = new Map<string, number>();
  for (const item of data.items) {
    if (item.quantity <= 0 || item.unitPrice < 0) {
      throw new Error('Item quantities must be positive and prices cannot be negative.');
    }
    qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
  }

  try {
    await runTransaction(db, async (tx) => {
      const productIds = Array.from(qtyByProduct.keys());
      const prodSnaps = new Map<string, Product>();
      for (const pid of productIds) {
        const snap = await tx.get(doc(db, 'products', pid));
        if (!snap.exists()) {
          throw new Error('CUSTOM:One or more selected products no longer exist.');
        }
        const prod = { id: snap.id, ...(snap.data() as Omit<Product, 'id'>) };
        const needed = qtyByProduct.get(pid) || 0;
        if (prod.currentStock < needed) {
          throw new Error(
            `CUSTOM:Insufficient stock for "${prod.name}". Available: ${prod.currentStock} ${prod.unit}, Requested: ${needed} ${prod.unit}.`
          );
        }
        prodSnaps.set(pid, prod);
      }

      const normalizedItems: TransactionItem[] = data.items.map((item) => ({
        productId: item.productId,
        productName: clip(item.productName, LIMITS.NAME_MAX),
        productCode: clip(item.productCode, LIMITS.SKU_MAX),
        unit: clip(item.unit, LIMITS.UNIT_MAX),
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        lineTotal: Number((item.quantity * item.unitPrice).toFixed(2)),
      }));

      tx.set(doc(db, 'sales', saleId), {
        saleNumber,
        customerName: clip(data.customerName, LIMITS.NAME_MAX),
        saleDate: clip(data.saleDate, 32),
        items: normalizedItems,
        subtotal: totalAmount,
        totalAmount,
        paidAmount,
        pendingAmount,
        paymentStatus,
        notes: clip(data.notes || '', LIMITS.NOTES_MAX),
        stockApplied: true,
        isSampleData: false,
        createdBy: actor.uid,
        createdByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const [pid, decQty] of qtyByProduct.entries()) {
        const prod = prodSnaps.get(pid)!;
        const previousStock = Number(prod.currentStock);
        const updatedStock = previousStock - decQty;
        tx.update(doc(db, 'products', pid), {
          currentStock: updatedStock,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'stockMovements', makeId()), {
          productId: pid,
          productName: prod.name,
          productCode: prod.productCode,
          movementType: 'sale' as MovementType,
          quantity: decQty,
          previousStock,
          updatedStock,
          reason: `Sale ${saleNumber} to ${clip(data.customerName, 80)}`,
          referenceId: saleId,
          referenceType: 'sale',
          isSampleData: false,
          performedBy: actor.uid,
          performedByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
          createdAt: serverTimestamp(),
        });

        if (updatedStock <= prod.minStockLevel) {
          const isCritical = updatedStock <= 0 || (prod.minStockLevel > 0 && updatedStock <= prod.minStockLevel * 0.5);
          tx.set(doc(db, 'notifications', makeId()), {
            type: isCritical ? 'critical_stock' : 'low_stock',
            title: clip(`${isCritical ? 'Critical' : 'Low'} stock: ${prod.name}`, LIMITS.NAME_MAX),
            message: clip(`${updatedStock} ${prod.unit} remaining after sale ${saleNumber} (min: ${prod.minStockLevel} ${prod.unit}).`, 400),
            productId: pid,
            isRead: false,
            isSampleData: false,
            createdBy: actor.uid,
            createdAt: serverTimestamp(),
          });
        }
      }
    });
    return saleId;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('CUSTOM:')) {
      throw new Error(error.message.replace('CUSTOM:', ''));
    }
    handleFirestoreError(error, OperationType.WRITE, `sales/${saleId}`);
  }
}

export async function updateSalePayment(
  sale: Sale,
  paidAmount: number,
  notes: string
): Promise<void> {
  const safePaid = Math.min(Math.max(0, Number(paidAmount)), sale.totalAmount);
  const pendingAmount = Number((sale.totalAmount - safePaid).toFixed(2));
  const paymentStatus: PaymentStatus =
    pendingAmount <= 0 ? 'paid' : safePaid > 0 ? 'partial' : 'pending';
  try {
    await updateDoc(doc(db, 'sales', sale.id), {
      paidAmount: safePaid,
      pendingAmount,
      paymentStatus,
      notes: clip(notes, LIMITS.NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sales/${sale.id}`);
  }
}

// --- AI Standardization Suggestions ---
export async function saveStandardizationSuggestions(
  actor: UserProfile,
  suggestions: Array<{
    originalProductId: string;
    originalName: string;
    matchedProductId?: string;
    matchedProductName?: string;
    suggestedStandardName: string;
    suggestedCategory?: string;
    suggestedUnit?: string;
    matchingReason: string;
    confidenceLevel: ConfidenceLevel;
    possibleDuplicate: boolean;
    reviewRecommendation?: string;
  }>
): Promise<number> {
  if (suggestions.length === 0) return 0;
  try {
    const batch = writeBatch(db);
    for (const s of suggestions) {
      if (!s.originalProductId || s.originalProductId === 'candidate') continue;
      const ref = doc(db, 'standardizationSuggestions', makeId());
      batch.set(ref, {
        originalProductId: clip(s.originalProductId, 128),
        originalName: clip(s.originalName, LIMITS.NAME_MAX),
        matchedProductId: clip(s.matchedProductId || '', 128),
        matchedProductName: clip(s.matchedProductName || '', LIMITS.NAME_MAX),
        suggestedStandardName: clip(s.suggestedStandardName, LIMITS.NAME_MAX),
        suggestedCategory: clip(s.suggestedCategory || '', LIMITS.CATEGORY_MAX),
        suggestedUnit: clip(s.suggestedUnit || '', LIMITS.UNIT_MAX),
        matchingReason: clip(s.matchingReason, 800),
        confidenceLevel: s.confidenceLevel,
        possibleDuplicate: Boolean(s.possibleDuplicate),
        reviewRecommendation: clip(s.reviewRecommendation || '', 400),
        status: 'pending',
        reviewedBy: '',
        reviewedByName: '',
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return suggestions.filter((s) => s.originalProductId && s.originalProductId !== 'candidate').length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'standardizationSuggestions');
  }
}

export async function approveSuggestion(
  actor: UserProfile,
  suggestion: StandardizationSuggestion
): Promise<void> {
  const sugRef = doc(db, 'standardizationSuggestions', suggestion.id);
  const prodRef = doc(db, 'products', suggestion.originalProductId);
  try {
    await runTransaction(db, async (tx) => {
      const prodSnap = await tx.get(prodRef);
      tx.update(sugRef, {
        status: 'approved',
        reviewedBy: actor.uid,
        reviewedByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
        updatedAt: serverTimestamp(),
      });
      if (prodSnap.exists()) {
        const updatePayload: Record<string, unknown> = {
          name: clip(suggestion.suggestedStandardName, LIMITS.NAME_MAX),
          standardizedFrom: clip(suggestion.originalName, LIMITS.NAME_MAX),
          updatedAt: serverTimestamp(),
        };
        if (suggestion.suggestedCategory) {
          updatePayload.category = clip(suggestion.suggestedCategory, LIMITS.CATEGORY_MAX);
        }
        if (suggestion.suggestedUnit) {
          updatePayload.unit = clip(suggestion.suggestedUnit, LIMITS.UNIT_MAX);
        }
        tx.update(prodRef, updatePayload);
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `standardizationSuggestions/${suggestion.id}`);
  }
}

export async function rejectSuggestion(
  actor: UserProfile,
  suggestion: StandardizationSuggestion
): Promise<void> {
  try {
    await updateDoc(doc(db, 'standardizationSuggestions', suggestion.id), {
      status: 'rejected',
      reviewedBy: actor.uid,
      reviewedByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `standardizationSuggestions/${suggestion.id}`);
  }
}

export async function deleteSuggestion(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'standardizationSuggestions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `standardizationSuggestions/${id}`);
  }
}

// --- Notifications ---
export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function markAllNotificationsRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    const batch = writeBatch(db);
    ids.slice(0, 100).forEach((id) => {
      batch.update(doc(db, 'notifications', id), { isRead: true });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

// --- Business Settings ---
export async function saveBusinessSettings(
  actorUid: string,
  data: Omit<BusinessSettings, 'updatedAt' | 'updatedBy'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'businessSettings', 'default'), {
      businessName: clip(data.businessName, LIMITS.NAME_MAX),
      tagline: clip(data.tagline || 'Smart Inventory. Better Decisions.', 200),
      address: clip(data.address || '', LIMITS.ADDRESS_MAX),
      phone: clip(data.phone || '', LIMITS.PHONE_MAX),
      email: clip(data.email || '', LIMITS.EMAIL_MAX),
      currency: clip(data.currency || 'INR', 10),
      currencySymbol: clip(data.currencySymbol || '₹', 6),
      dateFormat: data.dateFormat,
      sampleDataLoaded: Boolean(data.sampleDataLoaded),
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'businessSettings/default');
  }
}

// --- Sample Data Loader & Cleaner ---
export async function loadSampleData(actor: UserProfile, currentSettings: BusinessSettings): Promise<void> {
  try {
    const batch = writeBatch(db);
    const categories: Array<{ id: string; name: string; description: string }> = [
      { id: 'sample-cat-raw', name: 'Raw Materials', description: 'Primary construction and manufacturing inputs' },
      { id: 'sample-cat-bldg', name: 'Building Materials', description: 'Masonry, cement, blocks, and aggregates' },
      { id: 'sample-cat-elec', name: 'Electrical', description: 'Wiring, conduits, switches, and fittings' },
      { id: 'sample-cat-hdw', name: 'Hardware', description: 'Fasteners, tools, fixtures, and steel items' },
      { id: 'sample-cat-gen', name: 'General Products', description: 'Utility consumables and site supplies' },
    ];
    for (const c of categories) {
      batch.set(doc(db, 'categories', c.id), {
        name: c.name,
        description: c.description,
        isSampleData: true,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const suppliers: Array<Omit<Supplier, 'createdAt' | 'updatedAt' | 'createdBy' | 'isSampleData'>> = [
      {
        id: 'sample-sup-1',
        supplierCode: 'SUP-S01',
        name: 'Shree Infra Supplies',
        companyName: 'Shree Infra Supplies Pvt. Ltd.',
        contactPerson: 'Rajesh Kulkarni',
        phone: '+91 98201 44510',
        email: 'orders@shreeinfra.example',
        address: 'Plot 14, MIDC Industrial Area, Pune, Maharashtra',
        notes: 'Primary supplier for cement and masonry blocks.',
      },
      {
        id: 'sample-sup-2',
        supplierCode: 'SUP-S02',
        name: 'Deccan Aggregates',
        companyName: 'Deccan Aggregates & Metals',
        contactPerson: 'Meena Nair',
        phone: '+91 98450 77219',
        email: 'sales@deccanagg.example',
        address: 'NH-48 Quarry Road, Bengaluru, Karnataka',
        notes: 'Bulk M-Sand, gravel, and TMT steel rods.',
      },
      {
        id: 'sample-sup-3',
        supplierCode: 'SUP-S03',
        name: 'Apex Electrical Hub',
        companyName: 'Apex Electricals LLP',
        contactPerson: 'Arjun Verma',
        phone: '+91 97112 33008',
        email: 'supply@apexelectrical.example',
        address: '42 Commercial Market, Hyderabad, Telangana',
        notes: 'Conduits, copper wiring, and site hardware.',
      },
    ];
    for (const s of suppliers) {
      const { id, ...rest } = s;
      batch.set(doc(db, 'suppliers', id), {
        ...rest,
        isSampleData: true,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Notice we include two near-duplicate Cement naming variants so the AI Material Standardization demo shines immediately!
    const products: Array<Omit<Product, 'createdAt' | 'updatedAt' | 'createdBy' | 'isSampleData' | 'standardizedFrom'>> = [
      {
        id: 'sample-prod-1',
        productCode: 'MAT-CEM-001',
        name: 'Cement 50 KG',
        category: 'Building Materials',
        description: 'OPC 53 Grade Portland cement bag, 50 kg standard pack.',
        unit: 'Bag',
        purchasePrice: 340,
        sellingPrice: 395,
        currentStock: 120,
        minStockLevel: 40,
        supplierId: 'sample-sup-1',
        supplierName: 'Shree Infra Supplies',
      },
      {
        id: 'sample-prod-2',
        productCode: 'MAT-CEM-002',
        name: '50kg Cement Bag',
        category: 'Raw Materials',
        description: 'Ordinary Portland Cement 50 kilograms bag from alternate entry.',
        unit: 'Bags',
        purchasePrice: 342,
        sellingPrice: 398,
        currentStock: 18,
        minStockLevel: 30,
        supplierId: 'sample-sup-1',
        supplierName: 'Shree Infra Supplies',
      },
      {
        id: 'sample-prod-3',
        productCode: 'MAT-SND-001',
        name: 'M-Sand',
        category: 'Raw Materials',
        description: 'Washed manufactured sand for plastering and concrete.',
        unit: 'Cubic Ft',
        purchasePrice: 48,
        sellingPrice: 62,
        currentStock: 420,
        minStockLevel: 150,
        supplierId: 'sample-sup-2',
        supplierName: 'Deccan Aggregates',
      },
      {
        id: 'sample-prod-4',
        productCode: 'MAT-GRV-001',
        name: 'Gravel 20mm',
        category: 'Raw Materials',
        description: 'Crushed blue metal aggregate 20mm graded.',
        unit: 'Cubic Ft',
        purchasePrice: 42,
        sellingPrice: 56,
        currentStock: 65,
        minStockLevel: 100,
        supplierId: 'sample-sup-2',
        supplierName: 'Deccan Aggregates',
      },
      {
        id: 'sample-prod-5',
        productCode: 'MAT-BLK-001',
        name: 'Hollow Blocks 6 Inch',
        category: 'Building Materials',
        description: 'Concrete hollow load-bearing blocks, 400x200x150 mm.',
        unit: 'Piece',
        purchasePrice: 32,
        sellingPrice: 44,
        currentStock: 860,
        minStockLevel: 300,
        supplierId: 'sample-sup-1',
        supplierName: 'Shree Infra Supplies',
      },
      {
        id: 'sample-prod-6',
        productCode: 'MAT-STL-001',
        name: 'Steel Rods 12mm',
        category: 'Hardware',
        description: 'Fe-500D TMT reinforcement steel bars, 12m length.',
        unit: 'Kg',
        purchasePrice: 62,
        sellingPrice: 74,
        currentStock: 140,
        minStockLevel: 300,
        supplierId: 'sample-sup-2',
        supplierName: 'Deccan Aggregates',
      },
      {
        id: 'sample-prod-7',
        productCode: 'ELC-WIR-001',
        name: 'Copper Wire 2.5 sqmm',
        category: 'Electrical',
        description: 'Flame retardant insulated copper wire coil (90m).',
        unit: 'Coil',
        purchasePrice: 1450,
        sellingPrice: 1790,
        currentStock: 26,
        minStockLevel: 15,
        supplierId: 'sample-sup-3',
        supplierName: 'Apex Electrical Hub',
      },
    ];

    for (const p of products) {
      const { id, ...rest } = p;
      batch.set(doc(db, 'products', id), {
        ...rest,
        standardizedFrom: '',
        isSampleData: true,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'productCodes', skuToSlug(p.productCode)), {
        productId: id,
        productCode: p.productCode,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });
    }

    const now = new Date();
    const fmt = (daysAgo: number) => {
      const d = new Date(now);
      d.setDate(d.getDate() - daysAgo);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const samplePurchases = [
      {
        id: 'sample-po-1',
        purchaseNumber: 'PO-DEMO-101',
        supplierId: 'sample-sup-1',
        supplierName: 'Shree Infra Supplies',
        purchaseDate: fmt(45),
        items: [
          { productId: 'sample-prod-1', productName: 'Cement 50 KG', productCode: 'MAT-CEM-001', unit: 'Bag', quantity: 100, unitPrice: 340, lineTotal: 34000 },
          { productId: 'sample-prod-5', productName: 'Hollow Blocks 6 Inch', productCode: 'MAT-BLK-001', unit: 'Piece', quantity: 500, unitPrice: 32, lineTotal: 16000 },
        ],
        subtotal: 50000,
        totalAmount: 50000,
        paidAmount: 50000,
        pendingAmount: 0,
        paymentStatus: 'paid',
        notes: 'Sample opening procurement order.',
      },
      {
        id: 'sample-po-2',
        purchaseNumber: 'PO-DEMO-102',
        supplierId: 'sample-sup-2',
        supplierName: 'Deccan Aggregates',
        purchaseDate: fmt(18),
        items: [
          { productId: 'sample-prod-3', productName: 'M-Sand', productCode: 'MAT-SND-001', unit: 'Cubic Ft', quantity: 300, unitPrice: 48, lineTotal: 14400 },
          { productId: 'sample-prod-6', productName: 'Steel Rods 12mm', productCode: 'MAT-STL-001', unit: 'Kg', quantity: 250, unitPrice: 62, lineTotal: 15500 },
        ],
        subtotal: 29900,
        totalAmount: 29900,
        paidAmount: 20000,
        pendingAmount: 9900,
        paymentStatus: 'partial',
        notes: 'Sample partial payment purchase.',
      },
      {
        id: 'sample-po-3',
        purchaseNumber: 'PO-DEMO-103',
        supplierId: 'sample-sup-3',
        supplierName: 'Apex Electrical Hub',
        purchaseDate: fmt(0),
        items: [
          { productId: 'sample-prod-7', productName: 'Copper Wire 2.5 sqmm', productCode: 'ELC-WIR-001', unit: 'Coil', quantity: 10, unitPrice: 1450, lineTotal: 14500 },
        ],
        subtotal: 14500,
        totalAmount: 14500,
        paidAmount: 0,
        pendingAmount: 14500,
        paymentStatus: 'pending',
        notes: 'Sample purchase recorded today.',
      },
    ];

    for (const po of samplePurchases) {
      const { id, ...rest } = po;
      batch.set(doc(db, 'purchases', id), {
        ...rest,
        stockApplied: true,
        isSampleData: true,
        createdBy: actor.uid,
        createdByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const sampleSales = [
      {
        id: 'sample-sale-1',
        saleNumber: 'INV-DEMO-201',
        customerName: 'Kaveri Builders',
        saleDate: fmt(35),
        items: [
          { productId: 'sample-prod-1', productName: 'Cement 50 KG', productCode: 'MAT-CEM-001', unit: 'Bag', quantity: 40, unitPrice: 395, lineTotal: 15800 },
          { productId: 'sample-prod-3', productName: 'M-Sand', productCode: 'MAT-SND-001', unit: 'Cubic Ft', quantity: 120, unitPrice: 62, lineTotal: 7440 },
        ],
        subtotal: 23240,
        totalAmount: 23240,
        paidAmount: 23240,
        pendingAmount: 0,
        paymentStatus: 'paid',
        notes: 'Sample residential site dispatch.',
      },
      {
        id: 'sample-sale-2',
        saleNumber: 'INV-DEMO-202',
        customerName: 'Greenfield Estates',
        saleDate: fmt(12),
        items: [
          { productId: 'sample-prod-5', productName: 'Hollow Blocks 6 Inch', productCode: 'MAT-BLK-001', unit: 'Piece', quantity: 200, unitPrice: 44, lineTotal: 8800 },
          { productId: 'sample-prod-6', productName: 'Steel Rods 12mm', productCode: 'MAT-STL-001', unit: 'Kg', quantity: 110, unitPrice: 74, lineTotal: 8140 },
        ],
        subtotal: 16940,
        totalAmount: 16940,
        paidAmount: 10000,
        pendingAmount: 6940,
        paymentStatus: 'partial',
        notes: 'Sample partial settlement.',
      },
      {
        id: 'sample-sale-3',
        saleNumber: 'INV-DEMO-203',
        customerName: 'Metro Civil Works',
        saleDate: fmt(0),
        items: [
          { productId: 'sample-prod-4', productName: 'Gravel 20mm', productCode: 'MAT-GRV-001', unit: 'Cubic Ft', quantity: 35, unitPrice: 56, lineTotal: 1960 },
          { productId: 'sample-prod-7', productName: 'Copper Wire 2.5 sqmm', productCode: 'ELC-WIR-001', unit: 'Coil', quantity: 4, unitPrice: 1790, lineTotal: 7160 },
        ],
        subtotal: 9120,
        totalAmount: 9120,
        paidAmount: 9120,
        pendingAmount: 0,
        paymentStatus: 'paid',
        notes: 'Sample sale completed today.',
      },
    ];

    for (const s of sampleSales) {
      const { id, ...rest } = s;
      batch.set(doc(db, 'sales', id), {
        ...rest,
        stockApplied: true,
        isSampleData: true,
        createdBy: actor.uid,
        createdByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const sampleMoves = [
      { id: 'sample-mv-1', productId: 'sample-prod-1', productName: 'Cement 50 KG', productCode: 'MAT-CEM-001', movementType: 'purchase', quantity: 100, previousStock: 60, updatedStock: 160, reason: 'Sample PO-DEMO-101 received', referenceId: 'sample-po-1', referenceType: 'purchase' },
      { id: 'sample-mv-2', productId: 'sample-prod-1', productName: 'Cement 50 KG', productCode: 'MAT-CEM-001', movementType: 'sale', quantity: 40, previousStock: 160, updatedStock: 120, reason: 'Sample INV-DEMO-201 dispatched', referenceId: 'sample-sale-1', referenceType: 'sale' },
      { id: 'sample-mv-3', productId: 'sample-prod-6', productName: 'Steel Rods 12mm', productCode: 'MAT-STL-001', movementType: 'sale', quantity: 110, previousStock: 250, updatedStock: 140, reason: 'Sample INV-DEMO-202 dispatched', referenceId: 'sample-sale-2', referenceType: 'sale' },
      { id: 'sample-mv-4', productId: 'sample-prod-7', productName: 'Copper Wire 2.5 sqmm', productCode: 'ELC-WIR-001', movementType: 'purchase', quantity: 10, previousStock: 20, updatedStock: 30, reason: 'Sample PO-DEMO-103 received', referenceId: 'sample-po-3', referenceType: 'purchase' },
    ];

    for (const m of sampleMoves) {
      const { id, ...rest } = m;
      batch.set(doc(db, 'stockMovements', id), {
        ...rest,
        isSampleData: true,
        performedBy: actor.uid,
        performedByName: clip(actor.displayName, LIMITS.SHORT_NAME_MAX),
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'notifications', 'sample-notif-1'), {
      type: 'critical_stock',
      title: 'Critical stock: Steel Rods 12mm',
      message: '140 Kg remaining (minimum threshold: 300 Kg). Consider creating a purchase order.',
      productId: 'sample-prod-6',
      isRead: false,
      isSampleData: true,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', 'sample-notif-2'), {
      type: 'low_stock',
      title: 'Low stock: Gravel 20mm',
      message: '65 Cubic Ft remaining (minimum threshold: 100 Cubic Ft).',
      productId: 'sample-prod-4',
      isRead: false,
      isSampleData: true,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businessSettings', 'default'), {
      ...currentSettings,
      sampleDataLoaded: true,
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sampleData');
  }
}

export async function removeSampleData(actor: UserProfile, currentSettings: BusinessSettings): Promise<number> {
  const collectionsToClean = [
    'categories',
    'suppliers',
    'products',
    'purchases',
    'sales',
    'stockMovements',
    'notifications',
  ];
  let deletedCount = 0;
  try {
    const batch = writeBatch(db);
    for (const colName of collectionsToClean) {
      const q = query(collection(db, colName), where('isSampleData', '==', true), limit(100));
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        batch.delete(d.ref);
        deletedCount++;
        if (colName === 'products') {
          const data = d.data() as Product;
          if (data.productCode) {
            batch.delete(doc(db, 'productCodes', skuToSlug(data.productCode)));
          }
        }
      }
    }
    batch.set(doc(db, 'businessSettings', 'default'), {
      ...currentSettings,
      sampleDataLoaded: false,
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'sampleData');
  }
}
