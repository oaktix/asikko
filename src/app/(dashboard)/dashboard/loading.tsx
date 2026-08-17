import { PageHeaderSkeleton, StatCardsSkeleton, ListSkeleton } from "@/components/ui/skeletons";
export default function Loading() {
  return (
    <div>
      <PageHeaderSkeleton />
      <StatCardsSkeleton />
      <div className="mt-8"><ListSkeleton rows={5} /></div>
    </div>
  );
}
