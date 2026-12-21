import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Bell,
  Book,
  BookOpen,
  CalendarDays,
  Grid2x2,
  LayoutGrid,
  ListTodo,
  Monitor,
  Moon,
  Play,
  Settings,
  Sun,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { RiGithubFill } from "@remixicon/react";
import { Button } from "@/components/ui/button";
import { useTodoReminder } from "@/features/todos/useTodoReminder";
import { useScheduleReminder } from "@/features/schedules/useScheduleReminder";
import LocalShareOverlay from "@/features/tools/LocalShareOverlay";
import { getUnreadCount, subscribeNotifications } from "@/lib/notifications";
import { useTheme } from "@/lib/theme";

// Bottom bar mobile: 2 menu kiri · FAB tengah · 2 menu kanan
const BOTTOM_LEFT_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/todos", label: "Todo", icon: ListTodo },
];

const BOTTOM_RIGHT_ITEMS = [
  { to: "/schedule", label: "Schedule", icon: CalendarDays },
  { to: "/finance", label: "Finance", icon: Wallet },
];

// Semua halaman lain muncul di sheet saat FAB tengah ditekan
const MORE_MENU_ITEMS = [
  { to: "/editor", label: "Editor", icon: BookOpen },
  { to: "/tools", label: "Tools", icon: Wrench },
  { to: "/anime", label: "Telegram", icon: Play },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/notifications", label: "Notifikasi", icon: Bell },
];

// Ikon cepat sosial di sheet menu
const SOCIAL_QUICK_LINKS = [
  { to: "/github", label: "GitHub", icon: RiGithubFill },
  { to: "/quran", label: "Qur'an", icon: Book },
];

// Navbar desktop: menu utama tetap terlihat, sisanya masuk dropdown "Lainnya".
const DESKTOP_PRIMARY_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/todos", label: "Todo", icon: ListTodo },
  { to: "/schedule", label: "Schedule", icon: CalendarDays },
  { to: "/finance", label: "Finance", icon: Wallet },
  { to: "/tools", label: "Tools", icon: Wrench },
  { to: "/anime", label: "Telegram", icon: Play },
];

const DESKTOP_OVERFLOW_ITEMS = [
  { to: "/editor", label: "Editor", icon: BookOpen },
  { to: "/github", label: "GitHub", icon: RiGithubFill },
  { to: "/quran", label: "Al-Qur'an", icon: Book },
  { to: "/settings", label: "Settings", icon: Settings },
];

function BottomNavIcon({ item }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      aria-label={item.label}
      title={item.label}
      className={({ isActive }) =>
        `mx-auto flex size-11 items-center justify-center rounded-xl transition-colors ${
          isActive
            ? "bg-foreground text-background"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`
      }
    >
      <Icon className="size-5" />
    </NavLink>
  );
}

export default function AppShell() {
  useTodoReminder();
  useScheduleReminder();
  const { theme, cycleTheme } = useTheme();
  const [unreadCount, setUnreadCount] = useState(() => getUnreadCount());
  const [menuOpen, setMenuOpen] = useState(false);
  const [desktopMoreOpen, setDesktopMoreOpen] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const desktopMoreRef = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => {
    return subscribeNotifications((items) => {
      setUnreadCount(items.filter((n) => !n.read).length);
    });
  }, []);

  // Tutup sheet menu saat pindah halaman
  useEffect(() => {
    setMenuOpen(false);
    setDesktopMoreOpen(false);
  }, [pathname]);

  // Tutup dropdown desktop saat klik di luar / Escape
  useEffect(() => {
    if (!desktopMoreOpen) return undefined;
    const onPointerDown = (event) => {
      if (desktopMoreRef.current && !desktopMoreRef.current.contains(event.target)) {
        setDesktopMoreOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setDesktopMoreOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [desktopMoreOpen]);

  // Tutup sheet menu dengan tombol Escape
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  // Sembunyikan bottom nav selama keyboard aktif (input fokus) agar
  // tidak menutupi konten di tengah layar saat mengetik.
  useEffect(() => {
    const isEditable = (element) =>
      element instanceof HTMLElement &&
      (element.tagName === "INPUT" ||
        element.tagName === "TEXTAREA" ||
        element.tagName === "SELECT" ||
        element.isContentEditable);

    const onFocusIn = (event) => {
      if (isEditable(event.target)) setInputFocused(true);
    };
    const onFocusOut = () => {
      window.setTimeout(() => setInputFocused(isEditable(document.activeElement)), 0);
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  const moreActive = MORE_MENU_ITEMS.some((item) => item.to === pathname);
  const desktopOverflowActive = DESKTOP_OVERFLOW_ITEMS.some(
    (item) => item.to === pathname,
  );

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

          {/* Desktop Navigation: 6 menu utama + dropdown "Lainnya" */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-1 rounded-xl border border-border bg-card p-1"
          >
            {DESKTOP_PRIMARY_ITEMS.map((item) => {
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

            <div ref={desktopMoreRef} className="relative">
              <button
                type="button"
                onClick={() => setDesktopMoreOpen((open) => !open)}
                aria-expanded={desktopMoreOpen}
                aria-label="Menu lainnya"
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  desktopMoreOpen || desktopOverflowActive
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Grid2x2 className="size-3.5" />
                <span>Lainnya</span>
              </button>

              {desktopMoreOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-44 rounded-xl border border-border bg-popover p-1 shadow-lg">
                  {DESKTOP_OVERFLOW_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        className={({ isActive }) =>
                          `flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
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
                </div>
              )}
            </div>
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

      {/* Mobile Bottom Navigation: 2 kiri · FAB · 2 kanan (gaya gambar ke-2) */}
      <nav
        aria-label="Navigasi Mobile"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        className={`fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background md:hidden ${
          inputFocused ? "hidden" : ""
        }`}
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1.5">
          {BOTTOM_LEFT_ITEMS.map((item) => (
            <BottomNavIcon key={item.to} item={item} />
          ))}

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Tutup semua menu" : "Buka semua menu"}
            aria-expanded={menuOpen}
            className={`mx-auto flex size-12 items-center justify-center rounded-full transition-colors ${
              menuOpen || moreActive
                ? "bg-foreground text-background"
                : "border border-border bg-card text-foreground hover:bg-muted"
            }`}
          >
            {menuOpen ? <X className="size-5" /> : <Grid2x2 className="size-5" />}
          </button>

          {BOTTOM_RIGHT_ITEMS.map((item) => (
            <BottomNavIcon key={item.to} item={item} />
          ))}
        </div>
      </nav>

      {/* Sheet semua menu (muncul dari FAB tengah) */}
      {menuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Semua menu"
          className="fixed inset-0 z-40 md:hidden"
        >
          <button
            type="button"
            aria-label="Tutup menu"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-foreground/40"
          />
          <div className="animate-in fade-in slide-in-from-bottom-4 absolute inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] duration-200 rounded-t-3xl border border-b-0 border-border bg-background p-5">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
                  Navigasi
                </p>
                <h2 className="text-lg font-bold tracking-tight">Semua Menu</h2>
              </div>
              <span className="rounded-full border border-border px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {MORE_MENU_ITEMS.length} halaman
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {MORE_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-[11px] font-medium ${
                        isActive
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`
                    }
                  >
                    <Icon className="size-5" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>

            <p className="mb-2 mt-4 text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
              Tautan
            </p>
            <div className="grid grid-cols-4 gap-2">
              {SOCIAL_QUICK_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-[11px] font-medium ${
                        isActive
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`
                    }
                  >
                    <Icon className="size-5" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
