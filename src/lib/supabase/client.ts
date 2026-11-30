"use client";

import { createBrowserClient, parse, serialize } from "@supabase/ssr";
import { getSupabasePublicEnv } from "@/lib/env";
import { toSessionCookieOptions } from "@/lib/supabase/cookie-options";
import type { Database } from "@/types/database.types";

export function createClient() {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } =
    getSupabasePublicEnv();

  return createBrowserClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          if (typeof document === "undefined") {
            return [];
          }
          const parsed = parse(document.cookie);
          return Object.keys(parsed).map((name) => ({
            name,
            value: parsed[name] ?? "",
          }));
        },
        setAll(cookiesToSet) {
          if (typeof document === "undefined") {
            return;
          }
          cookiesToSet.forEach(({ name, value, options }) => {
            const sessionOptions = toSessionCookieOptions(options);
            document.cookie = serialize(name, value, sessionOptions);
          });
        },
      },
    },
  );
}
