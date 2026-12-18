import { useEffect, useState } from "react";

/**
 * Mengembalikan nilai yang di-debounce agar filtering/query tidak berjalan
 * setiap ketikan tombol pada perangkat berspesifikasi rendah.
 */
export function useDebouncedValue(value, delay = 220) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
