"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { signOutAction } from "@/app/auth/actions";
import {
  isAdminTabActive,
  checkOtherAdminTabsActive,
  clearAdminTabSession,
} from "@/lib/auth/tab-session";
import { LoaderCircle } from "lucide-react";

export function LoginAdminSessionGuard({
  children,
}: {
  children?: ReactNode;
}) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let unmounted = false;

    void (async () => {
      if (isAdminTabActive()) {
        router.replace("/admin/dashboard");
        return;
      }

      const otherActive = await checkOtherAdminTabsActive();
      if (unmounted) return;

      if (otherActive) {
        router.replace("/admin/dashboard");
      } else {
        clearAdminTabSession();
        try {
          await signOutAction();
        } catch (error) {
          console.error("Unable to clear stale session on login page", error);
        }
        setChecking(false);
        router.refresh();
      }
    })();

    return () => {
      unmounted = true;
    };
  }, [router]);

  if (checking) {
    return (
      <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <LoaderCircle className="size-6 animate-spin text-brand" />
        <span>Verifying administrator session...</span>
      </div>
    );
  }

  return <>{children}</>;
}
