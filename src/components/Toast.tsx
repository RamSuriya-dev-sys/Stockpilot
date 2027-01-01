import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  variant: ToastVariant;
  message: string;
}

interface ToastContextValue {
  notify: (message: string, variant?: ToastVariant) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: string, variant: ToastVariant = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, variant, message }]);
    window.setTimeout(() => dismiss(id), variant === 'error' ? 5500 : 3800);
  }, [dismiss]);

  const success = useCallback((msg: string) => notify(msg, 'success'), [notify]);
  const error = useCallback((msg: string) => notify(msg, 'error'), [notify]);
  const info = useCallback((msg: string) => notify(msg, 'info'), [notify]);

  return (
    <ToastContext.Provider value={{ notify, success, error, info }}>
      {children}
      <div
        className="fixed bottom-4 right-4 z-[80] flex flex-col gap-2 w-full max-w-sm pointer-events-none no-print px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-lg border text-sm bg-white transition-all ${
              t.variant === 'success'
                ? 'border-teal-200 text-[#1E293B]'
                : t.variant === 'error'
                  ? 'border-red-200 text-red-800'
                  : 'border-slate-200 text-[#1E293B]'
            }`}
          >
            {t.variant === 'success' && <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />}
            {t.variant === 'error' && <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />}
            {t.variant === 'info' && <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600 p-0.5 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
