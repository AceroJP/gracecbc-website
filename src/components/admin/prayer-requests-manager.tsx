"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Lock, Trash2 } from "lucide-react";
import Swal from "sweetalert2";
import { moderatePrayerRequestAction } from "@/app/admin/prayer-requests/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatRelativeTime, type PrayerRequest } from "@/lib/prayer-requests";
import { cn } from "@/lib/utils";

type TabKey = "pending" | "approved" | "private" | "reported";

export function PrayerRequestsManager({ requests }: { requests: PrayerRequest[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("pending");
  const [busyId, setBusyId] = useState<string | null>(null);

  const pending = requests.filter((r) => r.status === "pending");
  const approved = requests.filter((r) => r.status === "approved" && !r.is_private);
  const privateList = requests.filter((r) => r.is_private && r.status !== "rejected");
  const reported = requests.filter((r) => r.reported_count > 0);

  const tabs: Array<{ key: TabKey; label: string; count: number }> = [
    { key: "pending", label: "Pending", count: pending.length },
    { key: "approved", label: "Approved", count: approved.length },
    { key: "private", label: "Private", count: privateList.length },
    { key: "reported", label: "Reported", count: reported.length },
  ];

  const activeList =
    tab === "pending"
      ? pending
      : tab === "approved"
        ? approved
        : tab === "private"
          ? privateList
          : reported;

  async function moderate(
    request: PrayerRequest,
    operation: "approve" | "make_private" | "delete",
  ) {
    if (operation === "delete") {
      const confirmation = await Swal.fire({
        icon: "warning",
        title: "Delete prayer request?",
        text: "This prayer request will be permanently removed.",
        showCancelButton: true,
        confirmButtonText: "Delete",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#b91c1c",
      });
      if (!confirmation.isConfirmed) return;
    }

    setBusyId(request.id);
    try {
      const result = await moderatePrayerRequestAction(request.id, operation);
      router.refresh();
      if (result.status === "error") {
        await Swal.fire({
          icon: "error",
          title: "Unable to update request",
          text: result.message,
        });
      }
    } catch {
      await Swal.fire({
        icon: "error",
        title: "Unable to update request",
        text: "Please try again.",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mt-8 flex flex-col gap-6">
      <div
        aria-label="Prayer request categories"
        className="flex flex-wrap gap-2 border-b border-border pb-3"
        role="tablist"
      >
        {tabs.map((item) => {
          const active = tab === item.key;
          return (
            <button
              aria-selected={active}
              className={cn(
                "inline-flex min-h-9 items-center gap-2 rounded-full border px-4 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active
                  ? "border-brand bg-brand text-white"
                  : "border-border bg-card text-foreground hover:bg-muted",
              )}
              key={item.key}
              onClick={() => setTab(item.key)}
              role="tab"
              type="button"
            >
              <span>{item.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                  active
                    ? "bg-white/20 text-white"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {activeList.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
          No {tab} prayer requests right now.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {activeList.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {item.first_name ? item.first_name : "Anonymous"} •{" "}
                    {formatRelativeTime(item.created_at)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {item.is_private && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                        <Lock className="size-3" />
                        Private
                      </span>
                    )}
                    {item.reported_count > 0 && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">
                        Reported ({item.reported_count})
                      </span>
                    )}
                  </div>
                </div>

                <p className="whitespace-pre-line text-sm leading-6 text-foreground">
                  {item.request_text}
                </p>

                <div className="mt-auto flex flex-wrap gap-2 pt-2">
                  {(item.status !== "approved" || item.is_private || item.reported_count > 0) && (
                    <Button
                      disabled={busyId === item.id}
                      onClick={() => void moderate(item, "approve")}
                      size="sm"
                      type="button"
                    >
                      <Check data-icon="inline-start" />
                      Approve
                    </Button>
                  )}
                  {!item.is_private && (
                    <Button
                      disabled={busyId === item.id}
                      onClick={() => void moderate(item, "make_private")}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      <Lock data-icon="inline-start" />
                      Make private
                    </Button>
                  )}
                  <Button
                    disabled={busyId === item.id}
                    onClick={() => void moderate(item, "delete")}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <Trash2 data-icon="inline-start" />
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
