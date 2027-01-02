import { createTRPCClient, httpBatchLink, routerType } from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "@model-atlas/api/router";

// A production build must not send visitors to their own localhost.
const apiUrl =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? "http://localhost:8787/trpc" : "/trpc");

export const api = createTRPCClient({
  router: routerType<AppRouter>(),
  links: [
    httpBatchLink({
      url: apiUrl,
      transformer: superjson,
    }),
  ],
});
