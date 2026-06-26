import { PageHeaderSkeleton, CardGridSkeleton } from "@/components/ui/skeletons";
export default function Loading() {
  return (<div><PageHeaderSkeleton /><CardGridSkeleton count={6} /></div>);
}
