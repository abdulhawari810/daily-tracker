import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

import { cn } from "@/lib/utils";

const ToastContext = createContext(null);

let toastId = 0;

const VARIANT_META = {
  success: {
    icon: CheckCircle2,
    className: "border-foreground/25",
    iconClassName: "text-foreground",
  },
  error: {
    icon: AlertTriangle,
    className: "border-destructive/40",
    iconClassName: "text-destructive",
  },
  info: {
    icon: Info,
    className: "border-border",
    iconClassName: "text-muted-foreground",
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (message, options = {}) => {
      if (!message) return null;
      const id = ++toastId;
      const toast = {
        id,
        message,
        description: options.description || "",
        variant: options.variant || "success",
      };

      setToasts((prev) => [...prev.slice(-3), toast]);

      const timer = window.setTimeout(
        () => dismiss(id),
        options.duration ?? 3200,
      );
      timersRef.current.set(id, timer);
      return id;
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({
      toast: push,
      success: (message, options) =>
        push(message, { ...options, variant: "success" }),
      error: (message, options) =>
        push(message, { ...options, variant: "error" }),
      info: (message, options) => push(message, { ...options, variant: "info" }),
      dismiss,
    }),
    [push, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      {/* Mobile: top-center · Desktop (md+): bottom-right */}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-3 md:inset-x-auto md:top-auto md:right-4 md:bottom-4 md:items-end md:px-0">
        {toasts.map((item) => {
          const meta = VARIANT_META[item.variant] || VARIANT_META.info;
          const Icon = meta.icon;
          return (
            <div
              key={item.id}
              role="status"
              className={cn(
                "pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border bg-card px-3.5 py-3 text-foreground shadow-lg",
                "animate-in fade-in slide-in-from-top-2 duration-200 md:slide-in-from-bottom-2",
                meta.className,
              )}
            >
              <Icon
                className={cn("mt-0.5 size-4 shrink-0", meta.iconClassName)}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium break-words">{item.message}</p>
                {item.description ? (
                  <p className="mt-0.5 text-xs text-muted-foreground break-words">
                    {item.description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Tutup notifikasi"
                className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

const NOOP_TOAST = {
  toast: () => null,
  success: () => null,
  error: () => null,
  info: () => null,
  dismiss: () => {},
};

export function useToast() {
  return useContext(ToastContext) || NOOP_TOAST;
}
