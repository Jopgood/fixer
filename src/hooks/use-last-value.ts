import { useState } from "react";

/** The latest value that wasn't null, so a dialog keeps its text while it fades out. */
export function useLastValue<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}
