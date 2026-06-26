"use client";

/** Multi-colour Google "G" mark + bordered button matching the app's theme. */
export function GoogleButton({ onClick, disabled, label }: { onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="press flex w-full items-center justify-center gap-3 rounded-xl border border-[#E0DAD0] dark:border-white/10 bg-white dark:bg-zinc-950 py-3.5 font-bold text-zinc-800 dark:text-zinc-100 transition-all hover:border-indigo-500/40 hover:-translate-y-0.5 disabled:opacity-60"
    >
      <GoogleG className="h-5 w-5" />
      {label}
    </button>
  );
}

/** Subtle "or" divider between the Google button and the email form. */
export function OrDivider() {
  return (
    <div className="my-5 flex items-center gap-3">
      <span className="h-px flex-1 bg-[#E0DAD0] dark:bg-white/10" />
      <span className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">or</span>
      <span className="h-px flex-1 bg-[#E0DAD0] dark:bg-white/10" />
    </div>
  );
}

function GoogleG({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden focusable="false">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.53 5.53 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.09A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.38-2.29V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4.01-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4.01 3.09C6.23 6.86 8.88 4.75 12 4.75z" />
    </svg>
  );
}
