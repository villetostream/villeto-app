"use client";
import { workspaceFetch } from "@/features/entity-workspace/fetch";
import {
  useEntityWorkspaceStore,
  workspaceQueryKey,
  workspaceReadOnly,
} from "@/features/entity-workspace/store";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { STALE_TIMES } from "@/lib/constants/stale-times";
import { SESSION_ENDED_EVENT } from "@/lib/logout";

import React, { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import {
  Bell,
  CheckCheck,
  Loader2,
  X,
  ExternalLink,
  ArrowRight,
} from "lucide-react";
import { useAuthStore } from "@/stores/auth-stores";
import { useRouter } from "next/navigation";
import { apiUrl } from "@/lib/api-url";

// ─── Types ────────────────────────────────────────────────────────────────────

interface NotificationItem {
  id: string;
  title: string;
  message?: string;
  resolvedMessage?: string; // message with IDs replaced by names
  type?: string;
  actionText?: string;
  actionUrl?: string;
  isRead: boolean;
  createdAt: string;
}

interface NotificationProps {
  onClose?: () => void;
  onUnreadChange?: (count: number) => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;


function getString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function getOptionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function getBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalise(raw: Record<string, unknown>): NotificationItem {
  return {
    id:
      getString(raw.notificationId) ||
      getString(raw.id) ||
      String(Math.random()),
    title: getString(raw.title) || getString(raw.message) || "New notification",
    message: getString(raw.message) || getString(raw.title),
    type: getOptionalString(raw.type),
    actionText:
      getOptionalString(raw.actionText) || getOptionalString(raw.action_text),
    actionUrl:
      getOptionalString(raw.actionUrl) || getOptionalString(raw.action_url),
    isRead:
      getBoolean(raw.isRead) || getBoolean(raw.is_read) || getBoolean(raw.read),
    createdAt:
      getString(raw.createdAt) ||
      getString(raw.created_at) ||
      new Date().toISOString(),
  };
}

function timeAgo(iso: string): string {
  try {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60_000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  } catch {
    return "";
  }
}

const resolvedUuidLabelCache = new Map<string, string | null>();
if (typeof window !== "undefined") {
  window.addEventListener(SESSION_ENDED_EVENT, () => {
    resolvedUuidLabelCache.clear();
  });
}

/**
 * Try to resolve a UUID inside a notification message to a human-readable name.
 * Uses canonical backend routes and caches per-identity results so we never
 * probe dead 404 routes or re-fetch the same UUID repeatedly.
 */
export async function resolveNotificationMessageIds(
  message: string,
): Promise<string> {
  const matches = Array.from(new Set(message.match(UUID_RE) ?? []));
  if (!matches.length) return message;

  const ws = useEntityWorkspaceStore.getState();
  const scopePrefix = `${ws.identity ?? "anon"}:${ws.selection ?? "legacy"}`;
  let resolved = message;

  for (const uuid of matches) {
    const idx = resolved.toLowerCase().indexOf(uuid.toLowerCase());
    const context = idx > 0 ? resolved.substring(0, idx).toLowerCase() : "";
    const cacheKey = `${scopePrefix}:${uuid}`;

    let entityName: string | null | undefined =
      resolvedUuidLabelCache.get(cacheKey);

    if (entityName === undefined) {
      let fetchEndpoints: string[] = [];
      if (context.includes("expense report") || context.includes("report")) {
        fetchEndpoints = [apiUrl(`reports/${uuid}`)];
      } else if (context.includes("policy") || context.includes("polic")) {
        fetchEndpoints = [apiUrl(`policy/${uuid}`)];
      } else if (context.includes("user") || context.includes("employee")) {
        fetchEndpoints = [apiUrl(`users/${uuid}`)];
      } else {
        fetchEndpoints = [apiUrl(`reports/${uuid}`)];
      }

      entityName = null;
      for (const endpoint of fetchEndpoints) {
        try {
          const res = await workspaceFetch(endpoint, {
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "include",
          });
          if (!res.ok) continue;
          const data = await res.json();
          const entity = data?.data ?? data;
          entityName =
            entity?.name ??
            entity?.title ??
            entity?.reportTitle ??
            entity?.reportName ??
            entity?.expenseName ??
            entity?.policyName ??
            (entity?.firstName && entity?.lastName
              ? `${entity.firstName} ${entity.lastName}`
              : null) ??
            null;
          if (entityName) break;
        } catch {
          // Ignore failed resolution and fall back to raw message
        }
      }
      resolvedUuidLabelCache.set(cacheKey, entityName ?? null);
    }

    if (entityName) {
      resolved = resolved.replace(
        new RegExp(`(with\\s+ID\\s+)${uuid}`, "i"),
        `named "${entityName}"`,
      );
      resolved = resolved.replace(new RegExp(uuid, "gi"), `"${entityName}"`);
    }
  }

  return resolved;
}

import {
  NOTIFICATION_SSE_EVENT,
  useNotificationCountStore,
} from "@/hooks/useNotificationCount";

export const NOTIFICATIONS_LIST_KEY = ["notifications", "all"] as const;

export async function fetchNotificationsList(
  signal?: AbortSignal,
): Promise<NotificationItem[]> {
  const res = await workspaceFetch(apiUrl("events/notifications/all"), {
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    signal,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const list: Record<string, unknown>[] = Array.isArray(json)
    ? json
    : Array.isArray(json?.data)
      ? json.data
      : [];
  return list
    .map(normalise)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function Notification(props: NotificationProps) {
  const generation = useEntityWorkspaceStore((state) => state.generation);
  const identity = useEntityWorkspaceStore((state) => state.identity);
  return <NotificationView key={`${identity}:${generation}`} {...props} />;
}

function NotificationView({
  onClose,
  onUnreadChange,
}: NotificationProps) {
  const generation = useEntityWorkspaceStore((state) => state.generation);
  const readOnly = workspaceReadOnly();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const queryClient = useQueryClient();
  const queryKey = workspaceQueryKey(NOTIFICATIONS_LIST_KEY);
  const router = useRouter();
  const setGlobalUnreadCount = useNotificationCountStore(
    (s) => s.setUnreadCount,
  );

  const { data: notifications = [], isLoading: loading, refetch } = useQuery({
    queryKey,
    enabled: isAuthenticated,
    staleTime: STALE_TIMES.NORMAL,
    queryFn: ({ signal }) => fetchNotificationsList(signal),
  });

  const [resolvedById, setResolvedById] = useState<Record<string, string>>({});
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);

  // ── Only show the 3 most recent & only resolve UUIDs for those 3 rows ───────
  const preview = notifications.slice(0, 3).map((n) =>
    resolvedById[n.id] ? { ...n, resolvedMessage: resolvedById[n.id] } : n,
  );
  const _hasMore = notifications.length > 3;
  // ── Computed ────────────────────────────────────────────────────────────────
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    let cancelled = false;
    const topThree = notifications.slice(0, 3);
    void Promise.all(
      topThree.map(async (n) => {
        const msg = n.message ?? "";
        if (n.resolvedMessage || resolvedById[n.id] || !msg.match(UUID_RE)) {
          return null;
        }
        const resolved = await resolveNotificationMessageIds(msg);
        return resolved !== msg ? ([n.id, resolved] as const) : null;
      }),
    ).then((entries) => {
      if (cancelled) return;
      const updates = entries.filter(
        (entry): entry is readonly [string, string] => entry !== null,
      );
      if (updates.length > 0) {
        setResolvedById((prev) => ({
          ...prev,
          ...Object.fromEntries(updates),
        }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [notifications, resolvedById]);

  useEffect(() => {
    const onSseEvent = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (!detail || typeof detail !== "object") return;
      const incoming = normalise(detail as Record<string, unknown>);
      queryClient.setQueryData<NotificationItem[]>(queryKey, (prev) => {
        if (!prev) return [incoming];
        const idx = prev.findIndex((item) => item.id === incoming.id);
        if (idx !== -1) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...incoming };
          return copy;
        }
        return [incoming, ...prev];
      });
    };
    window.addEventListener(NOTIFICATION_SSE_EVENT, onSseEvent);
    return () => window.removeEventListener(NOTIFICATION_SSE_EVENT, onSseEvent);
  }, [queryClient, queryKey]);

  // ── Sync global badge ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!loading) {
      setGlobalUnreadCount(unreadCount);
      onUnreadChange?.(unreadCount);
    }
  }, [loading, unreadCount, setGlobalUnreadCount, onUnreadChange]);

  // ── Auth headers ─────────────────────────────────────────────────────────────
  const authHeaders = useCallback((): Record<string, string> => {
    return { "Content-Type": "application/json" };
  }, []);

  // ── Mark single read ─────────────────────────────────────────────────────────
  const markRead = useCallback(
    async (id: string) => {
      if (markingId || readOnly) return;
      setMarkingId(id);
      try {
        const res = await workspaceFetch(apiUrl(`events/notifications/mark-read/${id}`), {
          headers: authHeaders(),
          credentials: "include",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (useEntityWorkspaceStore.getState().generation !== generation) return;
        queryClient.setQueryData<NotificationItem[]>(queryKey, (prev) =>
          (prev ?? []).map((n) => (n.id === id ? { ...n, isRead: true } : n)),
        );
      } catch {
        // A denied read action must not appear successful.
      } finally {
        setMarkingId(null);
      }
    },
    [authHeaders, markingId, readOnly, generation, queryClient, queryKey],
  );

  // ── Mark all read ────────────────────────────────────────────────────────────
  const markAllRead = useCallback(async () => {
    if (markingAllRead || unreadCount === 0 || readOnly) return;
    setMarkingAllRead(true);
    try {
      const res = await workspaceFetch(apiUrl("events/notifications/mark-all-read"), {
        headers: authHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (useEntityWorkspaceStore.getState().generation !== generation) return;
      queryClient.setQueryData<NotificationItem[]>(queryKey, (prev) =>
        (prev ?? []).map((n) => ({ ...n, isRead: true })),
      );
    } catch {
      if (useEntityWorkspaceStore.getState().generation === generation)
        void refetch();
    } finally {
      setMarkingAllRead(false);
    }
  }, [authHeaders, markingAllRead, unreadCount, refetch, generation, queryClient, queryKey, readOnly]);

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="w-full bg-white rounded-xl overflow-hidden flex flex-col max-h-[80vh] min-h-[200px]">
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-black/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[8px] bg-[#f0faf8] flex items-center justify-center">
            <Bell className="w-4 h-4 text-[#087f70]" />
          </div>
          <div>
            <h3 className="text-[15px] font-semibold text-[#0b100e] leading-tight">
              Notifications
            </h3>
            <p className="text-[11px] text-[#84908a] leading-tight">
              {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              onClick={markAllRead}
              disabled={markingAllRead || readOnly}
              title={readOnly ? "Select an active legal entity to mark notifications read" : undefined}
              className="flex items-center gap-1.5 text-[12px] font-semibold text-[#087f70] hover:text-[#076b5e] bg-[#f0faf8] hover:bg-[#e7f6f2] px-3 py-1.5 rounded-[8px] transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {markingAllRead ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <CheckCheck className="w-3 h-3" />
              )}
              Mark all read
            </button>
          )}

          {/* Close */}
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-[6px] bg-[#f5f7f6] hover:bg-[#edf0ef] flex items-center justify-center text-[#68726d] hover:text-[#0b100e] transition-colors focus:outline-none"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex-1 overflow-y-auto divide-y divide-gray-50">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 text-[#84908a] gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#087f70]" />
            <span className="text-[13px] text-[#68726d]">
              Loading notifications…
            </span>
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-[#84908a] gap-3">
            <div className="w-14 h-14 rounded-[12px] bg-[#f5f7f6] flex items-center justify-center">
              <Bell className="w-7 h-7 text-[#c4ccc8]" />
            </div>
            <div className="text-center">
              <p className="text-[13px] font-semibold text-[#0b100e]">
                You&apos;re all caught up!
              </p>
              <p className="text-[12px] text-[#84908a] mt-0.5">
                No notifications yet.
              </p>
            </div>
          </div>
        ) : (
          preview.map((n) => {
            const displayMessage = n.resolvedMessage ?? n.message;
            return (
              <div
                key={n.id}
                onClick={() => !n.isRead && !readOnly && markRead(n.id)}
                className={[
                  "flex items-start gap-3 px-5 py-4 transition-colors group",
                  n.isRead || readOnly
                    ? "bg-white"
                    : "bg-[#f0faf8]/50 cursor-pointer hover:bg-[#f0faf8]/80",
                  markingId === n.id ? "opacity-60 pointer-events-none" : "",
                ].join(" ")}
              >
                {/* Avatar */}
                <div className="shrink-0 mt-0.5">
                  <div
                    className={[
                      "w-9 h-9 rounded-[8px] flex items-center justify-center border shadow-sm",
                      n.isRead
                        ? "bg-white border-black/[0.06]"
                        : "bg-white border-[#087f70]/20",
                    ].join(" ")}
                  >
                    <Image
                      src="/images/Villeto.svg"
                      alt="Villeto"
                      width={20}
                      height={20}
                      className="w-5 h-5 object-contain"
                    />
                  </div>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  {/* Title row */}
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={[
                        "text-[13px] leading-snug",
                        n.isRead
                          ? "text-[#68726d] font-normal"
                          : "text-[#0b100e] font-semibold",
                      ].join(" ")}
                    >
                      {n.title}
                    </p>
                    {/* Unread dot */}
                    {!n.isRead && (
                      <span className="shrink-0 mt-1.5 w-2 h-2 rounded-full bg-[#087f70] block" />
                    )}
                  </div>

                  {/* Message */}
                  {displayMessage && displayMessage !== n.title && (
                    <p className="text-[12px] text-[#68726d] mt-0.5 leading-relaxed">
                      {displayMessage}
                    </p>
                  )}

                  {/* Action link */}
                  {n.actionText && (
                    <a
                      href={n.actionUrl ?? "#"}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#087f70] mt-1.5 hover:underline"
                    >
                      {n.actionText}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {/* Timestamp */}
                  <p className="text-[11px] text-[#84908a] mt-1.5">
                    {timeAgo(n.createdAt)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── Footer: View all ── */}
      {!loading && (
        <div className="shrink-0 border-t border-black/[0.06] px-5 py-3">
          <button
            onClick={() => {
              onClose?.();
              router.push("/inbox");
            }}
            className="w-full flex items-center justify-center gap-2 text-[13px] font-semibold text-[#087f70] hover:text-[#076b5e] py-1.5 rounded-[8px] hover:bg-[#f0faf8] transition-colors"
          >
            View all notifications
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
