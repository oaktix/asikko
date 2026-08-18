import { DetailSkeleton } from "@/components/ui/skeletons";
export default function Loading() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#311251] px-6 pt-28 pb-16">
      <DetailSkeleton />
    </div>
  );
}
