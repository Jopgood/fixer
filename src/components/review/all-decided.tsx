import { useReviewPhotos } from "@/hooks/use-review-photos";
import { undecidedIn } from "@/lib/review";

export function AllDecided() {
  const { counts } = useReviewPhotos();
  return undecidedIn(counts) === 0 && <span className="text-primary">All decided</span>;
}
