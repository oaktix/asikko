"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { X, Minus, Plus, Loader2, ArrowLeft, Mail, User as UserIcon, Phone } from "lucide-react";
import { createPortal } from "react-dom";
import TransactpayButton from "../checkout/TransactpayButton";
import FlexPayPanel from "../checkout/FlexPayPanel";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { resolvePlatformFeePercent } from "@/lib/fees";
import { useDialogBehavior } from "@/components/ui/useDialogBehavior";

/** A single per-attendee registration question configured on the event. */
interface RegistrationField {
  key: string;
  label: string;
  type: "text" | "tel" | "email" | "select" | "number";
  required: boolean;
  options?: string[];
}

/**
 * One per-ticket holder assignment built from the Attendees step. Matches the
 * backend `Assignment` contract consumed by the webhook (metadata.assignments),
 * the FlexPay adapter, and the free-checkout route (body.assignments).
 */
interface Assignment {
  self?: boolean;
  holder_name?: string;
  holder_email?: string;
  holder_user_id?: string;
  registration?: Record<string, unknown>;
}

/** Local UI state for one attendee row in the Attendees step. */
interface AttendeeRow {
  assignToSelf: boolean;
  name: string;
  email: string;
  /** Answers keyed by RegistrationField.key. */
  registration: Record<string, string>;
}

interface TicketSelectionModalProps {
  event: {
    id: string;
    title: string;
    slug: string;
    absorb_fees?: boolean;
    commission_percent?: number | null;
    show_ticket_volume?: boolean;
    allow_flexpay?: boolean;
    start_date?: string;
    pricing_type?: string;
    order_min?: number | null;
    order_max?: number | null;
    registration_fields?: RegistrationField[] | null;
  };
  ticketType: {
    name: string;
    price: number;
    early_bird_price?: number | null;
    early_bird_capacity?: number | null;
    capacity?: number;
    sold_count?: number;
    early_bird_until?: string;
    /** Per-tier FlexPay availability boolean computed server-side. No counts. */
    flexpay_available?: boolean;
  };
  user: {
    id: string;
    email: string;
  } | null;
  onClose: () => void;
  /** The chosen departure for route events. Null for ordinary events. */
  departure?: { id: string; label: string } | null;
}

export default function TicketSelectionModal({ event, ticketType, user, onClose, departure = null }: TicketSelectionModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogBehavior(true, onClose, panelRef);

  // Per-order min/max. Fall back to [1, 10] when the columns are absent/null.
  const orderMin = Math.max(1, Number(event.order_min) > 0 ? Number(event.order_min) : 1);
  const orderMaxRaw = Number(event.order_max) > 0 ? Number(event.order_max) : 10;
  const orderMax = Math.max(orderMin, orderMaxRaw);

  // Per-attendee registration questions (only when the organizer configured any).
  const registrationFields = useMemo<RegistrationField[]>(
    () => (Array.isArray(event.registration_fields) ? event.registration_fields : []),
    [event.registration_fields],
  );
  const hasRegistrationFields = registrationFields.length > 0;

  const [quantity, setQuantity] = useState(orderMin);

  // Attendee assignment rows. Row 0 defaults to "Assign to me"; the rest default
  // to "Someone else" so the buyer fills in who each extra ticket is for.
  const makeRow = useCallback(
    (assignToSelf: boolean): AttendeeRow => ({ assignToSelf, name: "", email: "", registration: {} }),
    [],
  );
  const [attendees, setAttendees] = useState<AttendeeRow[]>([makeRow(true)]);
  const [isGuestMode, setIsGuestMode] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestUser, setGuestUser] = useState<{ id: string; email: string } | null>(null);
  const [loadingGuest, setLoadingGuest] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);
  const [platformFeePercent, setPlatformFeePercent] = useState(4.0);
  const [userProfile, setUserProfile] = useState<{ full_name: string | null; phone: string | null } | null>(null);
  const [freeLoading, setFreeLoading] = useState(false);
  const [freeError, setFreeError] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<"full" | "flexpay">("full");

  // Coupon States
  const [couponCode, setCouponCode] = useState("");
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount_type: string; discount_value: number; discount_amount: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      const fetchProfile = async () => {
        try {
          const supabase = createClient();
          const { data } = await supabase
            .from("profiles")
            .select("full_name, phone")
            .eq("id", user.id)
            .maybeSingle();
          if (data) {
            setUserProfile(data);
          }
        } catch (err) {
          console.error("Error loading user profile:", err);
        }
      };
      fetchProfile();
    }
  }, [user]);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from("system_configurations")
          .select("value")
          .eq("key", "platform_markup")
          .maybeSingle();
        if (data?.value) {
          const val = data.value as { zero_fee_mode?: boolean; percentage?: number };
          setPlatformFeePercent(
            resolvePlatformFeePercent(event.commission_percent, {
              percentage: val.percentage,
              zero_fee_mode: val.zero_fee_mode,
            })
          );
        } else {
          // No global config row — still honor a per-event override.
          setPlatformFeePercent(
            resolvePlatformFeePercent(event.commission_percent, null)
          );
        }
      } catch (err) {
        console.error("Error loading platform markup:", err);
      }
    };
    fetchConfig();
  }, [event.commission_percent]);

  // Recalculate discount if quantity updates
  useEffect(() => {
    if (appliedCoupon) {
      const subtotal = effectivePrice * quantity;
      let newDiscount = 0;
      if (appliedCoupon.discount_type === "percentage") {
        newDiscount = subtotal * (appliedCoupon.discount_value / 100);
      } else if (appliedCoupon.discount_type === "fixed") {
        newDiscount = appliedCoupon.discount_value;
      }
      newDiscount = Math.min(newDiscount, subtotal);
      newDiscount = Number(newDiscount.toFixed(2));
      setAppliedCoupon(prev => prev ? { ...prev, discount_amount: newDiscount } : null);
    }
  // effectivePrice is derived from ticketType.price and ticketType.early_bird_price
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantity, ticketType.price, ticketType.early_bird_price, ticketType.early_bird_until, appliedCoupon?.discount_type, appliedCoupon?.discount_value]);

  const now = new Date();
  
  const isEarlyBirdConfigured = ticketType.early_bird_price !== undefined && ticketType.early_bird_price !== null;
  const isExpiredByDate = ticketType.early_bird_until ? new Date(ticketType.early_bird_until) < now : false;
  const soldCount = ticketType.sold_count || 0;
  const hasCapacityLeft = ticketType.early_bird_capacity ? soldCount < ticketType.early_bird_capacity : true;
  
  const isEarlyBirdActive = isEarlyBirdConfigured && !isExpiredByDate && hasCapacityLeft;
  
  const effectivePrice = isEarlyBirdActive ? ticketType.early_bird_price! : ticketType.price;
  const originalSubtotal = effectivePrice * quantity;
  const discountAmount = appliedCoupon?.discount_amount || 0;
  const baseAmount = Math.max(0, originalSubtotal - discountAmount);

  const isAbsorbed = event.absorb_fees === true;
  const serviceFee = isAbsorbed ? 0 : baseAmount * (platformFeePercent / 100);
  const totalAmount = baseAmount + serviceFee;

  // FlexPay uses the FULL (non-coupon) price. Only available to logged-in users on
  // eligible paid events, and only before the event starts.
  const flexBase = effectivePrice * quantity;
  const flexFee = isAbsorbed ? 0 : flexBase * (platformFeePercent / 100);
  const flexTotal = Math.round((flexBase + flexFee) * 100) / 100;
  const flexMin = Math.round(flexTotal * 0.3 * 100) / 100;
  const eventNotStarted = event.start_date ? new Date(event.start_date) > new Date() : true;
  // FlexPay and departures don't mix yet: the server refuses route installments.
  const flexPayEligible =
    Boolean(user) &&
    !departure &&
    event.allow_flexpay !== false &&
    ticketType.flexpay_available !== false &&
    flexTotal > 0 &&
    eventNotStarted;

  const earlyBirdRemaining = ticketType.early_bird_capacity ? Math.max(0, ticketType.early_bird_capacity - soldCount) : 999;
  const regularRemaining = ticketType.capacity !== undefined && ticketType.capacity !== null && Number(ticketType.capacity) > 0
    ? Math.max(0, Number(ticketType.capacity) - soldCount)
    : 999;
  const remainingCapacity = isEarlyBirdActive ? Math.min(regularRemaining, earlyBirdRemaining) : regularRemaining;

  // Effective stepper bounds: never exceed remaining capacity or the order max.
  const effectiveMax = Math.max(orderMin, Math.min(orderMax, remainingCapacity));

  // Keep the attendee rows in lock-step with the quantity. Growing adds rows
  // defaulted to "Someone else"; shrinking truncates. Preserves existing entries.
  useEffect(() => {
    setAttendees((prev) => {
      if (prev.length === quantity) return prev;
      if (quantity < prev.length) return prev.slice(0, quantity);
      const next = prev.slice();
      while (next.length < quantity) {
        // Row 0 is the buyer by default; every additional row is "someone else".
        next.push(makeRow(next.length === 0));
      }
      return next;
    });
  }, [quantity, makeRow]);

  // Clamp the quantity into the valid window if capacity/min/max shifts under it.
  useEffect(() => {
    setQuantity((q) => Math.min(Math.max(q, orderMin), effectiveMax));
  }, [orderMin, effectiveMax]);

  const updateAttendee = useCallback((index: number, patch: Partial<AttendeeRow>) => {
    setAttendees((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }, []);

  const updateAttendeeRegistration = useCallback((index: number, key: string, value: string) => {
    setAttendees((prev) =>
      prev.map((row, i) => (i === index ? { ...row, registration: { ...row.registration, [key]: value } } : row)),
    );
  }, []);

  // Build the assignments[] payload from the attendee rows (length == quantity).
  const buildAssignments = useCallback((): Assignment[] => {
    return attendees.map((row) => {
      const registration: Record<string, unknown> = {};
      for (const field of registrationFields) {
        const val = (row.registration[field.key] ?? "").trim();
        if (val !== "") registration[field.key] = val;
      }
      const hasRegistration = Object.keys(registration).length > 0;
      if (row.assignToSelf) {
        return { self: true, ...(hasRegistration ? { registration } : {}) };
      }
      return {
        holder_name: row.name.trim(),
        holder_email: row.email.trim(),
        ...(hasRegistration ? { registration } : {}),
      };
    });
  }, [attendees, registrationFields]);

  // Validation: every "someone else" row needs name + email, and every required
  // registration field must be filled on every attendee row.
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const attendeesValid = useMemo(() => {
    return attendees.every((row) => {
      if (!row.assignToSelf) {
        if (!row.name.trim()) return false;
        if (!emailRe.test(row.email.trim())) return false;
      }
      for (const field of registrationFields) {
        if (field.required && !(row.registration[field.key] ?? "").trim()) return false;
      }
      return true;
    });
  // emailRe is a stable literal; attendees + fields drive validity.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendees, registrationFields]);

  // Only show the Attendees step when it adds value: multiple tickets, OR the
  // organizer configured registration questions. A single self-assigned ticket
  // with no questions keeps the original one-tap UX.
  const showAttendeesStep = quantity > 1 || hasRegistrationFields;

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setApplyingCoupon(true);
    setCouponError(null);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponCode,
          event_id: event.id,
          subtotal: originalSubtotal
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAppliedCoupon({
          code: data.coupon.code,
          discount_type: data.coupon.discount_type,
          discount_value: data.coupon.discount_value,
          discount_amount: data.discount
        });
      } else {
        setCouponError(data.error || "Failed to apply coupon");
      }
    } catch (err) {
      setCouponError("Network error. Please try again.");
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode("");
    setCouponError(null);
  };

  const handleSuccess = async (reference: string) => {
    if (!user) {
      // Guest checkout: redirect back to event description page with success parameters
      window.location.href = `/events/${event.slug}?checkout=success&reference=${reference}`;
    } else {
      // Authenticated checkout: redirect to dashboard tickets page
      window.location.href = `/dashboard/tickets?reference=${reference}`;
    }
  };

  const handleGuestCheckoutSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestEmail || !guestName || !guestPhone) return;

    setLoadingGuest(true);
    setGuestError(null);

    try {
      // 1. Try server-side admin guest registration first
      const res = await fetch("/api/checkout/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: guestEmail, fullName: guestName, phone: guestPhone }),
      });

      const data = await res.json();

      if (res.ok && data.user) {
        setGuestUser({ id: data.user.id, email: data.user.email });
      } else {
        // Fallback: If guest registration API fails or has a network issue,
        // let the guest proceed to payment using their email statelessly.
        // The backend webhook will securely handle/create their account upon successful verification.
        setGuestUser({ id: "guest_pending", email: guestEmail });
      }
    } catch (err: unknown) {
      console.error(err);
      setGuestError((err as Error).message || "Failed to proceed as guest. Please try again.");
    } finally {
      setLoadingGuest(false);
    }
  }, [guestEmail, guestName, guestPhone]);

  const departureId = departure?.id ?? null;
  const handleClaimFree = useCallback(async () => {
    const checkoutUser = user || guestUser;
    if (!checkoutUser) return;
    setFreeLoading(true);
    setFreeError(null);
    try {
      const res = await fetch("/api/checkout/free", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: checkoutUser.email,
          event_id: event.id,
          ticket_type_name: ticketType.name,
          quantity,
          guest_name: !user ? guestName : undefined,
          coupon_code: appliedCoupon?.code,
          assignments: buildAssignments(),
          departure_id: departureId ?? undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await handleSuccess(data.reference);
      } else {
        setFreeError(data.error || "Failed to claim ticket. Please try again.");
      }
    } catch (err) {
      setFreeError("Network error. Please try again.");
    } finally {
      setFreeLoading(false);
    }
  }, [user, guestUser, event.id, ticketType.name, quantity, guestName, appliedCoupon, handleSuccess, buildAssignments, departureId]);

  const activeUser = user || guestUser;

  // Render in a portal on <body> so the modal escapes any transformed/sticky
  // ancestor stacking context (e.g. the sticky `data-reveal` organizer card),
  // which would otherwise paint over the modal.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Checkout for ${event.title}`}
        data-lenis-prevent="true"
        className="overscroll-contain outline-none w-full max-w-md p-5 sm:p-7 max-h-[92dvh] overflow-y-auto overflow-x-hidden relative z-10 bg-white dark:bg-[#16181A] border border-zinc-200 dark:border-white/10 rounded-[24px] shadow-2xl text-zinc-800 dark:text-zinc-100"
      >
        <button aria-label="Close modal" onClick={onClose} className="absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-600 dark:hover:text-white transition-colors cursor-pointer">
          <X className="w-5 h-5" />
        </button>
 
        <div className="mb-6">
            <p className="text-xs text-flame-600 font-bold uppercase tracking-widest mb-1">{event.title}</p>
            {departure && (
              <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1">Departure: {departure.label}</p>
            )}
          <h2 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">Checkout</h2>
        </div>

        <div className="space-y-6">
          {/* Quantity Selector */}
          <div className="flex items-center justify-between p-4 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-100 dark:border-white/10">
            <div>
              <p className="font-bold text-zinc-900 dark:text-white">{ticketType.name}</p>
              {isEarlyBirdActive ? (
                <div className="mt-0.5 space-y-0.5">
                  <p className="text-gold-600 text-xs font-bold">⚡ Early Bird Price</p>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-zinc-400 text-xs line-through">₦{Number(ticketType.price).toLocaleString()}</span>
                    <span className="text-gold-600 text-xs font-bold">₦{Number(effectivePrice).toLocaleString()} per ticket</span>
                  </div>
                </div>
              ) : (
                <p className="text-zinc-500 dark:text-zinc-400 text-xs mt-0.5">{Number(effectivePrice) === 0 ? "Free" : `₦${Number(effectivePrice).toLocaleString()} per ticket`}</p>
              )}
              {event.show_ticket_volume && ticketType.capacity !== undefined && ticketType.capacity !== null && Number(ticketType.capacity) > 0 && (
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold mt-1">
                  ({remainingCapacity} tickets remaining)
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                aria-label="Decrease quantity"
                onClick={() => setQuantity(Math.max(orderMin, quantity - 1))}
                disabled={quantity <= orderMin}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-zinc-200/70 dark:bg-white/10 hover:bg-zinc-200 dark:hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-zinc-700 dark:text-white transition-colors cursor-pointer touch-target"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-bold w-6 text-center text-zinc-800 dark:text-white">{quantity}</span>
              <button
                aria-label="Increase quantity"
                onClick={() => setQuantity(Math.min(effectiveMax, quantity + 1))}
                disabled={quantity >= effectiveMax}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-zinc-200/70 dark:bg-white/10 hover:bg-zinc-200 dark:hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-zinc-700 dark:text-white transition-colors cursor-pointer touch-target"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Order min/max helper — only when the event constrains the range. */}
          {(orderMin > 1 || orderMax < 10) && (
            <p className="-mt-3 text-[11px] text-zinc-500 dark:text-zinc-400 font-semibold">
              This event allows {orderMin}{orderMax > orderMin ? `–${orderMax}` : ""} ticket{orderMax === 1 ? "" : "s"} per order.
            </p>
          )}

          {/* Pricing Details */}
          <div className="space-y-3">
            {isEarlyBirdActive && (
              <div className="flex justify-between text-sm">
                <span className="text-gold-600 font-bold">⚡ Early Bird Discount</span>
                <span className="text-gold-600 font-bold">-₦{((ticketType.price - Number(effectivePrice)) * quantity).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            )}
            {discountAmount > 0 && (
              <div className="flex justify-between text-sm text-zinc-500 dark:text-zinc-400">
                <span>Subtotal (original)</span>
                <span className="text-zinc-500 dark:text-zinc-400 font-semibold line-through">₦{originalSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            )}
            {discountAmount > 0 && (
              <div className="flex justify-between text-sm text-bamboo-600 font-bold">
                <span>Discount ({appliedCoupon?.code})</span>
                <span>-₦{discountAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            )}
            <div className="flex justify-between text-sm text-zinc-500 dark:text-zinc-400">
              <span>Subtotal</span>
              <span className="text-zinc-800 dark:text-zinc-200 font-semibold">₦{baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
            <div className="flex justify-between text-sm text-zinc-500 dark:text-zinc-400">
              <span>Service Fee</span>
              {isAbsorbed ? (
                <span className="text-bamboo-600 font-bold text-xs bg-bamboo-50 dark:bg-bamboo-950/40 px-2.5 py-0.5 rounded-full border border-bamboo-100 dark:border-bamboo-800 flex items-center">
                  Absorbed by Organizer
                </span>
              ) : (
                <span className="text-zinc-800 dark:text-zinc-200 font-semibold">₦{serviceFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              )}
            </div>
            <div className="flex justify-between text-xl font-bold font-heading pt-3 border-t border-zinc-200/60 dark:border-white/10">
              <span className="text-zinc-900 dark:text-white">Total</span>
              <span className="text-flame-600">{totalAmount === 0 ? <span className="text-bamboo-500">Free</span> : `₦${totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</span>
            </div>
          </div>

          {/* Coupon Code Section */}
          <div className="pt-4 border-t border-zinc-200/60 dark:border-white/10 space-y-2">
            <label className="text-[10px] uppercase font-bold text-zinc-500 dark:text-zinc-400 tracking-wider block">Have a Coupon?</label>
            {appliedCoupon ? (
              <div className="flex items-center justify-between p-3 rounded-xl bg-bamboo-50 dark:bg-bamboo-950/40 border border-bamboo-100 dark:border-bamboo-800 text-sm text-bamboo-700 dark:text-bamboo-300">
                <div className="flex items-center gap-2">
                  <span className="font-bold bg-bamboo-600 text-white text-xs px-2 py-0.5 rounded-md">{appliedCoupon.code}</span>
                  <span>Applied!</span>
                </div>
                <button 
                  onClick={handleRemoveCoupon} 
                  className="text-bamboo-700 dark:text-bamboo-300 hover:text-bamboo-900 dark:hover:text-white font-bold text-xs underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="PROMO100"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  className="flex-1 min-w-0 bg-zinc-50 dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-xl px-4 py-2.5 focus:outline-none focus:border-flame-500 text-zinc-800 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 text-sm font-bold uppercase min-h-[44px]"
                />
                <button
                  onClick={handleApplyCoupon}
                  disabled={applyingCoupon || !couponCode.trim()}
                  className="shrink-0 whitespace-nowrap px-5 py-2.5 rounded-xl bg-flame-600 hover:bg-flame-700 text-white font-bold text-sm transition-colors disabled:opacity-50 cursor-pointer min-h-[44px] flex items-center justify-center"
                >
                  {applyingCoupon ? "Applying..." : "Apply"}
                </button>
              </div>
            )}
            {couponError && (
              <p className="text-[#FF3D1F] text-xs font-bold">{couponError}</p>
            )}
          </div>

          {/* Attendees Step — per-ticket holder assignment + registration answers. */}
          {showAttendeesStep && (
            <div className="pt-4 border-t border-zinc-200/60 dark:border-white/10 space-y-3">
              <div>
                <label className="text-[10px] uppercase font-bold text-zinc-500 dark:text-zinc-400 tracking-wider block">
                  Attendees
                </label>
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                  Assign each ticket to yourself or someone else
                  {hasRegistrationFields ? ", and answer the organizer's questions." : "."}
                </p>
              </div>

              {attendees.map((row, i) => (
                <div key={i} className="rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50/60 dark:bg-white/[0.03] p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-700 dark:text-zinc-200">Ticket {i + 1}</span>
                  </div>

                  {/* Assign toggle */}
                  <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => updateAttendee(i, { assignToSelf: true })}
                      className={`text-center py-2.5 rounded-lg border text-xs font-bold transition cursor-pointer min-h-[40px] ${row.assignToSelf ? "border-[#FF3D1F] bg-[#FF3D1F]/10 text-[#FF3D1F]" : "border-zinc-200 dark:border-white/15 bg-white dark:bg-white/5 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300"}`}
                    >
                      Assign to Me
                    </button>
                    <button
                      type="button"
                      onClick={() => updateAttendee(i, { assignToSelf: false })}
                      className={`text-center py-2.5 rounded-lg border text-xs font-bold transition cursor-pointer min-h-[40px] ${!row.assignToSelf ? "border-[#FF3D1F] bg-[#FF3D1F]/10 text-[#FF3D1F]" : "border-zinc-200 dark:border-white/15 bg-white dark:bg-white/5 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300"}`}
                    >
                      Someone Else
                    </button>
                  </div>

                  {/* Holder name + email (someone else only) */}
                  {!row.assignToSelf && (
                    <div className="space-y-2">
                      <div className="relative">
                        <UserIcon className="absolute left-3 top-3 w-4 h-4 text-zinc-400" />
                        <input
                          type="text"
                          required
                          placeholder="Attendee full name"
                          value={row.name}
                          onChange={(e) => updateAttendee(i, { name: e.target.value })}
                          className="w-full bg-white dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-lg pl-9 pr-3 py-2.5 focus:outline-none focus:border-[#FF3D1F] text-zinc-800 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 text-sm min-h-[42px]"
                        />
                      </div>
                      <div className="relative">
                        <Mail className="absolute left-3 top-3 w-4 h-4 text-zinc-400" />
                        <input
                          type="email"
                          required
                          placeholder="attendee@example.com"
                          value={row.email}
                          onChange={(e) => updateAttendee(i, { email: e.target.value })}
                          className="w-full bg-white dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-lg pl-9 pr-3 py-2.5 focus:outline-none focus:border-[#FF3D1F] text-zinc-800 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 text-sm min-h-[42px]"
                        />
                      </div>
                    </div>
                  )}

                  {/* Registration questions (per attendee). */}
                  {hasRegistrationFields && (
                    <div className="space-y-2">
                      {registrationFields.map((field) => {
                        const value = row.registration[field.key] ?? "";
                        return (
                          <div key={field.key} className="space-y-1">
                            <label className="text-[10px] uppercase font-bold text-zinc-500 dark:text-zinc-400 tracking-wider">
                              {field.label}
                              {field.required && <span className="text-[#FF3D1F]"> *</span>}
                            </label>
                            {field.type === "select" ? (
                              <select
                                required={field.required}
                                value={value}
                                onChange={(e) => updateAttendeeRegistration(i, field.key, e.target.value)}
                                className="w-full bg-white dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-lg px-3 py-2.5 focus:outline-none focus:border-[#FF3D1F] text-zinc-800 dark:text-white text-sm min-h-[42px]"
                              >
                                <option value="">Select…</option>
                                {(field.options ?? []).map((opt) => (
                                  <option key={opt} value={opt} className="bg-white dark:bg-[#1A1A1A] text-zinc-900 dark:text-white">{opt}</option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type={field.type === "number" ? "number" : field.type === "tel" ? "tel" : field.type === "email" ? "email" : "text"}
                                required={field.required}
                                value={value}
                                onChange={(e) => updateAttendeeRegistration(i, field.key, e.target.value)}
                                className="w-full bg-white dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-lg px-3 py-2.5 focus:outline-none focus:border-[#FF3D1F] text-zinc-800 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 text-sm min-h-[42px]"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}

              {!attendeesValid && (
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 font-semibold">
                  Add a name + email for each &quot;Someone Else&quot; ticket
                  {hasRegistrationFields ? " and complete all required questions" : ""} to continue.
                </p>
              )}
            </div>
          )}

          {/* User Auth or Guest Flow */}
          {totalAmount === 0 ? (
            /* FREE TICKET FLOW */
            <div className="space-y-4">
              {!activeUser ? (
                /* Guest needs to provide details first */
                !isGuestMode ? (
                  <div className="space-y-3">
                    <p className="text-zinc-500 dark:text-zinc-400 text-xs text-center mb-1">Log in or continue as a guest to claim your free ticket.</p>
                    <Link
                      href={`/login?next=/events/${event.slug}`}
                      className="w-full block text-center py-3.5 rounded-xl bg-flame-600 hover:bg-flame-700 text-white font-bold transition-all cursor-pointer shadow-md shadow-flame-600/10 min-h-[44px] flex items-center justify-center"
                    >
                      Log In / Create Account
                    </Link>
                    <button
                      onClick={() => setIsGuestMode(true)}
                      className="w-full text-center py-3.5 rounded-xl bg-zinc-50 dark:bg-white/5 hover:bg-zinc-100 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 font-bold transition-all border border-zinc-200 dark:border-white/10 cursor-pointer min-h-[44px] flex items-center justify-center"
                    >
                      Continue as Guest
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleGuestCheckoutSubmit} className="space-y-4">
                    <div className="flex items-center justify-between mb-2">
                      <button type="button" onClick={() => setIsGuestMode(false)} className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-white transition-colors cursor-pointer min-h-[36px]">
                        <ArrowLeft className="w-3.5 h-3.5" /> Back to options
                      </button>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase tracking-widest font-bold">Guest Details</span>
                    </div>
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold text-zinc-500 dark:text-zinc-400 tracking-wider">Full Name</label>
                        <div className="relative">
                          <UserIcon className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-400" />
                          <input type="text" required placeholder="Your full name" value={guestName} onChange={(e) => setGuestName(e.target.value)} className="w-full bg-zinc-50 dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-flame-500 text-zinc-800 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 transition-colors text-sm min-h-[44px]" />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold text-zinc-500 dark:text-zinc-400 tracking-wider">Email Address</label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-400" />
                          <input type="email" required placeholder="name@example.com" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} className="w-full bg-zinc-50 dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-flame-500 text-zinc-800 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 transition-colors text-sm min-h-[44px]" />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold text-zinc-500 dark:text-zinc-400 tracking-wider">Phone Number <span className="text-flame-400">*</span></label>
                        <div className="relative">
                          <Phone className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-400" />
                          <input type="tel" required placeholder="+2348012345678" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} className="w-full bg-zinc-50 dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-flame-500 text-zinc-800 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 transition-colors text-sm min-h-[44px]" />
                        </div>
                      </div>
                    </div>
                    {guestError && <p className="text-[#FF3D1F] text-xs font-bold text-center mt-1">{guestError}</p>}
                    <button type="submit" disabled={loadingGuest} className="w-full py-3.5 rounded-xl bg-flame-600 hover:bg-flame-700 text-white font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-flame-600/20 min-h-[44px]">
                      {loadingGuest ? <><Loader2 className="w-5 h-5 animate-spin" /> Processing...</> : "Continue"}
                    </button>
                  </form>
                )
              ) : (
                /* activeUser available — show Claim button */
                <div className="space-y-4">
                  {guestUser && (
                    <div className="p-3.5 rounded-xl bg-flame-50 dark:bg-flame-500/10 border border-flame-100 dark:border-flame-500/20 text-xs text-flame-600 dark:text-flame-400 font-semibold">
                      Claiming as guest: <span className="font-bold">{guestEmail}</span>
                    </div>
                  )}
                  {freeError && <p className="text-[#FF3D1F] text-xs font-bold text-center">{freeError}</p>}
                  <button
                    onClick={handleClaimFree}
                    disabled={freeLoading || !attendeesValid}
                    className="w-full py-4 rounded-xl bg-bamboo-500 hover:bg-bamboo-600 text-white font-bold text-lg transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-bamboo-500/20 disabled:opacity-60 disabled:cursor-not-allowed min-h-[48px]"
                  >
                    {freeLoading ? <><Loader2 className="w-5 h-5 animate-spin" /> Processing...</> : "🎟 Get Free Ticket"}
                  </button>
                  <p className="text-center text-xs text-zinc-400">No payment required. Confirmation will be sent to your email.</p>
                </div>
              )}
            </div>
          ) : (
            /* PAID TICKET FLOW */
            <div className="space-y-4">
              {activeUser ? (
                <div className="space-y-4">
                  {guestUser && (
                    <div className="p-3.5 rounded-xl bg-flame-50 dark:bg-flame-500/10 border border-flame-100 dark:border-flame-500/20 text-xs text-flame-600 dark:text-flame-400 font-semibold">
                      Checking out as guest: <span className="font-bold">{guestEmail}</span>
                    </div>
                  )}

                  {flexPayEligible && (
                    <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPayMethod("full")}
                        className={`text-left p-3 rounded-xl border transition cursor-pointer min-h-[50px] ${payMethod === "full" ? "border-flame-500 bg-flame-50 dark:bg-flame-500/10" : "border-zinc-200 dark:border-white/10 bg-white dark:bg-white/5 hover:border-zinc-300"}`}
                      >
                        <p className="text-sm font-bold text-zinc-900 dark:text-white">Pay in Full</p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Ticket issued immediately</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayMethod("flexpay")}
                        className={`text-left p-3 rounded-xl border transition cursor-pointer min-h-[50px] ${payMethod === "flexpay" ? "border-flame-500 bg-flame-50 dark:bg-flame-500/10" : "border-zinc-200 dark:border-white/10 bg-white dark:bg-white/5 hover:border-zinc-300"}`}
                      >
                        <p className="text-sm font-bold text-zinc-900 dark:text-white">🟠 Asikko FlexPay</p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Reserve with 30% upfront</p>
                      </button>
                    </div>
                  )}

                  {!attendeesValid ? (
                    /* Block payment until every attendee row is complete. */
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled
                        className="w-full py-4 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-bold text-lg cursor-not-allowed min-h-[48px]"
                      >
                        Complete attendee details
                      </button>
                      <p className="text-center text-[11px] text-zinc-400 dark:text-zinc-500 font-semibold">
                        Add a name + email for each &quot;Someone Else&quot; ticket
                        {hasRegistrationFields ? " and answer all required questions" : ""} to continue.
                      </p>
                    </div>
                  ) : flexPayEligible && payMethod === "flexpay" ? (
                    <FlexPayPanel
                      total={flexTotal}
                      alreadyPaid={0}
                      minNow={flexMin}
                      deadline={event.start_date}
                      email={activeUser.email}
                      firstName={userProfile?.full_name?.split(" ")[0] || undefined}
                      lastName={userProfile?.full_name?.split(" ").slice(1).join(" ") || undefined}
                      phone={userProfile?.phone || undefined}
                      description={`${quantity}x ${ticketType.name} — FlexPay reservation`}
                      eventTitle={event.title}
                      termsRequired
                      buildInitBody={(amt, terms) => ({
                        event_id: event.id,
                        ticket_type_name: ticketType.name,
                        quantity,
                        amount: amt,
                        terms_accepted: terms,
                        assignments: buildAssignments(),
                      })}
                      onSuccess={handleSuccess}
                    />
                  ) : (
                    <TransactpayButton
                      email={activeUser.email}
                      amount={totalAmount}
                      firstName={userProfile?.full_name?.split(" ")[0] || undefined}
                      lastName={userProfile?.full_name?.split(" ").slice(1).join(" ") || undefined}
                      phone={userProfile?.phone || undefined}
                      couponCode={appliedCoupon?.code || undefined}
                      metadata={{
                        event_id: event.id,
                        ticket_type_name: ticketType.name,
                        quantity: quantity,
                        user_id: activeUser.id,
                        guest_name: !user ? guestName : undefined,
                        assignments: buildAssignments(),
                        departure_id: departure?.id ?? null,
                      }}
                      onSuccess={handleSuccess}
                      onClose={() => console.log('Payment closed')}
                    />
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {!isGuestMode ? (
                    <div className="space-y-3">
                      <p className="text-zinc-500 dark:text-zinc-400 text-xs text-center mb-1">Log in to track orders or proceed directly as a guest.</p>
                      <Link href={`/login?next=/events/${event.slug}`} className="w-full block text-center py-3.5 rounded-xl bg-flame-600 hover:bg-flame-700 text-white font-bold transition-all cursor-pointer shadow-md shadow-flame-600/10 min-h-[44px] flex items-center justify-center">
                        Log In / Create Account
                      </Link>
                      <button onClick={() => setIsGuestMode(true)} className="w-full text-center py-3.5 rounded-xl bg-zinc-50 dark:bg-white/5 hover:bg-zinc-100 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 font-bold transition-all border border-zinc-200 dark:border-white/10 cursor-pointer min-h-[44px] flex items-center justify-center">
                        Continue as Guest
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleGuestCheckoutSubmit} className="space-y-4">
                      <div className="flex items-center justify-between mb-2">
                        <button type="button" onClick={() => setIsGuestMode(false)} className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-white transition-colors cursor-pointer min-h-[36px]">
                          <ArrowLeft className="w-3.5 h-3.5" /> Back to options
                        </button>
                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase tracking-widest font-bold">Guest Checkout</span>
                      </div>
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold text-zinc-500 dark:text-zinc-400 tracking-wider">Full Name</label>
                          <div className="relative">
                            <UserIcon className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-400" />
                            <input type="text" required placeholder="Your full name" value={guestName} onChange={(e) => setGuestName(e.target.value)} className="w-full bg-zinc-50 dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-flame-500 text-zinc-800 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 transition-colors text-sm min-h-[44px]" />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold text-zinc-500 dark:text-zinc-400 tracking-wider">Email Address</label>
                          <div className="relative">
                            <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-400" />
                            <input type="email" required placeholder="name@example.com" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} className="w-full bg-zinc-50 dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-flame-500 text-zinc-800 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 transition-colors text-sm min-h-[44px]" />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold text-zinc-500 dark:text-zinc-400 tracking-wider">Phone Number <span className="text-flame-400">*</span></label>
                          <div className="relative">
                            <Phone className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-400" />
                            <input type="tel" required placeholder="+2348012345678" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} className="w-full bg-zinc-50 dark:bg-[#1A1A1A] border border-zinc-200 dark:border-white/15 rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-flame-500 text-zinc-800 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 transition-colors text-sm min-h-[44px]" />
                          </div>
                        </div>
                      </div>
                      {guestError && <p className="text-[#FF3D1F] text-xs font-bold text-center mt-1">{guestError}</p>}
                      <button type="submit" disabled={loadingGuest} className="w-full py-3.5 rounded-xl bg-flame-600 hover:bg-flame-700 text-white font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-flame-600/20 min-h-[44px]">
                        {loadingGuest ? <><Loader2 className="w-5 h-5 animate-spin" /> Processing...</> : "Continue to Payment"}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
