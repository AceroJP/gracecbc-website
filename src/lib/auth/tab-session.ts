/**
 * Tab-scoped session management.
 *
 * Browsers share cookies across all tabs. When a user closes an admin tab while leaving
 * other tabs or windows open, standard cookies persist.
 *
 * `sessionStorage` is strictly scoped to the tab's lifetime:
 * - Persists through internal navigations and page reloads (F5).
 * - Destroyed immediately when the tab is closed.
 *
 * Together with a BroadcastChannel, tabs synchronize active session status:
 * 1. An open admin tab responds to "PING_ADMIN_SESSION" with "PONG_ADMIN_SESSION".
 * 2. When a new tab accesses the admin workspace without local `sessionStorage` active,
 *    it pings other tabs. If no other admin tab is open (e.g. the previous tab was closed),
 *    it recognizes that the admin session ended and signs out.
 * 3. When an explicit sign-out occurs, "ADMIN_SIGNED_OUT" is broadcast to terminate all open admin tabs.
 */

export const ADMIN_TAB_STORAGE_KEY = "gcbc_admin_tab_active";
export const ADMIN_CHANNEL_NAME = "gcbc_admin_channel";

export type AdminChannelMessage =
  | { type: "PING_ADMIN_SESSION" }
  | { type: "PONG_ADMIN_SESSION" }
  | { type: "ADMIN_SIGNED_OUT" };

export function markAdminTabActive(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(ADMIN_TAB_STORAGE_KEY, "true");
  } catch (e) {
    console.error("Unable to set admin tab session", e);
  }
}

export function clearAdminTabSession(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(ADMIN_TAB_STORAGE_KEY);
  } catch (e) {
    console.error("Unable to clear admin tab session", e);
  }
}

export function isAdminTabActive(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(ADMIN_TAB_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function broadcastAdminSignedOut(): void {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) return;
  try {
    const channel = new BroadcastChannel(ADMIN_CHANNEL_NAME);
    channel.postMessage({ type: "ADMIN_SIGNED_OUT" } satisfies AdminChannelMessage);
    channel.close();
  } catch (e) {
    console.error("Unable to broadcast sign out", e);
  }
}

export function checkOtherAdminTabsActive(timeoutMs = 120): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (!("BroadcastChannel" in window)) {
    return Promise.resolve(isAdminTabActive());
  }

  return new Promise((resolve) => {
    let resolved = false;
    let channel: BroadcastChannel | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      if (channel) {
        channel.removeEventListener("message", handleMessage);
        channel.close();
      }
    };

    const handleMessage = (event: MessageEvent<AdminChannelMessage>) => {
      if (event.data?.type === "PONG_ADMIN_SESSION" && !resolved) {
        resolved = true;
        cleanup();
        resolve(true);
      }
    };

    try {
      channel = new BroadcastChannel(ADMIN_CHANNEL_NAME);
      channel.addEventListener("message", handleMessage);
      channel.postMessage({ type: "PING_ADMIN_SESSION" } satisfies AdminChannelMessage);

      timer = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          cleanup();
          resolve(false);
        }
      }, timeoutMs);
    } catch {
      cleanup();
      resolve(false);
    }
  });
}

export function setupAdminTabChannel(onSignedOut?: () => void): () => void {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) {
    return () => {};
  }

  let channel: BroadcastChannel | null = null;

  try {
    channel = new BroadcastChannel(ADMIN_CHANNEL_NAME);

    const handleMessage = (event: MessageEvent<AdminChannelMessage>) => {
      if (event.data?.type === "PING_ADMIN_SESSION") {
        if (isAdminTabActive()) {
          channel?.postMessage({ type: "PONG_ADMIN_SESSION" } satisfies AdminChannelMessage);
        }
      } else if (event.data?.type === "ADMIN_SIGNED_OUT") {
        clearAdminTabSession();
        onSignedOut?.();
      }
    };

    channel.addEventListener("message", handleMessage);

    return () => {
      if (channel) {
        channel.removeEventListener("message", handleMessage);
        channel.close();
      }
    };
  } catch (e) {
    console.error("Unable to setup admin tab channel", e);
    return () => {};
  }
}
