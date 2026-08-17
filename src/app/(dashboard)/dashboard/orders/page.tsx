import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Receipt } from "lucide-react";
import OfflineOrdersHydrator, {
  type OrderRow,
} from "@/components/dashboard/orders/OfflineOrdersHydrator";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/dashboard/orders");
  }

  // RLS limits this to the purchaser's own orders, but we scope explicitly too.
  const { data: orders, error } = await supabase
    .from("orders")
    .select(
      `
      id,
      order_number,
      status,
      total,
      quantity,
      payment_plan_id,
      created_at,
      events:event_id (
        id,
        title,
        start_date,
        featured_image
      )
    `
    )
    .eq("purchaser_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching orders:", error);
  }

  const items: OrderRow[] = (orders ?? []).map((o) => {
    const event = Array.isArray(o.events) ? o.events[0] ?? null : o.events ?? null;
    return {
      id: o.id,
      order_number: o.order_number,
      status: o.status,
      total: o.total,
      quantity: o.quantity,
      payment_plan_id: o.payment_plan_id,
      created_at: o.created_at,
      event,
    };
  });

  const initialRecord = { id: `orders:${user.id}`, items };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-12 h-12 rounded-xl bg-indigo-600/10 flex items-center justify-center">
          <Receipt className="w-6 h-6 text-indigo-500" />
        </div>
        <div>
          <h1 className="text-3xl font-bold font-heading">My Orders</h1>
          <p className="text-zinc-400">Your purchase history and receipts.</p>
        </div>
      </div>

      {/* Thin client layer: hydrates last-synced orders from IndexedDB and
          revalidates. Read-only when offline (creating an order needs the
          payment gateway), surfaced via a clear offline notice. */}
      <OfflineOrdersHydrator userId={user.id} initialRecord={initialRecord} />
    </div>
  );
}
