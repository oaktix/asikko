"use client";

import React, { forwardRef } from "react";

/**
 * Shared input class string for the wizard kit.
 *
 * Kept visually identical to the existing signup `inputCls`:
 * dark-aware surface, [#E0DAD0] border, rounded-xl, brand-flame focus ring
 * (the `indigo-*` token scale is remapped to ASIKKO Flame in globals.css).
 */
export const inputClass =
  "w-full bg-white dark:bg-zinc-950 border border-[#E0DAD0] dark:border-white/10 rounded-xl px-4 py-3.5 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400";

/** Small uppercase label class, matching the pro-registration `.label-style`. */
export const labelClass =
  "block text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5";

/** Concatenate class names, dropping falsy values. */
function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export interface FieldProps {
  /** Visible label text. Rendered above the control. */
  label?: React.ReactNode;
  /** Marks the field with a flame-coloured asterisk. */
  required?: boolean;
  /** Per-field error message. Announced to assistive tech via role="alert". */
  error?: string | null;
  /** Helper/hint text shown beneath the control. */
  hint?: React.ReactNode;
  /** `id` of the control this label points at (for `htmlFor`). */
  htmlFor?: string;
  /** Extra classes on the wrapper. */
  className?: string;
  children: React.ReactNode;
}

/**
 * Labelled field wrapper. Pairs a label, an optional hint, and an inline error
 * with any control passed as `children`. Use with the input primitives below or
 * any custom control.
 */
export function Field({
  label,
  required,
  error,
  hint,
  htmlFor,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cx(className)}>
      {label != null && (
        <label htmlFor={htmlFor} className={labelClass}>
          {label}
          {required && <span className="text-indigo-500"> *</span>}
        </label>
      )}
      {children}
      {hint != null && !error && (
        <p className="mt-1 text-[11px] text-zinc-400">{hint}</p>
      )}
      {error && (
        <p className="mt-1 text-[11px] font-semibold text-indigo-500" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export type TextInputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  /** Render a red focus/border state to flag an invalid value. */
  invalid?: boolean;
};

/** Styled `<input>` using the shared {@link inputClass}. */
export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  function TextInput({ className, invalid, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cx(
          inputClass,
          invalid && "border-indigo-500 ring-2 ring-indigo-500/15",
          className,
        )}
        aria-invalid={invalid || undefined}
        {...props}
      />
    );
  },
);

export type TextAreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  invalid?: boolean;
};

/** Styled `<textarea>` using the shared {@link inputClass}. */
export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(
  function TextArea({ className, invalid, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cx(
          inputClass,
          "min-h-[90px] resize-none leading-relaxed",
          invalid && "border-indigo-500 ring-2 ring-indigo-500/15",
          className,
        )}
        aria-invalid={invalid || undefined}
        {...props}
      />
    );
  },
);

export type SelectInputProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  invalid?: boolean;
};

/** Styled `<select>` using the shared {@link inputClass}. */
export const SelectInput = forwardRef<HTMLSelectElement, SelectInputProps>(
  function SelectInput({ className, invalid, children, ...props }, ref) {
    return (
      <select
        ref={ref}
        className={cx(
          inputClass,
          invalid && "border-indigo-500 ring-2 ring-indigo-500/15",
          className,
        )}
        aria-invalid={invalid || undefined}
        {...props}
      >
        {children}
      </select>
    );
  },
);
