"use client";

import { useCallback, useEffect, useState } from "react";
import { Star } from "lucide-react";
import Button from "@/components/ui/Button";

interface ReviewProfile {
  full_name: string | null;
  avatar_url: string | null;
}

interface Review {
  id: string;
  rating: number;
  body: string | null;
  created_at: string;
  user_id: string;
  profiles: ReviewProfile | null;
}

interface ReviewsData {
  reviews: Review[];
  summary: { avg_rating: number | null; review_count: number };
}

export default function EventReviews({
  eventId,
  currentUserId,
}: {
  eventId: string;
  currentUserId?: string | null;
}) {
  const [data, setData] = useState<ReviewsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reviews/${eventId}`, { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } catch {
      /* non-fatal */
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/reviews/${eventId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, body }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not submit review");
        return;
      }
      setSuccess(true);
      setRating(0);
      setBody("");
      await load();
    } catch {
      setError("Could not submit review");
    } finally {
      setSubmitting(false);
    }
  };

  const alreadyReviewed = currentUserId
    ? (data?.reviews ?? []).some((r) => r.user_id === currentUserId)
    : false;

  return (
    <section data-reveal className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">Reviews</h2>
        {data?.summary.review_count ? (
          <div className="flex items-center gap-2 text-sm">
            <span className="flex items-center gap-1 font-bold text-amber-500">
              <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
              {Number(data.summary.avg_rating ?? 0).toFixed(1)}
            </span>
            <span className="text-zinc-500">({data.summary.review_count})</span>
          </div>
        ) : null}
      </div>

      {/* Write-a-review form */}
      {currentUserId && !alreadyReviewed && (
        <div className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40 space-y-4">
          <p className="font-bold text-sm text-zinc-900 dark:text-white">Did you attend? Share your experience</p>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                onMouseEnter={() => setHover(n)}
                onMouseLeave={() => setHover(0)}
                className="p-1 cursor-pointer"
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
              >
                <Star
                  className={`w-7 h-7 transition-colors ${
                    (hover || rating) >= n
                      ? "fill-amber-500 text-amber-500"
                      : "text-zinc-300 dark:text-zinc-700"
                  }`}
                />
              </button>
            ))}
          </div>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Tell others what the experience was like (optional)"
            maxLength={2000}
            rows={3}
            className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl px-4 py-3 text-sm text-zinc-900 dark:text-white outline-none focus:border-indigo-500 resize-none"
          />
          {error && <p className="text-xs font-bold text-rose-500">{error}</p>}
          {success && (
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Review submitted — thank you!</p>
          )}
          <Button
            onClick={submit}
            loading={submitting}
            disabled={rating < 1}
            size="sm"
          >
            Submit Review
          </Button>
        </div>
      )}

      {/* Review list */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
          ))}
        </div>
      ) : (data?.reviews ?? []).length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">No reviews yet.</p>
      ) : (
        <div className="space-y-4">
          {(data?.reviews ?? []).map((r) => (
            <div
              key={r.id}
              className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-indigo-500/10 flex items-center justify-center text-sm font-bold text-indigo-500 overflow-hidden shrink-0">
                    {r.profiles?.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      (r.profiles?.full_name?.[0] || "A").toUpperCase()
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-zinc-900 dark:text-white">
                      {r.profiles?.full_name || "Attendee"}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {new Date(r.created_at).toLocaleDateString("en-NG", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`w-3.5 h-3.5 ${
                        n <= r.rating ? "fill-amber-500 text-amber-500" : "text-zinc-300 dark:text-zinc-700"
                      }`}
                    />
                  ))}
                </div>
              </div>
              {r.body && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">{r.body}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}