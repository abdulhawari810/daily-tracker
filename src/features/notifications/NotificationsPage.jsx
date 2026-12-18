import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Clock,
  Trash2,
} from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  clearNotifications,
  deleteNotification,
  loadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
} from "@/lib/notifications";

function formatTimestamp(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const KIND_LABELS = {
  overdue: "Terlambat",
  due_today: "Hari Ini",
  done: "Selesai",
  started: "Dimulai",
  ended: "Selesai",
  status: "Info",
};

export default function NotificationsPage() {
  const [items, setItems] = useState(() => loadNotifications());
  const [filter, setFilter] = useState("all"); // all | unread | overdue

  useEffect(() => {
    return subscribeNotifications((next) => setItems(next));
  }, []);

  const unreadCount = useMemo(
    () => items.filter((item) => !item.read).length,
    [items],
  );

  const filtered = useMemo(() => {
    if (filter === "unread") return items.filter((i) => !i.read);
    if (filter === "overdue") return items.filter((i) => i.kind === "overdue");
    return items;
  }, [items, filter]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 pb-16 lg:pb-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Pusat Notifikasi
          </p>
          <h1 className="text-2xl font-bold tracking-tight">Notifikasi</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {unreadCount} belum dibaca · {items.length} tersimpan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={unreadCount === 0}
            onClick={() => markAllNotificationsRead()}
            className="gap-1.5"
          >
            <CheckCheck className="size-3.5" />
            Tandai Semua Dibaca
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={items.length === 0}
            onClick={() => clearNotifications()}
            className="gap-1.5"
          >
            <Trash2 className="size-3.5" />
            Hapus Semua
          </Button>
        </div>
      </header>

      <Tabs value={filter} onValueChange={setFilter} className="w-full">
        <TabsList className="grid w-full grid-cols-3 sm:max-w-sm">
          <TabsTrigger value="all" className="text-xs">
            Semua ({items.length})
          </TabsTrigger>
          <TabsTrigger value="unread" className="text-xs">
            Belum Dibaca ({unreadCount})
          </TabsTrigger>
          <TabsTrigger value="overdue" className="text-xs">
            Terlambat
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {filtered.length === 0 ? (
        <Card className="rounded-2xl border-dashed border-border bg-card">
          <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground">
              <Bell className="size-5" />
            </div>
            <p className="text-sm font-medium">Belum ada notifikasi</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Notifikasi pengingat Todo dan Schedule (mulai / berakhir) akan
              otomatis tersimpan di sini.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((item) => {
            const isOverdue = item.kind === "overdue";
            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  item.read
                    ? "border-border bg-card"
                    : "border-foreground/30 bg-muted/40"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border ${
                        isOverdue
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-background text-foreground"
                      }`}
                    >
                      {isOverdue ? (
                        <AlertTriangle className="size-4" />
                      ) : (
                        <Clock className="size-4" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold">
                          {item.title}
                        </span>
                        <Badge
                          variant={isOverdue ? "default" : "outline"}
                          className="text-[10px]"
                        >
                          {KIND_LABELS[item.kind] || "Info"}
                        </Badge>
                        {!item.read && (
                          <span className="inline-block size-2 rounded-full bg-foreground" />
                        )}
                      </div>
                      {item.body && (
                        <p className="text-xs text-muted-foreground break-words">
                          {item.body}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground">
                        <span>{formatTimestamp(item.created_at)}</span>
                        {item.source === "todo" && (
                          <Link
                            to="/todos"
                            onClick={() => {
                              if (!item.read) markNotificationRead(item.id);
                            }}
                            className="font-medium text-foreground underline underline-offset-2"
                          >
                            Buka Todo
                          </Link>
                        )}
                        {item.source === "schedule" && (
                          <Link
                            to="/schedule"
                            onClick={() => {
                              if (!item.read) markNotificationRead(item.id);
                            }}
                            className="font-medium text-foreground underline underline-offset-2"
                          >
                            Buka Schedule
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {!item.read && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        title="Tandai sudah dibaca"
                        onClick={() => markNotificationRead(item.id)}
                      >
                        <CheckCheck className="size-4" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground hover:text-foreground"
                      title="Hapus notifikasi"
                      onClick={() => deleteNotification(item.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
