import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'staff';

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  canRecordTransactions: boolean;
  isActive: boolean;
  department?: string;
  phone?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  isSampleData: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Supplier {
  id: string;
  supplierCode: string;
  name: string;
  companyName?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  isSampleData: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Product {
  id: string;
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
  standardizedFrom?: string;
  isSampleData: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TransactionItem {
  productId: string;
  productName: string;
  productCode: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export type PaymentStatus = 'paid' | 'partial' | 'pending';

export interface Purchase {
  id: string;
  purchaseNumber: string;
  supplierId: string;
  supplierName: string;
  purchaseDate: string; // YYYY-MM-DD
  items: TransactionItem[];
  subtotal: number;
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  paymentStatus: PaymentStatus;
  notes?: string;
  stockApplied: boolean;
  isSampleData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Sale {
  id: string;
  saleNumber: string;
  customerName: string;
  saleDate: string; // YYYY-MM-DD
  items: TransactionItem[];
  subtotal: number;
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  paymentStatus: PaymentStatus;
  notes?: string;
  stockApplied: boolean;
  isSampleData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type MovementType = 'stock_in' | 'stock_out' | 'adjustment' | 'purchase' | 'sale' | 'initial';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  productCode: string;
  movementType: MovementType;
  quantity: number;
  previousStock: number;
  updatedStock: number;
  reason: string;
  referenceId?: string;
  referenceType?: string;
  isSampleData: boolean;
  performedBy: string;
  performedByName: string;
  createdAt?: Timestamp;
}

export type ConfidenceLevel = 'high' | 'medium' | 'low';
export type SuggestionStatus = 'pending' | 'approved' | 'rejected';

export interface StandardizationSuggestion {
  id: string;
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
  status: SuggestionStatus;
  reviewedBy?: string;
  reviewedByName?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type NotificationType = 'low_stock' | 'critical_stock' | 'standardization' | 'system';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  productId?: string;
  isRead: boolean;
  isSampleData: boolean;
  createdBy: string;
  createdAt?: Timestamp;
}

export type DateFormatOption = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';

export interface BusinessSettings {
  businessName: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  currency: string;
  currencySymbol: string;
  dateFormat: DateFormatOption;
  sampleDataLoaded: boolean;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export type NavSection =
  | 'dashboard'
  | 'products'
  | 'standardization'
  | 'stock'
  | 'suppliers'
  | 'purchases'
  | 'sales'
  | 'alerts'
  | 'reports'
  | 'users'
  | 'settings';
