import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";

export function ReviewFootnote() {
  return (
    <p className="text-muted-foreground">
      Removed photos go to{" "}
      <Button variant="link" size="sm" className="h-auto p-0" asChild>
        <Link to="/deleted">Recently Deleted</Link>
      </Button>
      . Stop whenever you like: Fixer picks up where you left off.
    </p>
  );
}
