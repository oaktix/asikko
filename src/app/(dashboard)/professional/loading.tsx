import { PageHeaderSkeleton, ListSkeleton } from "@/components/ui/skeletons";
export default function Loading() {
  return (<div><PageHeaderSkeleton /><ListSkeleton rows={5} /></div>);
}
