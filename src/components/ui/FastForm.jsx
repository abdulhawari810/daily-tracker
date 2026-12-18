import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * FastForm mengikuti prinsip State Colocation & Uncontrolled Forms (Epic React):
 * - Tidak ada state React di parent untuk setiap keystroke.
 * - Nilai input dibaca langsung dari DOM via FormData saat submit.
 * - Zero re-render saat user mengetik secepat apa pun.
 */
const FastForm = React.forwardRef(function FastForm(
  {
    onSubmitValues,
    onSubmit,
    resetOnSubmit = false,
    className,
    children,
    ...props
  },
  ref,
) {
  const handleSubmit = (e) => {
    e.preventDefault();
    const form = e.currentTarget;

    if (onSubmit) {
      onSubmit(e);
    }

    if (onSubmitValues) {
      const formData = new FormData(form);
      const values = {};

      for (const [key, val] of formData.entries()) {
        if (key in values) {
          values[key] = Array.isArray(values[key])
            ? [...values[key], val]
            : [values[key], val];
        } else {
          values[key] = val;
        }
      }

      onSubmitValues(values, { form, event: e, formData });
    }

    if (resetOnSubmit) {
      form.reset();
    }
  };

  return (
    <form
      ref={ref}
      onSubmit={handleSubmit}
      className={cn("space-y-4", className)}
      {...props}
    >
      {children}
    </form>
  );
});

/**
 * Wrapper opsional untuk field yang butuh label & pesan error lokal (state colocation)
 * tanpa me-render seluruh form.
 */
function FastField({ name, label, error, className, children }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <label
          htmlFor={name}
          className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
        >
          {label}
        </label>
      ) : null}
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export { FastForm, FastField };
