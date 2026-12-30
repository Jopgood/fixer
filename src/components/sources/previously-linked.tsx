import { LinkIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function PreviouslyLinked() {
  return (
    <Alert>
      <LinkIcon />
      <AlertTitle>Previously linked folder</AlertTitle>
      <AlertDescription>Saved tags and ratings will be restored.</AlertDescription>
    </Alert>
  );
}
