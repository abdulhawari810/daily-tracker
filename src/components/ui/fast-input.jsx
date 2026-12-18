import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Input yang mempertahankan state ketikan lokal secara instan tanpa memicu
 * re-render halaman induk pada setiap huruf (uncontrolled/debounced sync),
 * serta dapat di-reset/diisi ulang dari luar via props `value`.
 */
const FastInput = React.forwardRef(function FastInput(
  {
    value = "",
    onValueChange,
    debounceMs = 180,
    onChange,
    onBlur,
    className,
    type = "text",
    ...props
  },
  ref,
) {
  const [localValue, setLocalValue] = React.useState(value ?? "");
  const latestCallback = React.useRef(onValueChange);
  const timerRef = React.useRef(null);

  latestCallback.current = onValueChange;

  React.useEffect(() => {
    setLocalValue(value ?? "");
  }, [value]);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleChange = (e) => {
    const next = e.target.value;
    setLocalValue(next);
    if (onChange) onChange(e);

    if (latestCallback.current) {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (debounceMs <= 0) {
        latestCallback.current(next);
      } else {
        timerRef.current = window.setTimeout(() => {
          latestCallback.current?.(next);
        }, debounceMs);
      }
    }
  };

  const handleBlur = (e) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (latestCallback.current && localValue !== value) {
      latestCallback.current(localValue);
    }
    if (onBlur) onBlur(e);
  };

  return (
    <input
      ref={ref}
      type={type}
      value={localValue}
      onChange={handleChange}
      onBlur={handleBlur}
      data-slot="input"
      className={cn(
        "file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground border-input flex h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[2px]",
        "aria-invalid:ring-destructive/20 aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
});

const FastTextarea = React.forwardRef(function FastTextarea(
  {
    value = "",
    onValueChange,
    debounceMs = 180,
    onChange,
    onBlur,
    className,
    ...props
  },
  ref,
) {
  const [localValue, setLocalValue] = React.useState(value ?? "");
  const latestCallback = React.useRef(onValueChange);
  const timerRef = React.useRef(null);

  latestCallback.current = onValueChange;

  React.useEffect(() => {
    setLocalValue(value ?? "");
  }, [value]);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleChange = (e) => {
    const next = e.target.value;
    setLocalValue(next);
    if (onChange) onChange(e);

    if (latestCallback.current) {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (debounceMs <= 0) {
        latestCallback.current(next);
      } else {
        timerRef.current = window.setTimeout(() => {
          latestCallback.current?.(next);
        }, debounceMs);
      }
    }
  };

  const handleBlur = (e) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (latestCallback.current && localValue !== value) {
      latestCallback.current(localValue);
    }
    if (onBlur) onBlur(e);
  };

  return (
    <textarea
      ref={ref}
      value={localValue}
      onChange={handleChange}
      onBlur={handleBlur}
      data-slot="textarea"
      className={cn(
        "border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 aria-invalid:border-destructive flex min-h-16 w-full rounded-md border bg-transparent px-3 py-2 text-base outline-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        className,
      )}
      {...props}
    />
  );
});

export { FastInput, FastTextarea };
