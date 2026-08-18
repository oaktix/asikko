import { CardGridSkeleton } from "@/components/ui/skeletons";
import { Skeleton } from "@/components/ui/Skeleton";
export default function Loading() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#311251] px-6 pt-28 pb-16">
      <div className="mx-auto max-w-7xl">
        <Skeleton className="mb-3 h-9 w-56" />
        <Skeleton className="mb-8 h-5 w-80 max-w-full" />
        <CardGridSkeleton count={8} />
      </div>
    </div>
  );
}
