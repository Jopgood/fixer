import "@tanstack/react-query";

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: {
      /** Don't toast when this query fails; the component has a fallback. */
      quiet?: boolean;
    };
  }
}
