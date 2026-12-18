import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  ExternalLink,
  KeyRound,
  ListTodo,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Timer,
  Wallet,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCompactIDR, formatIDR } from "@/lib/indonesiaBanks";
import { useTodos, useUpdateTodo } from "@/features/todos/useTodos";
import { useSchedules } from "@/features/schedules/useSchedules";
import {
  useFinanceAccounts,
  useFinanceTransactions,
} from "@/features/finance/useFinance";
import {
  formatStopwatch,
  useSharedStopwatch,
} from "@/features/tools/useStopwatch";
import {
  describeWeatherCode,
  getSavedCity,
  useWeather,
} from "@/features/tools/useWeather";

function WeatherGlyph({ icon, className = "size-6" }) {
  switch (icon) {
    case "sun":
      return <Sun className={className} />;
    case "partly":
      return <CloudSun className={className} />;
    case "fog":
      return <CloudFog className={className} />;
    case "drizzle":
      return <CloudDrizzle className={className} />;
    case "rain":
      return <CloudRain className={className} />;
    case "snow":
      return <CloudSnow className={className} />;
    case "storm":
      return <CloudLightning className={className} />;
    default:
      return <Cloud className={className} />;
  }
}

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function DashboardPage() {
  const [now, setNow] = useState(() => new Date());
  const [city] = useState(getSavedCity);
  const [floatStatus, setFloatStatus] = useState("");

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { data: tasks = [] } = useTodos();
  const updateTodo = useUpdateTodo();
  const { data: schedules = [] } = useSchedules();
  const { data: accounts = [] } = useFinanceAccounts();
  const { data: transactions = [] } = useFinanceTransactions();
  const { data: weather, isLoading: weatherLoading } = useWeather(city);
  const stopwatch = useSharedStopwatch();

  const today = todayISO();
  const monthPrefix = today.slice(0, 7);

  const activeTasks = tasks.filter((t) => t.status !== "done");
  const doneTasks = tasks.filter((t) => t.status === "done");

  const upcomingSchedules = schedules
    .filter((s) => !s.is_completed && s.event_date >= today)
    .slice(0, 4);

  const totalBalance = accounts.reduce(
    (sum, acc) => sum + Number(acc.balance || 0),
    0,
  );
  const monthIncome = transactions
    .filter((t) => t.tx_type === "income" && t.tx_date.startsWith(monthPrefix))
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const monthExpense = transactions
    .filter((t) => t.tx_type === "expense" && t.tx_date.startsWith(monthPrefix))
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const timeStr = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const dateStr = now.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const currentWeather = weather?.current;
  const weatherMeta = describeWeatherCode(currentWeather?.weather_code);

  const handleOpenFloatStopwatch = async () => {
    setFloatStatus("");
    try {
      await invoke("open_stopwatch_window");
    } catch (err) {
      setFloatStatus(
        typeof err === "string"
          ? err
          : "Floating window hanya didukung di Desktop (Windows/Linux).",
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Ringkas */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Overview Harian
          </p>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        </div>
        <p className="text-xs text-muted-foreground">{dateStr}</p>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        {/* 1. Digital Clock Hero Card (7 cols) */}
        <section className="md:col-span-7 flex flex-col justify-between rounded-2xl border border-border bg-foreground p-5 text-background">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest opacity-75">
              <Clock className="size-3.5" />
              Waktu Lokal
            </span>
            <Link
              to="/tools"
              className="inline-flex items-center gap-1 rounded-lg border border-background/20 px-2.5 py-1 text-[11px] font-medium hover:bg-background/10"
            >
              Buka Tools
              <ArrowRight className="size-3" />
            </Link>
          </div>

          <div className="my-4">
            <div className="tabular-nums text-4xl font-bold tracking-tight sm:text-5xl">
              {timeStr}
            </div>
            <p className="mt-1 text-xs opacity-75">{dateStr}</p>
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-background/15 pt-3 text-xs">
            <div>
              <span className="block opacity-65">Todo Aktif</span>
              <span className="tabular-nums text-base font-bold">
                {activeTasks.length}
              </span>
            </div>
            <div>
              <span className="block opacity-65">Agenda Dekat</span>
              <span className="tabular-nums text-base font-bold">
                {upcomingSchedules.length}
              </span>
            </div>
            <div>
              <span className="block opacity-65">Total Saldo</span>
              <span className="tabular-nums text-base font-bold">
                {formatCompactIDR(totalBalance)}
              </span>
            </div>
          </div>
        </section>

        {/* 2. Weather Card (5 cols) */}
        <section className="md:col-span-5 flex flex-col justify-between rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                Cuaca
              </span>
              <h2 className="text-base font-semibold">
                {city.name}
                {city.country ? `, ${city.country}` : ""}
              </h2>
            </div>
            <Link
              to="/tools"
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Ubah kota
            </Link>
          </div>

          {weatherLoading ? (
            <div className="py-6 text-sm text-muted-foreground">
              Memuat data Open-Meteo...
            </div>
          ) : currentWeather ? (
            <div className="my-3 flex items-center justify-between">
              <div>
                <div className="tabular-nums text-4xl font-bold tracking-tight">
                  {Math.round(currentWeather.temperature_2m)}°C
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {weatherMeta.label} · Terasa{" "}
                  {Math.round(currentWeather.apparent_temperature)}°C
                </p>
              </div>
              <div className="flex size-14 items-center justify-center rounded-2xl border border-border bg-muted">
                <WeatherGlyph icon={weatherMeta.icon} className="size-7" />
              </div>
            </div>
          ) : (
            <div className="py-6 text-xs text-muted-foreground">
              Cuaca offline / tidak tersedia.
            </div>
          )}

          {currentWeather && (
            <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
              <span>Kelembapan {currentWeather.relative_humidity_2m}%</span>
              <span>Angin {Math.round(currentWeather.wind_speed_10m)} km/j</span>
            </div>
          )}
        </section>

        {/* 3. Finance Summary Card (6 cols) */}
        <section className="md:col-span-6 flex flex-col justify-between rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted">
                <Wallet className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Finance Tracker</h2>
                <p className="text-[11px] text-muted-foreground">
                  {accounts.length} akun / dompet terdaftar
                </p>
              </div>
            </div>
            <Link
              to="/finance"
              className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              Kelola
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          <div className="my-4">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Total Kekayaan Bersih
            </span>
            <div className="tabular-nums mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl">
              {formatIDR(totalBalance)}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-border bg-muted/50 p-3">
              <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <ArrowDownLeft className="size-3.5" />
                Pemasukan Bulan Ini
              </div>
              <div className="tabular-nums mt-1 text-sm font-bold">
                {formatIDR(monthIncome)}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-muted/50 p-3">
              <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <ArrowUpRight className="size-3.5" />
                Pengeluaran Bulan Ini
              </div>
              <div className="tabular-nums mt-1 text-sm font-bold">
                {formatIDR(monthExpense)}
              </div>
            </div>
          </div>
        </section>

        {/* 4. Stopwatch & Quick Tools Card (6 cols) */}
        <section className="md:col-span-6 flex flex-col justify-between rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted">
                <Timer className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Stopwatch & Quick Tools</h2>
                <p className="text-[11px] text-muted-foreground">
                  Sinkron otomatis dengan floating window
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenFloatStopwatch}
              className="h-7 gap-1 px-2.5 text-xs"
            >
              <ExternalLink className="size-3" />
              Float
            </Button>
          </div>

          <div className="my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3">
            <div className="tabular-nums text-2xl font-bold tracking-tight sm:text-3xl">
              {formatStopwatch(stopwatch.elapsedMs)}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                onClick={stopwatch.toggle}
                className="h-8 gap-1 px-3 text-xs"
              >
                {stopwatch.isRunning ? (
                  <>
                    <Pause className="size-3.5" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="size-3.5" />
                    Start
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={stopwatch.reset}
                aria-label="Reset stopwatch"
                className="size-8"
              >
                <RotateCcw className="size-3.5" />
              </Button>
            </div>
          </div>

          {floatStatus && (
            <p className="mb-2 text-[11px] text-muted-foreground">
              {floatStatus}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Link
              to="/tools"
              className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-xs font-medium transition-colors hover:bg-muted"
            >
              <span className="flex items-center gap-2">
                <Calculator className="size-3.5" />
                Calculator
              </span>
              <ArrowRight className="size-3 text-muted-foreground" />
            </Link>
            <Link
              to="/tools"
              className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-xs font-medium transition-colors hover:bg-muted"
            >
              <span className="flex items-center gap-2">
                <KeyRound className="size-3.5" />
                Password Gen
              </span>
              <ArrowRight className="size-3 text-muted-foreground" />
            </Link>
          </div>
        </section>

        {/* 5. Schedule & Event Preview (6 cols) */}
        <section className="md:col-span-6 flex flex-col justify-between rounded-2xl border border-border bg-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted">
                <CalendarDays className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Schedule & Event</h2>
                <p className="text-[11px] text-muted-foreground">
                  Agenda terdekat mulai hari ini
                </p>
              </div>
            </div>
            <Link
              to="/schedule"
              className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              Semua
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {upcomingSchedules.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
              Tidak ada jadwal mendatang. Tambahkan di halaman Schedule.
            </div>
          ) : (
            <ul className="space-y-2">
              {upcomingSchedules.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{item.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.event_date === today ? "Hari ini" : item.event_date}
                      {item.is_all_day
                        ? " · Seharian"
                        : item.start_time
                          ? ` · ${item.start_time}${item.end_time ? ` - ${item.end_time}` : ""}`
                          : ""}
                    </p>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px] uppercase">
                    {item.category}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 6. Todo Preview (6 cols) */}
        <section className="md:col-span-6 flex flex-col justify-between rounded-2xl border border-border bg-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted">
                <ListTodo className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Todo Prioritas</h2>
                <p className="text-[11px] text-muted-foreground">
                  {activeTasks.length} aktif · {doneTasks.length} selesai
                </p>
              </div>
            </div>
            <Link
              to="/todos"
              className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              Semua
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {activeTasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
              Semua tugas sudah beres.
            </div>
          ) : (
            <ul className="space-y-2">
              {activeTasks.slice(0, 4).map((task) => (
                <li
                  key={task.id}
                  className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() =>
                      updateTodo.mutate({ id: task.id, status: "done" })
                    }
                    aria-label="Selesaikan tugas"
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {task.status === "done" ? (
                      <CheckCircle2 className="size-4" />
                    ) : (
                      <Circle className="size-4" />
                    )}
                  </button>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {task.title}
                  </span>
                  <Badge variant="outline" className="shrink-0 text-[10px] uppercase">
                    {task.priority}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
