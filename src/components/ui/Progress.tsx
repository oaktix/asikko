/** FlexPay progress bar — a thin, reusable meter. */
export default function Progress({
  value,
  className = "",
  trackClassName = "bg-zinc-200",
  barClassName = "bg-gradient-to-r from-orange-500 to-[#FF3D1F]",
  height = "h-2.5",
}: {
  value: number; // 0–100
  className?: string;
  trackClassName?: string;
  barClassName?: string;
  height?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={`w-full rounded-full overflow-hidden ${height} ${trackClassName} ${className}`}>
      <div
        className={`${height} rounded-full transition-all duration-500 ${barClassName}`}
        style={{ width: `${pct}%` }}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      />
    </div>
  );
}
