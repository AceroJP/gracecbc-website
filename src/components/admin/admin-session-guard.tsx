"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { signOutAction } from "@/app/auth/actions";
import {
  isAdminTabActive,
  markAdminTabActive,
  clearAdminTabSession,
  setupAdminTabChannel,
  checkOtherAdminTabsActive,
} from "@/lib/auth/tab-session";
import { LoaderCircle } from "lucide-react";

export function AdminSessionGuard({ children }: { children: ReactNode }) {
  const router = useRouter();

  const [status, setStatus] = useState<"checking" | "authorized" | "terminating">(() => {
    if (typeof window === "undefined") return "checking";
    const hasNoticeSignedIn =
      new URLSearchParams(window.location.search).get("notice") === "signed-in";
    if (isAdminTabActive() || hasNoticeSignedIn) {
      markAdminTabActive();
      return "authorized";
    }
    return "checking";
  });

  useEffect(() => {
    let unmounted = false;

    const cleanupChannel = setupAdminTabChannel(() => {
      clearAdminTabSession();
      router.replace("/login?notice=signed-out");
    });

    if (status === "authorized") {
      markAdminTabActive();
      return cleanupChannel;
    }

    void (async () => {
      const otherActive = await checkOtherAdminTabsActive();
      if (unmounted) return;

      if (otherActive) {
        markAdminTabActive();
        setStatus("authorized");
      } else {
        setStatus("terminating");
        clearAdminTabSession();
        try {
          await signOutAction();
        } catch (error) {
          console.error("Unable to sign out after tab closed", error);
        }
        window.location.replace("/login");
      }
    })();

    return () => {
      unmounted = true;
      cleanupChannel();
    };
  }, [router, status]);

  if (status === "checking" || status === "terminating") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
          <LoaderCircle className="size-6 animate-spin text-brand" />
          <span>Verifying administrator session...</span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
