import { Fragment } from "react";

import { ReviewListRow } from "@/components/review/review-list-row";
import { ItemGroup, ItemSeparator } from "@/components/ui/item";
import type { Review } from "@/lib/review";

export function ReviewList({ reviews }: { reviews: Review[] }) {
  return (
    <ItemGroup className="min-h-0 flex-1 overflow-y-auto">
      {reviews.map((review) => (
        <Fragment key={review.id}>
          <ReviewListRow review={review} />
          <ItemSeparator />
        </Fragment>
      ))}
    </ItemGroup>
  );
}
