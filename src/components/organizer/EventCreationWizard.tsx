"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Plus, Trash2, MapPin, Calendar, Image as ImageIcon, Ticket, CreditCard, ClipboardList } from "lucide-react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { Wizard, type WizardStep } from "@/components/ui/wizard";
import FlyerImport from "./FlyerImport";
import WebsiteStep from "./WebsiteStep";
import { applyTemplate, type TemplateKey } from "@/lib/sites/content";
import type { FlyerDetails } from "@/lib/ai/flyer";

/** ISO timestamp to the value a datetime-local input expects, in local time. */
const toLocalInput = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const LocationPickerMap = dynamic(
  () => import("./LocationPickerMap"),
  { ssr: false }
);

const DEFAULT_CATEGORIES = [
  "Concerts",
  "Conferences",
  "Festivals",
  "Sports",
  "Theatre",
  "Comedy",
  "Workshops",
  "Parties"
];

/** A configurable per-ticket registration field collected at checkout. */
interface RegistrationField {
  key: string;
  label: string;
  type: "text" | "tel" | "email" | "select" | "number";
  required: boolean;
  options?: string[];
}

const REG_FIELD_TYPES: RegistrationField["type"][] = ["text", "tel", "email", "select", "number"];

interface TicketType {
  name: string;
  price: number;
  early_bird_price?: number | null;
  early_bird_capacity?: number | null;
  description?: string;
  perks?: string[];
  is_closed?: boolean;
  capacity?: number;
  sold_count?: number;
  early_bird_until?: string;
  // FlexPay per-tier config (Phase B). `flexpay_enabled` undefined inherits the
  // event default (enabled unless allow_flexpay === false). `flexpay_allocation`
  // null/undefined = UNLIMITED FlexPay slots for this tier.
  flexpay_enabled?: boolean;
  flexpay_allocation?: number | null;
}

interface EventData {
  id: string;
  title: string;
  slug: string;
  description: string;
  category?: string | null;
  start_date: string;
  end_date: string;
  venue_details?: {
    name?: string;
    address?: string;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  virtual_details?: {
    platform?: string;
    link?: string;
    password?: string;
  } | null;
  max_attendees?: number | null;
  requires_approval?: boolean;
  enable_waitlist?: boolean;
  ticket_types?: TicketType[] | null;
  featured_image?: string | null;
  absorb_fees?: boolean;
  status?: string;
  show_ticket_volume?: boolean;
  allow_flexpay?: boolean;
  order_min?: number | null;
  order_max?: number | null;
  registration_fields?: RegistrationField[] | null;
  custom_message?: string | null;
}

interface EventCreationWizardProps {
  event?: EventData | null;
  /**
   * When true the wizard POSTs to /api/admin/events/upsert (service-role)
   * instead of calling the Supabase client directly, so admins can edit
   * events they don't own without hitting RLS.
   */
  isAdminMode?: boolean;
  /**
   * Where to redirect after a successful save.
   * Defaults to /organizer/events.  Admin pages pass /admin/events.
   */
  returnPath?: string;
  /** New organizer events only: adds the optional website step. */
  sitePrice?: number;
}

export default function EventCreationWizard({
  event,
  isAdminMode = false,
  returnPath,
  sitePrice,
}: EventCreationWizardProps) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kept here so skipping the flyer import survives moving between steps.
  const [flyerSkipped, setFlyerSkipped] = useState(false);
  const [websiteTemplate, setWebsiteTemplate] = useState<TemplateKey | null>(null);
  // Track whether the organiser has manually customised the slug so we don't
  // overwrite it when the title changes.
  const [slugManuallySet, setSlugManuallySet] = useState(!!(event?.slug));

  // FlexPay allocation already USED per tier (keyed by tier name). Only populated
  // when EDITING an existing event — used to stop organisers reducing a tier's
  // allocation below the slots already in flight. Query-derived via the
  // `flexpay_allocation_used` RPC. Fetch fails open (empty map = no constraint).
  const [usedByTier, setUsedByTier] = useState<Record<string, number>>({});

  // Utility: convert any string into a URL-safe slug
  const toSlug = (value: string) =>
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  // Form State
  const [formData, setFormData] = useState({
    title: event?.title || "",
    slug: event?.slug || "",
    description: event?.description || "",
    category: event?.category ? (DEFAULT_CATEGORIES.includes(event.category) ? event.category : "custom") : "Concerts",
    customCategory: event?.category && !DEFAULT_CATEGORIES.includes(event.category) ? event.category : "",
    start_date: toLocalInput(event?.start_date),
    end_date: toLocalInput(event?.end_date),
    venue_name: event?.venue_details?.name && event.venue_details.name !== "Virtual" ? event.venue_details.name : "",
    venue_address: event?.venue_details?.address && event.venue_details.address !== "Online" ? event.venue_details.address : "",
    latitude: event?.venue_details?.latitude || null as number | null,
    longitude: event?.venue_details?.longitude || null as number | null,
    max_attendees: event?.max_attendees ? String(event.max_attendees) : "",
    isVirtual: event?.venue_details?.name === "Virtual" || event?.venue_details?.address === "Online",
    meeting_link: event?.virtual_details?.link || "",
    meeting_password: event?.virtual_details?.password || "",
    requires_approval: event?.requires_approval || false,
    enable_waitlist: event?.enable_waitlist || false,
    absorb_fees: event?.absorb_fees || false,
    show_ticket_volume: event?.show_ticket_volume || false,
    allow_flexpay: event?.allow_flexpay ?? true,
    order_min: event?.order_min != null ? String(event.order_min) : "1",
    order_max: event?.order_max != null ? String(event.order_max) : "10",
    registration_fields: (event?.registration_fields ?? []) as RegistrationField[],
    ticketTypes: (event?.ticket_types?.map(t => ({ ...t, capacity: t.capacity ?? undefined, early_bird_until: t.early_bird_until ?? undefined, early_bird_capacity: t.early_bird_capacity ?? undefined })) as TicketType[]) || [
      { name: "General Admission", price: 0, early_bird_price: undefined, early_bird_capacity: undefined, description: "Basic entry to the event.", perks: [] as string[], capacity: undefined, early_bird_until: undefined }
    ] as TicketType[],
    imageFile: null as File | null,
    imagePreview: event?.featured_image || null as string | null,
    custom_message: event?.custom_message || "",
  });

  const updateForm = <K extends keyof typeof formData>(key: K, value: (typeof formData)[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  // When EDITING an existing event, fetch the FlexPay slots already in use for
  // each existing tier so we can enforce the "reduce-not-below-used" rule. This
  // runs once on mount. Fails open: on any error we leave the map empty and the
  // corresponding validation check is skipped (never blocks the organiser).
  useEffect(() => {
    const eventId = event?.id;
    const tiers = event?.ticket_types;
    if (!eventId || !tiers || tiers.length === 0) return;

    let cancelled = false;
    (async () => {
      try {
        const entries = await Promise.all(
          tiers
            .filter((t) => t.name)
            .map(async (t) => {
              const { data, error: rpcError } = await supabase.rpc(
                "flexpay_allocation_used",
                { p_event_id: eventId, p_ticket_type_name: t.name }
              );
              if (rpcError) throw rpcError;
              return [t.name, typeof data === "number" ? data : 0] as const;
            })
        );
        if (!cancelled) {
          setUsedByTier(Object.fromEntries(entries));
        }
      } catch (e) {
        // Fail open — leave usedByTier empty so the reduce-not-below-used check
        // is simply skipped rather than blocking a legitimate save.
        console.warn("Could not load FlexPay used counts:", e);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addTicketType = () => {
    setFormData((prev) => ({
      ...prev,
      ticketTypes: [...prev.ticketTypes, { name: "", price: 0, early_bird_price: null, early_bird_capacity: null, description: "", perks: [] }]
    }));
  };

  const updateTicketType = <K extends keyof TicketType>(index: number, key: K, value: TicketType[K]) => {
    const newTickets = [...formData.ticketTypes];
    newTickets[index] = {
      ...newTickets[index],
      [key]: value
    };
    setFormData((prev) => ({ ...prev, ticketTypes: newTickets }));
  };

  // ── Registration field editor helpers ───────────────────────────────────
  const toFieldKey = (label: string) =>
    label
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");

  const addRegistrationField = () => {
    setFormData((prev) => ({
      ...prev,
      registration_fields: [
        ...prev.registration_fields,
        { key: "", label: "", type: "text", required: false } as RegistrationField,
      ],
    }));
  };

  const updateRegistrationField = <K extends keyof RegistrationField>(
    index: number,
    key: K,
    value: RegistrationField[K]
  ) => {
    setFormData((prev) => {
      const fields = [...prev.registration_fields];
      const next = { ...fields[index], [key]: value } as RegistrationField;
      // Keep `key` derived from the label so it's a stable, machine-safe id.
      if (key === "label") next.key = toFieldKey(String(value));
      fields[index] = next;
      return { ...prev, registration_fields: fields };
    });
  };

  const removeRegistrationField = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      registration_fields: prev.registration_fields.filter((_, i) => i !== index),
    }));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > MAX_IMAGE_BYTES) {
        setError("Use a JPG, PNG or WEBP image up to 5MB.");
        e.target.value = "";
        return;
      }
      setError(null);
      updateForm("imageFile", file);
      updateForm("imagePreview", URL.createObjectURL(file));
    }
  };

  /** Fill the form from an AI-read flyer. Only fields the flyer showed change. */
  const applyFlyer = (d: FlyerDetails, file: File) => {
    const usableImage = /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= MAX_IMAGE_BYTES;
    setFormData((prev) => ({
      ...prev,
      title: d.title ?? prev.title,
      slug: d.title && !slugManuallySet ? toSlug(d.title) : prev.slug,
      description: d.description ?? prev.description,
      ...(d.category
        ? DEFAULT_CATEGORIES.includes(d.category)
          ? { category: d.category }
          : { category: "custom", customCategory: d.category }
        : {}),
      start_date: d.start_date ?? prev.start_date,
      end_date: d.end_date ?? prev.end_date,
      isVirtual: d.is_virtual,
      venue_name: d.venue_name ?? prev.venue_name,
      venue_address: d.venue_address ?? prev.venue_address,
      ticketTypes: d.ticket_types.length
        ? d.ticket_types.map((t) => ({ name: t.name, price: t.price, description: t.description ?? "", perks: [] }))
        : prev.ticketTypes,
      ...(usableImage ? { imageFile: file, imagePreview: URL.createObjectURL(file) } : {}),
    }));
  };

  const handleSubmit = async (asDraft = false) => {
  setLoading(true);
  setError(null);
  let destination = returnPath ?? "/organizer/events";
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Not authenticated");

    // Validation: start date cannot be in the past
    const now = new Date();
    const startDate = formData.start_date ? new Date(formData.start_date) : null;
    if (!startDate) throw new Error("Start date is required");
    // Only block past start dates when CREATING a new event. When editing an
    // existing event, organisers must still be able to save changes even if the
    // event is happening today, is already underway, or has passed (e.g. fixing
    // venue/details). Blocking edits here was silently failing saves.
    if (!event?.id && !asDraft && startDate < now) throw new Error("Start date cannot be in the past");
    // If end date provided, it must be after start date
    const endDate = formData.end_date ? new Date(formData.end_date) : null;
    if (!endDate) throw new Error("End date is required");
    if (endDate < startDate) throw new Error("End date must be after start date");

    // ── FlexPay per-tier allocation validation ───────────────────────────────
    // Only meaningful when FlexPay is enabled for the event. Empty allocation =
    // unlimited (always valid). NB: this is the buyer-protection front door; the
    // organiser direct-update path has no dedicated server route, so this client
    // check + the Phase A initialize/webhook gates are the real enforcement.
    if (formData.allow_flexpay) {
      for (const t of formData.ticketTypes) {
        const alloc = t.flexpay_allocation;
        if (alloc === null || alloc === undefined) continue; // unlimited

        if (!Number.isInteger(alloc) || alloc < 0) {
          throw new Error(
            `FlexPay allocation for "${t.name || "Unnamed Tier"}" must be a whole number of 0 or more.`
          );
        }
        if (typeof t.capacity === "number" && alloc > t.capacity) {
          throw new Error(
            `FlexPay allocation for "${t.name || "Unnamed Tier"}" (${alloc}) can't exceed its tier capacity (${t.capacity}).`
          );
        }
        // Reduce-not-below-used: only when editing and we successfully loaded the
        // used count for this tier. Missing entry => fail open (skip the check).
        if (event?.id && t.name && Object.prototype.hasOwnProperty.call(usedByTier, t.name)) {
          const used = usedByTier[t.name];
          if (alloc < used) {
            throw new Error(
              `Allocation for "${t.name}" can't be below ${used} — that many FlexPay slots are already in use.`
            );
          }
        }
      }
    }

    // Resolve and validate slug – always produce a URL-safe value
    const resolvedSlug = toSlug(formData.slug || formData.title);

    if (!resolvedSlug) {
      throw new Error("Event title is required to generate a URL slug.");
    }

    // ── Order limits validation ──────────────────────────────────────────────
    const orderMin = parseInt(formData.order_min, 10);
    const orderMax = parseInt(formData.order_max, 10);
    if (!Number.isInteger(orderMin) || orderMin < 1) {
      throw new Error("Minimum tickets per order must be a whole number of at least 1.");
    }
    if (!Number.isInteger(orderMax) || orderMax < 1) {
      throw new Error("Maximum tickets per order must be a whole number of at least 1.");
    }
    if (orderMax < orderMin) {
      throw new Error("Maximum tickets per order can't be below the minimum.");
    }

    // ── Registration fields validation + normalisation ───────────────────────
    // Drop empty rows, require a label, derive a stable key, and split the
    // comma-separated options for 'select' fields.
    const normalizedFields: RegistrationField[] = [];
    for (const f of formData.registration_fields) {
      const label = (f.label || "").trim();
      if (!label) continue; // skip blank rows silently
      const key = f.key || toSlug(label).replace(/-/g, "_");
      const field: RegistrationField = {
        key,
        label,
        type: REG_FIELD_TYPES.includes(f.type) ? f.type : "text",
        required: !!f.required,
      };
      if (field.type === "select") {
        const opts = (f.options || [])
          .map((o) => o.trim())
          .filter(Boolean);
        if (opts.length === 0) {
          throw new Error(`Select field "${label}" needs at least one option.`);
        }
        field.options = opts;
      }
      normalizedFields.push(field);
    }

    let featured_image_url = event?.featured_image || null;

    // 1. Upload Image (only if a new one is selected)
    if (formData.imageFile) {
      const fileExt = formData.imageFile.name.split('.').pop();
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from("event-banners")
        .upload(fileName, formData.imageFile);

      if (uploadError) throw new Error("Image upload failed: " + uploadError.message);

      featured_image_url = supabase.storage.from("event-banners").getPublicUrl(fileName).data.publicUrl;
    }

    // 2. Insert or Update Event
    const eventPayload = {
      title: formData.title,
      slug: resolvedSlug,
      description: formData.description,
      category: formData.category === "custom" ? formData.customCategory : formData.category,
      start_date: startDate.toISOString(),
      end_date: endDate.toISOString(),
      venue_details: {
        name: formData.isVirtual ? "Virtual" : formData.venue_name,
        address: formData.isVirtual ? "Online" : formData.venue_address,
        latitude: formData.isVirtual ? null : formData.latitude,
        longitude: formData.isVirtual ? null : formData.longitude,
      },
      virtual_details: formData.isVirtual
        ? { platform: "Online", link: formData.meeting_link, password: formData.meeting_password }
        : (event?.virtual_details ?? {}),
      max_attendees: formData.max_attendees ? parseInt(formData.max_attendees) : null,
      requires_approval: formData.requires_approval,
      enable_waitlist: formData.enable_waitlist,
      ticket_types: formData.ticketTypes,
      featured_image: featured_image_url,
      absorb_fees: formData.absorb_fees,
      status: asDraft ? "draft" : !event?.status || event.status === "draft" ? "published" : event.status,
      show_ticket_volume: formData.show_ticket_volume,
      allow_flexpay: formData.allow_flexpay,
      order_min: orderMin,
      order_max: orderMax,
      registration_fields: normalizedFields,
      custom_message: formData.custom_message || null,
    };

    if (isAdminMode) {
      // ── Admin path: use service-role API route to bypass RLS ──────────────
      const res = await fetch("/api/admin/events/upsert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event?.id ?? undefined,
          payload: eventPayload,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Admin save failed");
    } else if (event?.id) {
      // ── Organiser update path ─────────────────────────────────────────────
      const { error: updateError } = await supabase
        .from("events")
        .update(eventPayload)
        .eq("id", event.id);

      if (updateError) throw new Error(updateError.message);
    } else {
      // ── Organiser insert path ─────────────────────────────────────────────
      const insert = (slug: string) =>
        supabase.from("events").insert({ ...eventPayload, slug, organizer_id: user.id }).select("id").single();
      let { data: created, error: insertError } = await insert(resolvedSlug);
      if (insertError?.code === "23505") {
        // Another event already uses this link.
        ({ data: created, error: insertError } = await insert(`${resolvedSlug}-${Math.random().toString(36).slice(2, 6)}`));
      }

      if (insertError) throw new Error(insertError.message);

      if (websiteTemplate && created) {
        destination = `/organizer/events/${created.id}/website?template=${websiteTemplate}`;
        // The event is already saved. If this fails, the editor opens on the same template unsaved.
        await fetch("/api/organizer/sites", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ event_id: created.id, action: "save", content: applyTemplate(websiteTemplate, { description: formData.description }) }),
        }).catch((err) => console.error("Website draft save failed:", err));
      }
    }

    router.push(destination);
    router.refresh();
  } catch (err: unknown) {
    console.error(err);
    setError((err as Error).message || "An error occurred");
    setLoading(false);
  }
};

  const steps = useMemo<WizardStep[]>(() => [
    // Step 1: Basic Details
    {
      key: "basics",
      title: "Basic Details",
      subtitle: "Let's start with the name and description.",
      validate: () => {
        if (!formData.title.trim()) return "Add an event title.";
        if (!toSlug(formData.slug || formData.title)) return "The title needs at least one letter or number.";
        if (formData.category === "custom" && !formData.customCategory.trim()) return "Name your custom category.";
        return null;
      },
      render: () => (
        <div className="space-y-4">
          {!event?.id &&
            (flyerSkipped ? (
              <button
                type="button"
                onClick={() => setFlyerSkipped(false)}
                className="min-h-11 text-sm font-bold text-flame-600 underline dark:text-flame-400"
              >
                Fill in from a flyer instead
              </button>
            ) : (
              <FlyerImport onApply={applyFlyer} onSkip={() => setFlyerSkipped(true)} />
            ))}
          <div>
            <label className="text-sm font-bold text-zinc-800 dark:text-zinc-200">Event Title</label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => {
                const newTitle = e.target.value;
                updateForm("title", newTitle);
                // Auto-generate slug from title unless the organiser already
                // customised it manually.
                if (!slugManuallySet) {
                  updateForm("slug", toSlug(newTitle));
                }
              }}
              placeholder="E.g., Lagos Tech Summit 2026"
              className="w-full mt-1 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-600 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white placeholder:text-zinc-500 dark:placeholder:text-zinc-400 outline-none"
            />
          </div>
          <div>
            <label className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
              URL Slug <span className="text-zinc-400 font-normal">(auto-generated — edit to customise)</span>
            </label>
            <input
              type="text"
              value={formData.slug}
              onChange={(e) => {
                // Keep a trailing hyphen while typing; it is trimmed on blur.
                updateForm("slug", e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, ""));
                setSlugManuallySet(true);
              }}
              onBlur={() => updateForm("slug", toSlug(formData.slug))}
              autoCapitalize="none"
              placeholder="lagos-tech-summit-2026"
              className="w-full mt-1 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-600 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 font-mono text-sm text-zinc-900 dark:text-white placeholder:text-zinc-500 dark:placeholder:text-zinc-400 outline-none"
            />
            {formData.slug && (
              <p className="mt-1 text-[11px] text-zinc-500 font-mono">
                Preview: <span className="text-flame-500">/events/{formData.slug}</span>
              </p>
            )}
          </div>
          <div>
            <label className="text-sm font-bold text-zinc-800 dark:text-zinc-200">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) => updateForm("description", e.target.value)}
              placeholder="Describe your event..."
              className="w-full mt-1 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-600 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white placeholder:text-zinc-500 dark:placeholder:text-zinc-400 outline-none min-h-[120px]"
            />
          </div>
          <div>
            <label className="text-sm font-bold text-zinc-800 dark:text-zinc-300">Event Category</label>
            <select
              value={formData.category}
              onChange={(e) => updateForm("category", e.target.value)}
              title="Event Category"
              aria-label="Event Category"
              className="w-full mt-1 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 outline-none text-zinc-900 dark:text-white cursor-pointer font-medium"
            >
              {DEFAULT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white font-medium">{cat}</option>
              ))}
              <option value="custom" className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white font-bold">+ Create Custom Category...</option>
            </select>
          </div>
          {formData.category === "custom" && (
            <div className="animate-in fade-in slide-in-from-top-2">
              <label className="text-sm font-bold text-zinc-800 dark:text-zinc-300">Custom Category Name</label>
              <input
                type="text"
                value={formData.customCategory}
                onChange={(e) => updateForm("customCategory", e.target.value)}
                placeholder="E.g., Art Exhibition, Gaming Tournament, Tech Meetup"
                className="w-full mt-1 bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
              />
            </div>
          )}
        </div>
      ),
    },
    // Step 2: Date & Location
    {
      key: "date-location",
      title: "Date & Location",
      subtitle: "When and where is it happening?",
      validate: () => {
        if (!formData.start_date) return "Choose a start date and time.";
        if (!formData.end_date) return "Choose an end date and time.";
        if (new Date(formData.end_date) <= new Date(formData.start_date)) return "The end must be after the start.";
        if (!formData.isVirtual && !formData.venue_name.trim()) return "Add a venue name, or mark this as virtual.";
        return null;
      },
      render: () => (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="start_date" className="text-sm font-bold text-zinc-800 dark:text-zinc-300 flex items-center gap-2"><Calendar className="w-4 h-4"/> Start Date & Time</label>
              <input
                id="start_date"
                title="Start Date & Time"
                placeholder="Start date and time"
                type="datetime-local"
                value={formData.start_date}
                onChange={(e) => updateForm("start_date", e.target.value)}
                className="w-full mt-1 bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
              />
            </div>
            <div>
              <label htmlFor="end_date" className="text-sm font-bold text-zinc-800 dark:text-zinc-300 flex items-center gap-2"><Calendar className="w-4 h-4"/> End Date & Time</label>
              <input
                id="end_date"
                title="End Date & Time"
                placeholder="End date and time"
                type="datetime-local"
                value={formData.end_date}
                onChange={(e) => updateForm("end_date", e.target.value)}
                className="w-full mt-1 bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-200 dark:border-white/10">
            <label className="flex items-center gap-2 text-sm font-bold text-zinc-800 dark:text-zinc-300 mb-4 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isVirtual}
                onChange={(e) => updateForm("isVirtual", e.target.checked)}
                className="w-4 h-4 rounded border-zinc-300 dark:border-white/10 bg-white dark:bg-white/5 text-flame-600 dark:text-flame-500 focus:ring-flame-600 dark:focus:ring-flame-500 focus:ring-offset-0"
              />
              This is a virtual event
            </label>

            {!formData.isVirtual && (
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-bold text-zinc-800 dark:text-zinc-300 flex items-center gap-2"><MapPin className="w-4 h-4"/> Venue Name</label>
                  <input
                    type="text"
                    value={formData.venue_name}
                    onChange={(e) => updateForm("venue_name", e.target.value)}
                    placeholder="E.g., Eko Convention Center"
                    className="w-full mt-1 bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-sm font-bold text-zinc-800 dark:text-zinc-300">Venue Address</label>
                  <input
                    type="text"
                    value={formData.venue_address}
                    onChange={(e) => updateForm("venue_address", e.target.value)}
                    placeholder="Full address"
                    className="w-full mt-1 bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                  />
                </div>
                <div className="pt-2">
                  <LocationPickerMap
                    lat={formData.latitude}
                    lng={formData.longitude}
                    onChange={(lat, lng, address) => {
                      updateForm("latitude", lat);
                      updateForm("longitude", lng);
                      updateForm("venue_address", address);
                    }}
                  />
                </div>
              </div>
            )}

            {formData.isVirtual && (
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-bold text-zinc-800 dark:text-zinc-300">Meeting Link</label>
                  <input
                    type="url"
                    value={formData.meeting_link}
                    onChange={(e) => updateForm("meeting_link", e.target.value)}
                    placeholder="https://zoom.us/j/123456789"
                    className="w-full mt-1 bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                  />
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Shared with approved attendees only — never shown publicly.
                  </p>
                </div>
                <div>
                  <label className="text-sm font-bold text-zinc-800 dark:text-zinc-300">Meeting Passcode <span className="text-zinc-400 font-normal">(optional)</span></label>
                  <input
                    type="text"
                    value={formData.meeting_password}
                    onChange={(e) => updateForm("meeting_password", e.target.value)}
                    placeholder="E.g., 0427"
                    className="w-full mt-1 bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Approval & Registration */}
          <div className="pt-4 border-t border-zinc-200 dark:border-white/10 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Approval & Registration</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                These options apply to free events. For paid events, tickets are confirmed on payment.
              </p>
            </div>
            <label className="flex items-start gap-3 text-sm font-bold text-zinc-800 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.requires_approval}
                onChange={(e) => updateForm("requires_approval", e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-zinc-300 dark:border-white/10 bg-white dark:bg-white/5 text-flame-600 dark:text-flame-500 focus:ring-flame-600 dark:focus:ring-flame-500 focus:ring-offset-0 cursor-pointer"
              />
              <div>
                <span className="block">Require my approval before letting attendees in</span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 font-normal block mt-0.5">
                  Registrants stay pending until you approve them. Approved attendees receive their ticket{formData.isVirtual ? " and meeting link" : ""}.
                </span>
              </div>
            </label>
            <label className="flex items-start gap-3 text-sm font-bold text-zinc-800 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.enable_waitlist}
                onChange={(e) => updateForm("enable_waitlist", e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-zinc-300 dark:border-white/10 bg-white dark:bg-white/5 text-flame-600 dark:text-flame-500 focus:ring-flame-600 dark:focus:ring-flame-500 focus:ring-offset-0 cursor-pointer"
              />
              <div>
                <span className="block">Enable waitlist when capacity is full</span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 font-normal block mt-0.5">
                  When the event is at capacity, new registrants join a waitlist and are notified if a spot opens.
                </span>
              </div>
            </label>
          </div>
        </div>
      ),
    },
    // Step 3: Media
    {
      key: "media",
      title: "Event Image",
      subtitle: "Upload a high-quality banner for your event.",
      render: () => (
        <div className="border-2 border-dashed border-zinc-300 dark:border-white/10 rounded-2xl p-8 flex flex-col items-center justify-center text-center relative overflow-hidden group hover:border-flame-500/50 transition-colors h-56 sm:h-64 bg-white/50 dark:bg-transparent">
          {formData.imagePreview ? (
            <>
              <Image src={formData.imagePreview} alt="Preview" fill className="object-cover opacity-50 pointer-events-none" />
              <div className="relative z-10 bg-black/60 backdrop-blur-sm p-4 rounded-xl pointer-events-none">
                <p className="font-bold text-white">Image selected</p>
                <p className="text-xs text-zinc-400">Click to change</p>
              </div>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-full bg-flame-50 dark:bg-white/5 flex items-center justify-center mb-4 group-hover:bg-flame-100 dark:group-hover:bg-flame-500/20 text-flame-600 dark:text-white group-hover:text-flame-700 dark:group-hover:text-flame-400 transition-colors">
                <ImageIcon className="w-8 h-8" />
              </div>
              <p className="font-bold text-zinc-900 dark:text-white">Click to upload image</p>
              <p className="text-sm text-zinc-500 dark:text-zinc-500">PNG, JPG, WEBP up to 5MB</p>
            </>
          )}
          <input
            type="file"
            id="event_banner"
            title="Upload Event Banner"
            aria-label="Upload Event Banner"
            placeholder="Choose banner image"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageChange}
            className="absolute inset-0 z-20 w-full h-full opacity-0 cursor-pointer"
          />
        </div>
      ),
    },
    // Step 4: Tickets
    {
      key: "tickets",
      title: "Tickets",
      subtitle: "Create your ticket tiers and pricing.",
      validate: () => {
        const names = formData.ticketTypes.map((t) => t.name.trim().toLowerCase());
        if (names.some((n) => !n)) return "Give every ticket tier a name.";
        // Tickets are matched to tiers by name, so duplicates would share stock.
        if (new Set(names).size !== names.length) return "Each ticket tier needs a different name.";
        for (const t of formData.ticketTypes) {
          if (!(t.price >= 0) || (t.early_bird_price ?? 0) < 0) return `Check the price for "${t.name}".`;
          if (t.early_bird_price != null && t.early_bird_price > t.price) return `The early bird price for "${t.name}" is higher than its normal price.`;
        }
        return null;
      },
      render: () => (
        <div className="space-y-6">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={addTicketType}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-flame-50 dark:bg-white/5 hover:bg-flame-100 dark:hover:bg-white/10 text-flame-700 dark:text-white text-sm font-bold transition-colors"
            >
              <Plus className="w-4 h-4" /> Add Tier
            </button>
          </div>

          <div className="space-y-4 md:max-h-[60dvh] md:overflow-y-auto md:pr-2 custom-scrollbar">
            {formData.ticketTypes.map((ticket, idx) => (
              <div key={idx} className="p-4 rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/5 space-y-4 relative">
                {idx > 0 && (
                  <button
                    type="button"
                    title="Remove ticket tier"
                    aria-label="Remove ticket tier"
                    onClick={() => {
                      const newTickets = formData.ticketTypes.filter((_, i) => i !== idx);
                      setFormData(prev => ({ ...prev, ticketTypes: newTickets }));
                    }}
                    className="absolute top-1 right-1 z-10 grid h-11 w-11 place-items-center text-zinc-500 hover:text-flame-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Tier Name</label>
                    <input
                      type="text"
                      value={ticket.name}
                      onChange={(e) => updateTicketType(idx, "name", e.target.value)}
                      placeholder="VIP"
                      className="w-full mt-1 bg-transparent border-b border-zinc-300 dark:border-white/10 py-2 focus:border-flame-600 dark:focus:border-flame-500 outline-none text-zinc-900 dark:text-white text-lg font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Price (₦)</label>
                    <input
                      type="number" inputMode="decimal"
                      value={ticket.price}
                      onChange={(e) => updateTicketType(idx, "price", parseFloat(e.target.value) || 0)}
                      placeholder="0 for Free"
                      className="w-full mt-1 bg-transparent border-b border-zinc-300 dark:border-white/10 py-2 focus:border-flame-600 dark:focus:border-flame-500 outline-none text-zinc-900 dark:text-white text-lg font-bold"
                    />
                    <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mt-2">Early Bird Price (₦) (optional)</label>
                    <input
                      type="number" inputMode="decimal"
                      value={ticket.early_bird_price ?? ''}
                      onChange={(e) => updateTicketType(idx, "early_bird_price", e.target.value ? parseFloat(e.target.value) : null)}
                      placeholder="Leave blank if none"
                      className="w-full mt-1 bg-transparent border-b border-zinc-300 dark:border-white/10 py-2 focus:border-flame-600 dark:focus:border-flame-500 outline-none text-zinc-900 dark:text-white text-lg font-bold"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Description</label>
                  <input
                    type="text"
                    value={ticket.description}
                    onChange={(e) => updateTicketType(idx, "description", e.target.value)}
                    placeholder="What's included?"
                    className="w-full mt-1 bg-white dark:bg-black/20 border border-zinc-300 dark:border-white/10 rounded-lg px-3 py-2 text-sm focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Tier Capacity (Optional)</label>
                    <input
                      type="number" inputMode="decimal"
                      value={ticket.capacity ?? ""}
                      onChange={(e) => updateTicketType(idx, "capacity", e.target.value ? parseInt(e.target.value) : undefined)}
                      placeholder="Unlimited"
                      className="w-full mt-1 bg-white dark:bg-black/20 border border-zinc-300 dark:border-white/10 rounded-lg px-3 py-2 text-sm focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Early Bird Capacity (Optional)</label>
                    <input
                      type="number" inputMode="decimal"
                      value={ticket.early_bird_capacity ?? ""}
                      onChange={(e) => updateTicketType(idx, "early_bird_capacity", e.target.value ? parseInt(e.target.value) : undefined)}
                      placeholder="Unlimited"
                      className="w-full mt-1 bg-white dark:bg-black/20 border border-zinc-300 dark:border-white/10 rounded-lg px-3 py-2 text-sm focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Early Bird Sales End (Optional)</label>
                    <input
                      type="datetime-local"
                      value={toLocalInput(ticket.early_bird_until)}
                      onChange={(e) => updateTicketType(idx, "early_bird_until", e.target.value ? new Date(e.target.value).toISOString() : undefined)}
                      className="w-full mt-1 bg-white dark:bg-black/20 border border-zinc-300 dark:border-white/10 rounded-lg px-3 py-2 text-sm focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none font-medium"
                    />
                  </div>
                </div>

                {/* ── FlexPay configuration (per tier) ───────────────────── */}
                <div className="pt-4 mt-1 border-t border-zinc-200 dark:border-white/10">
                  <div className="flex items-center gap-2 mb-3">
                    <CreditCard className="w-4 h-4" style={{ color: "#FF3D1F" }} />
                    <span className="text-xs font-bold uppercase tracking-wide text-zinc-700 dark:text-zinc-300">
                      FlexPay
                    </span>
                  </div>

                  {formData.allow_flexpay ? (
                    <>
                      <label className="flex items-start gap-2.5 text-sm font-bold text-zinc-800 dark:text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ticket.flexpay_enabled ?? true}
                          onChange={(e) => updateTicketType(idx, "flexpay_enabled", e.target.checked)}
                          className="w-4 h-4 mt-0.5 rounded border-zinc-300 dark:border-white/10 bg-white dark:bg-white/5 text-flame-600 dark:text-flame-500 focus:ring-flame-600 dark:focus:ring-flame-500 focus:ring-offset-0 cursor-pointer"
                        />
                        <span className="block">Allow Asikko FlexPay for this ticket type</span>
                      </label>

                      {(ticket.flexpay_enabled ?? true) && (
                        <div className="mt-3 pl-6">
                          <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">FlexPay Allocation (Optional)</label>
                          <input
                            type="number" inputMode="decimal"
                            min={0}
                            step={1}
                            value={ticket.flexpay_allocation ?? ""}
                            onChange={(e) =>
                              updateTicketType(
                                idx,
                                "flexpay_allocation",
                                e.target.value === "" ? null : parseInt(e.target.value)
                              )
                            }
                            placeholder="No limit"
                            className="w-full mt-1 bg-white dark:bg-black/20 border border-zinc-300 dark:border-white/10 rounded-lg px-3 py-2 text-sm focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                          />
                          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                            Maximum tickets in this tier that can be bought with FlexPay. Leave blank for no limit.
                          </p>
                          {event?.id && ticket.name && Object.prototype.hasOwnProperty.call(usedByTier, ticket.name) && usedByTier[ticket.name] > 0 && (
                            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                              {usedByTier[ticket.name]} FlexPay slot{usedByTier[ticket.name] === 1 ? "" : "s"} already in use — can&apos;t go below this.
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      FlexPay is turned off for this event.
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ),
    },
    // Step 5: Capacity & Payment — split out of Tickets so the tier list isn't a
    // cramped scrollbox with these settings hidden below the fold (issue #10).
    {
      key: "ticket-settings",
      title: "Capacity & Payment",
      subtitle: "Set total capacity and how fees & FlexPay work for this event.",
      render: () => (
        <div className="space-y-6">
          <div>
            <label className="text-sm font-bold text-zinc-800 dark:text-zinc-300">Total Event Capacity (Optional)</label>
            <input
              type="number" inputMode="decimal"
              value={formData.max_attendees}
              onChange={(e) => updateForm("max_attendees", e.target.value)}
              placeholder="Leave blank for unlimited"
              className="w-full mt-1 bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
            />
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              The overall cap across all ticket tiers. Leave blank for unlimited.
            </p>
          </div>

          <div className="space-y-4 border-t border-zinc-200 pt-4 dark:border-white/10">
            {(
              [
                ["absorb_fees", "I'll cover the service fee", "Buyers pay only the ticket price. The platform and payment fees come out of your earnings."],
                ["allow_flexpay", "Allow Asikko FlexPay", "Buyers can reserve paid tickets with 30% and pay the rest before the event starts."],
              ] as const
            ).map(([key, label, hint]) => (
              <label key={key} className="flex cursor-pointer items-start gap-3 text-sm font-bold text-zinc-800 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={formData[key]}
                  onChange={(e) => updateForm(key, e.target.checked)}
                  className="mt-0.5 h-5 w-5 cursor-pointer rounded border-zinc-300 text-flame-600"
                />
                <span>
                  {label}
                  <span className="mt-0.5 block text-xs font-normal text-zinc-500 dark:text-zinc-400">{hint}</span>
                </span>
              </label>
            ))}
          </div>

<div className="pt-4 border-t border-zinc-200 dark:border-white/10">
              <label className="flex items-start gap-3 text-sm font-bold text-zinc-800 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.show_ticket_volume}
                  onChange={(e) => updateForm("show_ticket_volume", e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-zinc-300 dark:border-white/10 bg-white dark:bg-white/5 text-flame-600 dark:text-flame-500 focus:ring-flame-600 dark:focus:ring-flame-500 focus:ring-offset-0 cursor-pointer"
                />
                <div>
                  <span className="block">Show Ticket Volume Publicly</span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 font-normal block mt-0.5">
                    If checked, the remaining number of tickets for limited tiers will be displayed to buyers (e.g. "Only 5 left").
                  </span>
                </div>
              </label>
            </div>
            <div className="pt-4 border-t border-zinc-200 dark:border-white/10">
              <label className="font-bold text-zinc-900 dark:text-white mb-3">Organizer Message in Ticket Emails</label>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-2">
                Optional custom message that will appear in ticket delivery emails instead of the default ASikko messaging. Leave blank to use default.
              </p>
              <textarea
                value={formData.custom_message || ""}
                onChange={(e) => updateForm("custom_message", e.target.value)}
                placeholder="Enter your custom message here (optional)..."
                className="w-full mt-1 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-600 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none min-h-[120px]"
              />
</div>
        </div>
    ),
    },
    // Step 6: Registration & Order Limits — configure per-order ticket bounds
    // and the custom registration questions collected per ticket at checkout.
    {
      key: "registration",
      title: "Registration & Order Limits",
      subtitle: "Control how many tickets per order and what you ask attendees.",
      render: () => (
        <div className="space-y-8">
          {/* Order limits */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Ticket className="w-4 h-4 text-flame-600 dark:text-flame-500" />
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Tickets Per Order</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Minimum per order</label>
                <input
                  type="number" inputMode="decimal"
                  min={1}
                  step={1}
                  value={formData.order_min}
                  onChange={(e) => updateForm("order_min", e.target.value)}
                  placeholder="1"
                  className="w-full mt-1 bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Maximum per order</label>
                <input
                  type="number" inputMode="decimal"
                  min={1}
                  step={1}
                  value={formData.order_max}
                  onChange={(e) => updateForm("order_max", e.target.value)}
                  placeholder="10"
                  className="w-full mt-1 bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                />
              </div>
            </div>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Buyers must purchase between these many tickets in a single order.
            </p>
          </div>

          {/* Registration fields */}
          <div className="pt-4 border-t border-zinc-200 dark:border-white/10">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-flame-600 dark:text-flame-500" />
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Registration Questions</h3>
              </div>
              <button
                type="button"
                onClick={addRegistrationField}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-flame-50 dark:bg-white/5 hover:bg-flame-100 dark:hover:bg-white/10 text-flame-700 dark:text-white text-sm font-bold transition-colors"
              >
                <Plus className="w-4 h-4" /> Add Field
              </button>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
              These questions are asked for each ticket during checkout (e.g. T-shirt size, dietary needs).
            </p>

            {formData.registration_fields.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400 italic">
                No custom questions yet. We always collect attendee name and email.
              </p>
            ) : (
              <div className="space-y-4">
                {formData.registration_fields.map((field, idx) => (
                  <div key={idx} className="p-4 rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/5 space-y-3 relative">
                    <button
                      type="button"
                      title="Remove field"
                      aria-label="Remove field"
                      onClick={() => removeRegistrationField(idx)}
                      className="absolute top-1 right-1 z-10 grid h-11 w-11 place-items-center text-zinc-500 hover:text-flame-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pr-8">
                      <div>
                        <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Question Label</label>
                        <input
                          type="text"
                          value={field.label}
                          onChange={(e) => updateRegistrationField(idx, "label", e.target.value)}
                          placeholder="E.g., T-shirt size"
                          className="w-full mt-1 bg-white dark:bg-black/20 border border-zinc-300 dark:border-white/10 rounded-lg px-3 py-2 text-sm focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Type</label>
                        <select
                          title="Field type"
                          aria-label="Field type"
                          value={field.type}
                          onChange={(e) => updateRegistrationField(idx, "type", e.target.value as RegistrationField["type"])}
                          className="w-full mt-1 bg-white dark:bg-black/20 border border-zinc-300 dark:border-white/10 rounded-lg px-3 py-2 text-sm focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none capitalize"
                        >
                          {REG_FIELD_TYPES.map((t) => (
                            <option key={t} value={t} className="capitalize">{t}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {field.type === "select" && (
                      <div>
                        <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Options (comma-separated)</label>
                        <input
                          type="text"
                          value={(field.options || []).join(",")}
                          onChange={(e) =>
                            updateRegistrationField(
                              idx,
                              "options",
                              // Trimmed on save, so commas and spaces can be typed.
                              e.target.value.split(",")
                            )
                          }
                          placeholder="Small, Medium, Large"
                          className="w-full mt-1 bg-white dark:bg-black/20 border border-zinc-300 dark:border-white/10 rounded-lg px-3 py-2 text-sm focus:border-flame-600 dark:focus:border-flame-500 text-zinc-900 dark:text-white outline-none"
                        />
                      </div>
                    )}

                    <label className="flex items-center gap-2 text-sm font-bold text-zinc-800 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) => updateRegistrationField(idx, "required", e.target.checked)}
                        className="w-4 h-4 rounded border-zinc-300 dark:border-white/10 bg-white dark:bg-white/5 text-flame-600 dark:text-flame-500 focus:ring-flame-600 dark:focus:ring-flame-500 focus:ring-offset-0 cursor-pointer"
                      />
                      Required
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ),
    },
    ...(sitePrice !== undefined && !event?.id && !isAdminMode
      ? [
          {
            key: "website",
            title: "Website",
            subtitle: "Give this event its own website, if you want one.",
            render: () => <WebsiteStep value={websiteTemplate} onChange={setWebsiteTemplate} price={sitePrice} />,
          },
        ]
      : []),
    // Last step: Review
    {
      key: "review",
      title: "Review & Publish",
      subtitle: "Check your details before making it live.",
      render: () => (
        <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-black/20 p-4 sm:p-6 space-y-6">
          <div>
            <h3 className="text-xl font-bold text-zinc-900 dark:text-white">{formData.title || "Untitled Event"}</h3>
            <p className="text-sm text-flame-600 dark:text-flame-400 mt-2 flex items-center gap-2">
              <span className="font-bold text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded bg-flame-100 dark:bg-flame-500/10 text-flame-700 dark:text-flame-300 border border-flame-200 dark:border-flame-500/20">
                Category: {formData.category === "custom" ? formData.customCategory || "Custom Category" : formData.category}
              </span>
            </p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-3 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-flame-600 dark:text-flame-500"/>
              {formData.start_date ? new Date(formData.start_date).toLocaleString() : "No date set"}
            </p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-flame-600 dark:text-flame-500"/>
              {formData.isVirtual ? "Virtual Event" : formData.venue_name || "No venue set"}
            </p>
          </div>

          <div className="pt-4 border-t border-zinc-200 dark:border-white/10">
            <p className="font-bold text-zinc-900 dark:text-white mb-3 flex items-center gap-2"><Ticket className="w-4 h-4"/> Ticket Tiers</p>
            <div className="space-y-2">
              {formData.ticketTypes.map((t, i) => {
                const capacityText = t.capacity ? ` (Cap: ${t.capacity})` : "";
                const ebText = t.early_bird_until ? ` (Early Bird Ends: ${new Date(t.early_bird_until).toLocaleDateString()})` : "";
                return (
                  <div key={i} className="flex justify-between items-center text-sm p-3 rounded border border-zinc-200 dark:border-transparent bg-white dark:bg-white/5">
                    <div>
                      <span className="font-medium text-zinc-900 dark:text-white">{t.name || "Unnamed Tier"}</span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400 block mt-0.5">{t.description || "No description"} {capacityText}{ebText}</span>
                    </div>
                    <span className="font-bold text-flame-600 dark:text-flame-400">
                      {t.price > 0 ? `₦${t.price.toLocaleString()}` : "Free"}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 p-3 rounded-xl bg-white dark:bg-white/5 border border-zinc-200 dark:border-white/10 text-xs">
              <span className="font-bold text-zinc-900 dark:text-white block mb-1">Fee Handling</span>
              {formData.absorb_fees ? (
                <span className="text-bamboo-600 dark:text-bamboo-400">Absorbing platform fees. Buyers will pay only the face ticket price.</span>
              ) : (
                <span className="text-flame-600 dark:text-flame-400">Buyers pay the platform and payment fees on top of the ticket price.</span>
              )}
              <span className="mt-2 block text-zinc-600 dark:text-zinc-400">You can request your money when the event ends. It reaches your bank within 24 hours.</span>
            </div>

            <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-white/10">
              <label className="flex items-start gap-3 text-sm font-bold text-zinc-800 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.show_ticket_volume}
                  onChange={(e) => updateForm("show_ticket_volume", e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-zinc-300 dark:border-white/10 bg-white dark:bg-white/5 text-flame-600 dark:text-flame-500 focus:ring-flame-600 dark:focus:ring-flame-500 focus:ring-offset-0 cursor-pointer"
                />
                <div>
                  <span className="block">Show Ticket Volume Publicly</span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 font-normal block mt-0.5">
                    If checked, the remaining number of tickets for limited tiers will be displayed to buyers (e.g. &quot;Only 5 left&quot;).
                  </span>
                </div>
              </label>
            </div>
          </div>
        </div>
      ),
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [formData, slugManuallySet, usedByTier, flyerSkipped, websiteTemplate, sitePrice]);

  return (
    <div className="max-w-3xl mx-auto mt-8">
      <div className="glass-card p-4 sm:p-8 min-h-[400px]">
        <Wizard
          steps={steps}
          onComplete={() => handleSubmit()}
          submitting={loading}
          externalError={error}
          submitLabel={!event?.status || event.status === "draft" ? "Publish Event" : "Save Changes"}
          secondaryAction={
            !event?.status || event.status === "draft"
              ? { label: "Save as draft", onClick: () => handleSubmit(true) }
              : undefined
          }
          nextLabel="Next"
        />
      </div>
    </div>
  );
}
