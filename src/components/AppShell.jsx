import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  Bell,
  BookOpen,
  CalendarDays,
  LayoutGrid,
  ListTodo,
  Monitor,
  Moon,
  Settings,
  Sun,
  Wallet,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTodoReminder } from "@/features/todos/useTodoReminder";
import { useScheduleReminder } from "@/features/schedules/useScheduleReminder";
import LocalShareOverlay from "@/features/tools/LocalShareOverlay";
import { getUnreadCount, subscribeNotifications } from "@/lib/notifications";
import { useTheme } from "@/lib/theme";

const MOBILE_NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/todos", label: "Todo", icon: ListTodo },
  { to: "/editor", label: "Editor", icon: BookOpen },
  { to: "/schedule", label: "Schedule", icon: CalendarDays },
  { to: "/finance", label: "Finance", icon: Wallet },
  { to: "/tools", label: "Tools", icon: Wrench },
];

const DESKTOP_NAV_ITEMS = [
  ...MOBILE_NAV_ITEMS,
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function AppShell() {
  useTodoReminder();
  useScheduleReminder();
  const { theme, cycleTheme } = useTheme();
  const [unreadCount, setUnreadCount] = useState(() => getUnreadCount());

  useEffect(() => {
    return subscribeNotifications((items) => {
      setUnreadCount(items.filter((n) => !n.read).length);
    });
  }, []);

  const ThemeIcon =
    theme === "system" ? Monitor : theme === "dark" ? Moon : Sun;
  const themeLabel =
    theme === "system" ? "System" : theme === "dark" ? "Dark" : "Light";

  return (
    <div className="min-h-screen bg-background text-foreground pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      <LocalShareOverlay />
      {/* Top Navbar (solid background tanpa backdrop-blur agar ringan di GPU rendah) */}
      <header
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        className="sticky top-0 z-30 border-b border-border bg-background"
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <NavLink to="/" className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-foreground text-background font-bold text-sm tracking-tighter">
              DT
            </div>
            <div className="leading-none">
              <span className="text-sm font-bold tracking-tight">
                DAILY TRACKER
              </span>
              <span className="hidden sm:inline-block ml-2 rounded border border-border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                Mono
              </span>
            </div>
          </NavLink>

          {/* Desktop Navigation (termasuk Settings di PC / Laptop) */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-1 rounded-xl border border-border bg-card p-1"
          >
            {DESKTOP_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium ${
                      isActive
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`
                  }
                >
                  <Icon className="size-3.5" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Right Actions: Notifications + Mobile Settings Icon + Theme Toggle */}
          <div className="flex items-center gap-1.5">
            <NavLink
              to="/notifications"
              aria-label="Notifikasi"
              title="Pusat Notifikasi"
              className={({ isActive }) =>
                `relative inline-flex size-8 items-center justify-center rounded-lg border text-xs font-medium transition-colors ${
                  isActive
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`
              }
            >
              <Bell className="size-3.5" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[9px] font-bold leading-4 text-background ring-2 ring-background">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/settings"
              aria-label="Pengaturan"
              title="Pengaturan (Export / Import)"
              className={({ isActive }) =>
                `md:hidden inline-flex size-8 items-center justify-center rounded-lg border text-xs font-medium transition-colors ${
                  isActive
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`
              }
            >
              <Settings className="size-3.5" />
            </NavLink>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={cycleTheme}
              title={`Tema saat ini: ${themeLabel} (klik untuk ganti)`}
              className="h-8 gap-1.5 rounded-lg border-border bg-card px-2.5 text-xs font-medium"
            >
              <ThemeIcon className="size-3.5" />
              <span>{themeLabel}</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl px-4 py-5 md:py-7">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation dengan safe-area-inset-bottom */}
      <nav
        aria-label="Navigasi Mobile"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background md:hidden"
      >
        <div className="grid grid-cols-6 gap-1 px-1.5 py-1.5">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium ${
                    isActive
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:text-foreground"
                  }`
                }
              >
                <Icon className="size-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
