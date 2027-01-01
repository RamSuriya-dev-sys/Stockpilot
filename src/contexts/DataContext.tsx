import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../lib/firebase';
import { defaultSettingsData } from '../lib/db';
import { useAuth } from './AuthContext';
import type {
  Category,
  Supplier,
  Product,
  Purchase,
  Sale,
  StockMovement,
  StandardizationSuggestion,
  AppNotification,
  BusinessSettings,
  UserProfile,
} from '../lib/types';

interface DataContextValue {
  loading: boolean;
  dataError: string | null;
  categories: Category[];
  suppliers: Supplier[];
  products: Product[];
  purchases: Purchase[];
  sales: Sale[];
  stockMovements: StockMovement[];
  suggestions: StandardizationSuggestion[];
  notifications: AppNotification[];
  users: UserProfile[];
  settings: BusinessSettings;
  hasSampleData: boolean;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const { authReady, user, profile, isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [suggestions, setSuggestions] = useState<StandardizationSuggestion[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(() => ({
    ...defaultSettingsData('system'),
  }));

  const uid = user?.uid;
  const active = Boolean(profile?.isActive);

  useEffect(() => {
    if (!authReady) return;
    if (!uid || !active) {
      setCategories([]);
      setSuppliers([]);
      setProducts([]);
      setPurchases([]);
      setSales([]);
      setStockMovements([]);
      setSuggestions([]);
      setNotifications([]);
      setUsers([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setDataError(null);
    let settled = 0;
    const totalStreams = 8;
    const markSettled = () => {
      settled += 1;
      if (settled >= totalStreams) setLoading(false);
    };

    const onErr = (path: string) => (err: unknown) => {
      setDataError(`Unable to load ${path}. Check database permissions.`);
      setLoading(false);
      handleFirestoreError(err, OperationType.LIST, path);
    };

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'categories'), orderBy('name', 'asc'), limit(100)),
        (snap) => {
          setCategories(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) })));
          markSettled();
        },
        onErr('categories')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'suppliers'), orderBy('name', 'asc'), limit(200)),
        (snap) => {
          setSuppliers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Supplier, 'id'>) })));
          markSettled();
        },
        onErr('suppliers')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'products'), orderBy('createdAt', 'desc'), limit(300)),
        (snap) => {
          setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
          markSettled();
        },
        onErr('products')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'purchases'), orderBy('createdAt', 'desc'), limit(200)),
        (snap) => {
          setPurchases(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Purchase, 'id'>) })));
          markSettled();
        },
        onErr('purchases')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(200)),
        (snap) => {
          setSales(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) })));
          markSettled();
        },
        onErr('sales')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'stockMovements'), orderBy('createdAt', 'desc'), limit(300)),
        (snap) => {
          setStockMovements(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockMovement, 'id'>) })));
          markSettled();
        },
        onErr('stockMovements')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'standardizationSuggestions'), orderBy('createdAt', 'desc'), limit(200)),
        (snap) => {
          setSuggestions(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StandardizationSuggestion, 'id'>) }))
          );
          markSettled();
        },
        onErr('standardizationSuggestions')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          setNotifications(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
          );
          markSettled();
        },
        onErr('notifications')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'businessSettings', 'default'),
        (snap) => {
          if (snap.exists()) {
            setSettings(snap.data() as BusinessSettings);
          } else {
            setSettings(defaultSettingsData(uid));
          }
        },
        (err) => {
          console.error('businessSettings read error:', err);
        }
      )
    );

    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100)),
          (snap) => {
            setUsers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) })));
          },
          (err) => {
            console.error('users list error:', err);
          }
        )
      );
    } else {
      setUsers([]);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid, active, isAdmin]);

  const hasSampleData =
    settings.sampleDataLoaded ||
    products.some((p) => p.isSampleData) ||
    suppliers.some((s) => s.isSampleData) ||
    categories.some((c) => c.isSampleData);

  return (
    <DataContext.Provider
      value={{
        loading,
        dataError,
        categories,
        suppliers,
        products,
        purchases,
        sales,
        stockMovements,
        suggestions,
        notifications,
        users,
        settings,
        hasSampleData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
