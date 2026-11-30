import type { CookieOptions } from "@supabase/ssr";

/**
 * Converts Supabase cookie options to session cookie options.
 *
 * Supabase SSR by default sets `maxAge: 34560000` (400 days), turning auth tokens
 * into persistent cookies stored on disk across browser restarts.
 *
 * By omitting `maxAge` and `expires` (except when `maxAge <= 0` or expired for deletion),
 * the browser treats the cookies as in-memory session cookies that are automatically
 * destroyed when the browser exits.
 */
export function toSessionCookieOptions(options?: CookieOptions): CookieOptions {
  if (!options) return {};

  const isDeletion =
    (options.maxAge !== undefined && options.maxAge <= 0) ||
    (options.expires !== undefined && options.expires.getTime() <= Date.now());

  if (isDeletion) {
    return options;
  }

  const sessionOptions = { ...options };
  delete sessionOptions.maxAge;
  delete sessionOptions.expires;
  return sessionOptions;
}
