import { ReviewFinished } from "@/components/review/review-finished";
import { ReviewFootnote } from "@/components/review/review-footnote";
import { SimilarBar } from "@/components/review/similar-bar";
import { SimilarGroup } from "@/components/review/similar-group";
import { SimilarHeader } from "@/components/review/similar-header";
import { SimilarLoading } from "@/components/review/similar-loading";
import { SimilarStrip } from "@/components/review/similar-strip";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useSimilarGroups } from "@/hooks/use-similar-groups";
import type { ReviewBatch } from "@/lib/review";

/** Photos that look alike side by side, a group at a time, to choose the best of each. */
export function ReviewSimilar({ batch }: { batch: ReviewBatch }) {
  const { deciding, group, sharpest, isError, retry } = useSimilarGroups();

  if (!deciding) return <ReviewFinished batch={batch} />;
  if (isError) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Similar photos couldn't be found</EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={retry}>
            Try again
          </Button>
        </EmptyContent>
      </Empty>
    );
  }
  if (!group) return <SimilarLoading />;

  return (
    <>
      <SimilarHeader />
      <SimilarGroup key={group.photos[0]?.id} photos={group.photos} sharpest={sharpest} />
      <SimilarBar />
      <div className="flex-none pt-3">
        <SimilarStrip />
      </div>
      <footer className="flex-none px-5 pt-1 pb-3">
        <ReviewFootnote />
      </footer>
    </>
  );
}
