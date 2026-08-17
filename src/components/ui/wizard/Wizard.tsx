"use client";

import React, { useCallback, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";

/**
 * Easing curve used across the ASIKKO motion system (matches `--ease-out` in
 * globals.css and the inline curve used by the signup / pro-registration
 * wizards). Exported so existing wizards can adopt the exact same feel.
 */
export const WIZARD_EASE = [0.23, 1, 0.32, 1] as const;

/** Slide distance (px) for the enter/exit transition. */
export const WIZARD_SLIDE_OFFSET = 56;

/**
 * Framer-motion slide variants for a horizontal wizard transition.
 * `custom` is the direction (`1` forward, `-1` back).
 *
 * Exported so existing wizards can opt in to the shared variants.
 */
export const wizardVariants = {
  enter: (dir: number) => ({ x: dir > 0 ? WIZARD_SLIDE_OFFSET : -WIZARD_SLIDE_OFFSET, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -WIZARD_SLIDE_OFFSET : WIZARD_SLIDE_OFFSET, opacity: 0 }),
};

/** Context handed to each step's `render` so steps stay decoupled from the controller. */
export interface WizardStepContext {
  /** Zero-based index of this step. */
  index: number;
  /** Total number of steps. */
  total: number;
  /** Whether this is the final step (Next becomes Submit). */
  isLast: boolean;
  /** Advance after running validation (no-op + shows error if invalid). */
  next: () => void;
  /** Go back one step. No validation. */
  back: () => void;
  /** Imperatively set the inline error (e.g. from async validation). */
  setError: (message: string | null) => void;
}

export interface WizardStep {
  /** Stable key used as the AnimatePresence `key` — must be unique per step. */
  key: string;
  /** Heading shown above the step body. */
  title: React.ReactNode;
  /** Optional sub-heading under the title. */
  subtitle?: React.ReactNode;
  /** Optional encouragement copy shown beside the progress bar. */
  encourage?: React.ReactNode;
  /** Renders the step body (one field, or many grouped fields). */
  render: (ctx: WizardStepContext) => React.ReactNode;
  /**
   * Synchronous per-step validation. Return an error string to block advancing,
   * or `null`/`undefined` when valid.
   */
  validate?: () => string | null | undefined;
}

export interface WizardProps {
  /** Ordered steps. */
  steps: WizardStep[];
  /** Called when the user submits the final, valid step. */
  onComplete: () => Promise<void> | void;
  /** Show the submit button as busy + disable navigation. */
  submitting?: boolean;
  /** Label for the final-step submit button. */
  submitLabel?: React.ReactNode;
  /** Label for the intermediate "next" button. */
  nextLabel?: React.ReactNode;
  /** Initial step index. Defaults to 0. */
  initialStep?: number;
  /** Notified whenever the active step changes. */
  onStepChange?: (index: number) => void;
  /** Extra classes on the outer wrapper. */
  className?: string;
}

/**
 * Headless-ish multi-step form controller.
 *
 * Manages the active step + slide direction, renders the animated progress bar,
 * the AnimatePresence slide container, an accessible error region, and the
 * Back / Next / Submit buttons (Next becomes Submit on the last step). Enter
 * advances when the current step validates. Reduced-motion users get the
 * cross-fade without the horizontal slide.
 *
 * Each step's `render` may contain a single field (sign-up style) or a group of
 * fields (pro-registration style) — the same API handles both.
 */
export default function Wizard({
  steps,
  onComplete,
  submitting = false,
  submitLabel = "Submit",
  nextLabel = "Continue",
  initialStep = 0,
  onStepChange,
  className,
}: WizardProps) {
  const reduceMotion = useReducedMotion();
  const [current, setCurrent] = useState(() =>
    Math.min(Math.max(initialStep, 0), Math.max(steps.length - 1, 0)),
  );
  const [direction, setDirection] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const step = steps[current];
  const total = steps.length;
  const isLast = current === total - 1;
  const progress = total > 1 ? Math.round((current / (total - 1)) * 100) : 100;

  const goTo = useCallback(
    (target: number, dir: number) => {
      setError(null);
      setDirection(dir);
      setCurrent(target);
      onStepChange?.(target);
    },
    [onStepChange],
  );

  const back = useCallback(() => {
    if (current > 0) goTo(current - 1, -1);
  }, [current, goTo]);

  const next = useCallback(async () => {
    if (submitting) return;
    const err = step?.validate?.();
    if (err) {
      setError(err);
      return;
    }
    if (!isLast) {
      goTo(current + 1, 1);
      return;
    }
    await onComplete();
  }, [submitting, step, isLast, goTo, current, onComplete]);

  const onFormSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      void next();
    },
    [next],
  );

  if (!step) return null;

  const ctx: WizardStepContext = {
    index: current,
    total,
    isLast,
    next: () => void next(),
    back,
    setError,
  };

  return (
    <div className={className}>
      {/* Progress */}
      <div className="mb-6 flex items-center gap-3">
        {current > 0 && (
          <button
            type="button"
            onClick={back}
            disabled={submitting}
            aria-label="Go back to previous step"
            className="press grid h-8 w-8 shrink-0 place-items-center rounded-lg text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}
        <div
          className="h-1.5 flex-1 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={current + 1}
          aria-valuetext={`Step ${current + 1} of ${total}`}
        >
          <motion.div
            className="h-full rounded-full bg-indigo-500"
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4, ease: WIZARD_EASE }}
          />
        </div>
        <span className="text-[11px] font-bold tabular-nums text-zinc-400 whitespace-nowrap">
          {current + 1}/{total}
        </span>
      </div>

      {step.encourage != null && (
        <p className="mb-5 text-sm font-semibold text-indigo-500">{step.encourage}</p>
      )}

      {/* Animated step body */}
      <AnimatePresence mode="wait" custom={direction} initial={false}>
        <motion.div
          key={step.key}
          custom={direction}
          variants={wizardVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{
            duration: 0.28,
            ease: WIZARD_EASE,
            // Reduced motion: keep the cross-fade, drop the horizontal slide.
            x: reduceMotion ? { duration: 0 } : undefined,
          }}
        >
          <form onSubmit={onFormSubmit}>
            <h2 className="font-heading text-2xl font-extrabold text-zinc-900 dark:text-zinc-100">
              {step.title}
            </h2>
            {step.subtitle != null && (
              <p className="mt-1 mb-5 text-sm text-zinc-500 dark:text-zinc-400">
                {step.subtitle}
              </p>
            )}
            <div className={step.subtitle != null ? "" : "mt-5"}>{step.render(ctx)}</div>
            {/* Hidden submit lets Enter advance/submit without a visible duplicate. */}
            <button type="submit" className="sr-only" aria-hidden tabIndex={-1}>
              {isLast ? submitLabel : nextLabel}
            </button>
          </form>
        </motion.div>
      </AnimatePresence>

      {/* Error region — always present so screen readers announce changes. */}
      <div aria-live="assertive" className="min-h-[1.25rem]">
        {error && (
          <p className="mt-3 text-center text-xs font-bold text-indigo-500" role="alert">
            {error}
          </p>
        )}
      </div>

      {/* Navigation */}
      <button
        type="button"
        onClick={() => void next()}
        disabled={submitting}
        className="press mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 py-3.5 font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-600 disabled:opacity-60"
      >
        {submitting ? (
          <Loader2 className="h-5 w-5 animate-spin" style={{ animationDuration: "0.6s" }} />
        ) : isLast ? (
          <>
            {submitLabel} <Check className="h-4 w-4" />
          </>
        ) : (
          <>
            {nextLabel} <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
    </div>
  );
}
