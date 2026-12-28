"use client";

import { useEffect, useState } from "react";

export default function Countdown({ startIso }: { startIso: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const left = now === null ? null : Math.floor((new Date(startIso).getTime() - now) / 1000);
  if (left !== null && left <= 0) return <p className="text-2xl font-extrabold">It has started</p>;
  const parts: [string, number | null][] = [
    ["days", left === null ? null : Math.floor(left / 86400)],
    ["hours", left === null ? null : Math.floor((left % 86400) / 3600)],
    ["mins", left === null ? null : Math.floor((left % 3600) / 60)],
    ["secs", left === null ? null : left % 60],
  ];
  return (
    <div role="timer" className="grid w-full max-w-md grid-cols-4 gap-2 @2xl:gap-5">
      {parts.map(([label, value]) => (
        <div key={label}>
          <span className="block font-sans text-4xl font-extrabold tabular-nums leading-none @2xl:text-5xl">
            {value === null ? "--" : String(value).padStart(2, "0")}
          </span>
          <span className="mt-1.5 block text-sm opacity-80">{label}</span>
        </div>
      ))}
    </div>
  );
}
