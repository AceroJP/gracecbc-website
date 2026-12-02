"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/ui/dialog";

export function EditEventDialogWrapper({ children }: { children: ReactNode }) {
  const router = useRouter();

  return (
    <Dialog
      defaultOpen
      onOpenChange={(open) => {
        if (!open) {
          router.replace("/admin/events", { scroll: false });
        }
      }}
    >
      {children}
    </Dialog>
  );
}
