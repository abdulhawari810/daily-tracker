import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Calculator,
  Check,
  Clock,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Copy,
  Delete,
  ExternalLink,
  Flag,
  KeyRound,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sun,
  Timer,
  Wifi,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FastInput } from "@/components/ui/fast-input";
import { Label } from "@/components/ui/label";
import { formatStopwatch, useSharedStopwatch } from "./useStopwatch";
import {
  describeWeatherCode,
  getSavedCity,
  saveCity,
  searchCities,
  useWeather,
} from "./useWeather";

function WeatherIcon({ icon, className = "size-6" }) {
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

/* ==================== 1. DIGITAL CLOCK ==================== */
function DigitalClockCard() {
  const [now, setNow] = useState(() => new Date());
  const [use24h, setUse24h] = useState(true);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const timeStr = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: !use24h,
  });

  const dateStr = now.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <section className="md:col-span-6 flex flex-col justify-between rounded-2xl border border-border bg-foreground p-5 text-background">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest opacity-75">
          <Clock className="size-3.5" />
          Digital Clock
        </span>
        <button
          type="button"
          onClick={() => setUse24h((v) => !v)}
          className="rounded-lg border border-background/25 px-2.5 py-1 text-[11px] font-medium hover:bg-background/10"
        >
          {use24h ? "Format 24J" : "Format 12J"}
        </button>
      </div>

      <div className="my-5">
        <div className="tabular-nums text-4xl font-bold tracking-tight sm:text-5xl">
          {timeStr}
        </div>
        <p className="mt-1.5 text-xs opacity-80">{dateStr}</p>
      </div>

      <div className="flex items-center justify-between border-t border-background/15 pt-3 text-[11px] opacity-75">
        <span>Zona Waktu</span>
        <span className="font-mono">{tz}</span>
      </div>
    </section>
  );
}

/* ==================== 2. STOPWATCH + FLOATING WINDOW ==================== */
function StopwatchCard() {
  const sw = useSharedStopwatch();
  const navigate = useNavigate();
  const [statusMsg, setStatusMsg] = useState("");

  const isAndroid =
    typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

  const openFloating = async () => {
    setStatusMsg("");
    if (isAndroid) {
      // Di Android: buka halaman stopwatch lalu minimize ke PiP overlay.
      navigate("/floating-stopwatch");
      return;
    }
    try {
      await invoke("open_stopwatch_window");
    } catch (err) {
      setStatusMsg(
        typeof err === "string"
          ? err
          : "Floating window hanya berjalan di Desktop (Windows/Linux).",
      );
    }
  };

  return (
    <section className="md:col-span-6 flex flex-col justify-between rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted">
            <Timer className="size-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Stopwatch</h2>
            <p className="text-[11px] text-muted-foreground">
              {isAndroid
                ? "Overlay mengambang (Picture-in-Picture)"
                : "Pop-out floating window (Windows / Linux)"}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={openFloating}
          className="h-8 gap-1.5 text-xs"
        >
          <ExternalLink className="size-3.5" />
          Floating Window
        </Button>
      </div>

      <div className="my-4 rounded-xl border border-border bg-muted/40 px-4 py-4 text-center">
        <div className="tabular-nums text-3xl font-bold tracking-tight sm:text-4xl">
          {formatStopwatch(sw.elapsedMs)}
        </div>
      </div>

      {statusMsg && (
        <p className="mb-2 text-xs text-muted-foreground">{statusMsg}</p>
      )}

      <div className="grid grid-cols-3 gap-2">
        <Button type="button" onClick={sw.toggle} className="gap-1.5">
          {sw.isRunning ? (
            <>
              <Pause className="size-4" />
              Pause
            </>
          ) : (
            <>
              <Play className="size-4" />
              Start
            </>
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={sw.lap}
          disabled={sw.elapsedMs <= 0}
          className="gap-1.5"
        >
          <Flag className="size-4" />
          Lap
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={sw.reset}
          disabled={sw.elapsedMs <= 0 && sw.laps.length === 0}
          className="gap-1.5"
        >
          <RotateCcw className="size-4" />
          Reset
        </Button>
      </div>

      {sw.laps.length > 0 && (
        <div className="mt-3 max-h-28 overflow-y-auto rounded-xl border border-border divide-y divide-border text-xs">
          {sw.laps.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between px-3 py-1.5"
            >
              <span className="text-muted-foreground">Lap {item.index}</span>
              <span className="tabular-nums text-muted-foreground">
                +{formatStopwatch(item.splitMs)}
              </span>
              <span className="tabular-nums font-semibold">
                {formatStopwatch(item.totalMs)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ==================== 3. CALCULATOR ==================== */
function CalculatorCard() {
  const [display, setDisplay] = useState("0");
  const [prevValue, setPrevValue] = useState(null);
  const [operator, setOperator] = useState(null);
  const [waitingNext, setWaitingNext] = useState(false);

  const inputDigit = (digit) => {
    if (waitingNext) {
      setDisplay(String(digit));
      setWaitingNext(false);
    } else {
      setDisplay(display === "0" ? String(digit) : display + digit);
    }
  };

  const inputDot = () => {
    if (waitingNext) {
      setDisplay("0.");
      setWaitingNext(false);
      return;
    }
    if (!display.includes(".")) {
      setDisplay(`${display}.`);
    }
  };

  const clearAll = () => {
    setDisplay("0");
    setPrevValue(null);
    setOperator(null);
    setWaitingNext(false);
  };

  const backspace = () => {
    if (waitingNext) return;
    if (display.length <= 1 || (display.length === 2 && display.startsWith("-"))) {
      setDisplay("0");
    } else {
      setDisplay(display.slice(0, -1));
    }
  };

  const compute = (a, b, op) => {
    switch (op) {
      case "+":
        return a + b;
      case "-":
        return a - b;
      case "×":
        return a * b;
      case "÷":
        return b === 0 ? "Error" : a / b;
      default:
        return b;
    }
  };

  const handleOperator = (nextOp) => {
    const inputVal = parseFloat(display);
    if (Number.isNaN(inputVal)) {
      clearAll();
      return;
    }

    if (prevValue === null) {
      setPrevValue(inputVal);
    } else if (operator && !waitingNext) {
      const result = compute(prevValue, inputVal, operator);
      if (result === "Error") {
        setDisplay("Error");
        setPrevValue(null);
        setOperator(null);
        setWaitingNext(true);
        return;
      }
      const rounded = Number(result.toFixed(10));
      setDisplay(String(rounded));
      setPrevValue(rounded);
    }

    setWaitingNext(true);
    setOperator(nextOp);
  };

  const handleEquals = () => {
    if (operator === null || prevValue === null) return;
    const inputVal = parseFloat(display);
    const result = compute(prevValue, inputVal, operator);
    if (result === "Error") {
      setDisplay("Error");
    } else {
      setDisplay(String(Number(result.toFixed(10))));
    }
    setPrevValue(null);
    setOperator(null);
    setWaitingNext(true);
  };

  const handlePercent = () => {
    const val = parseFloat(display);
    if (!Number.isNaN(val)) {
      setDisplay(String(Number((val / 100).toFixed(10))));
    }
  };

  return (
    <section className="md:col-span-5 flex flex-col justify-between rounded-2xl border border-border bg-card p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted">
            <Calculator className="size-4" />
          </div>
          <h2 className="text-sm font-semibold">Calculator</h2>
        </div>
        {operator && (
          <Badge variant="outline" className="font-mono text-xs">
            {prevValue} {operator}
          </Badge>
        )}
      </div>

      {/* Screen */}
      <div className="mb-3 rounded-xl border border-border bg-muted/50 px-3.5 py-3 text-right">
        <div className="tabular-nums truncate text-2xl font-bold tracking-tight">
          {display}
        </div>
      </div>

      {/* Keypad */}
      <div className="grid grid-cols-4 gap-1.5 text-sm font-semibold">
        <Button type="button" variant="outline" onClick={clearAll}>
          AC
        </Button>
        <Button type="button" variant="outline" onClick={backspace} aria-label="Hapus">
          <Delete className="size-4" />
        </Button>
        <Button type="button" variant="outline" onClick={handlePercent}>
          %
        </Button>
        <Button
          type="button"
          variant={operator === "÷" ? "default" : "secondary"}
          onClick={() => handleOperator("÷")}
        >
          ÷
        </Button>

        {["7", "8", "9"].map((d) => (
          <Button key={d} type="button" variant="ghost" className="border border-border" onClick={() => inputDigit(d)}>
            {d}
          </Button>
        ))}
        <Button
          type="button"
          variant={operator === "×" ? "default" : "secondary"}
          onClick={() => handleOperator("×")}
        >
          ×
        </Button>

        {["4", "5", "6"].map((d) => (
          <Button key={d} type="button" variant="ghost" className="border border-border" onClick={() => inputDigit(d)}>
            {d}
          </Button>
        ))}
        <Button
          type="button"
          variant={operator === "-" ? "default" : "secondary"}
          onClick={() => handleOperator("-")}
        >
          −
        </Button>

        {["1", "2", "3"].map((d) => (
          <Button key={d} type="button" variant="ghost" className="border border-border" onClick={() => inputDigit(d)}>
            {d}
          </Button>
        ))}
        <Button
          type="button"
          variant={operator === "+" ? "default" : "secondary"}
          onClick={() => handleOperator("+")}
        >
          +
        </Button>

        <Button
          type="button"
          variant="ghost"
          className="col-span-2 border border-border"
          onClick={() => inputDigit("0")}
        >
          0
        </Button>
        <Button type="button" variant="ghost" className="border border-border" onClick={inputDot}>
          .
        </Button>
        <Button type="button" onClick={handleEquals}>
          =
        </Button>
      </div>
    </section>
  );
}

/* ==================== 4. PASSWORD GENERATOR ==================== */
function PasswordGeneratorCard() {
  const [length, setLength] = useState(16);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [copied, setCopied] = useState(false);

  const generate = (len = length, opt = { upper, lower, numbers, symbols }) => {
    let pool = "";
    if (opt.upper) pool += "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (opt.lower) pool += "abcdefghijklmnopqrstuvwxyz";
    if (opt.numbers) pool += "0123456789";
    if (opt.symbols) pool += "!@#$%^&*()-_=+[]{}<>?";
    if (!pool) pool = "abcdefghijklmnopqrstuvwxyz0123456789";

    const array = new Uint32Array(len);
    window.crypto.getRandomValues(array);
    let out = "";
    for (let i = 0; i < len; i += 1) {
      out += pool[array[i] % pool.length];
    }
    return out;
  };

  const [password, setPassword] = useState(() =>
    generate(16, { upper: true, lower: true, numbers: true, symbols: true }),
  );

  const regenerate = () => {
    setPassword(generate());
    setCopied(false);
  };

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback
    }
  };

  const strengthLabel =
    length >= 16 && [upper, lower, numbers, symbols].filter(Boolean).length >= 3
      ? "Sangat Kuat"
      : length >= 12
        ? "Kuat"
        : "Standar";

  return (
    <section className="md:col-span-7 flex flex-col justify-between rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted">
            <KeyRound className="size-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Password Generator</h2>
            <p className="text-[11px] text-muted-foreground">
              Web Crypto CSPRNG lokal
            </p>
          </div>
        </div>
        <Badge variant="outline" className="text-[11px]">
          {strengthLabel}
        </Badge>
      </div>

      {/* Output */}
      <div className="my-4 flex items-center gap-2 rounded-xl border border-border bg-muted/50 px-3 py-2.5">
        <code className="min-w-0 flex-1 truncate font-mono text-sm font-semibold">
          {password}
        </code>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={regenerate}
          aria-label="Buat ulang"
          className="size-8 shrink-0"
        >
          <RefreshCw className="size-4" />
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={copyPassword}
          className="h-8 gap-1 px-2.5 text-xs shrink-0"
        >
          {copied ? (
            <>
              <Check className="size-3.5" />
              Tersalin
            </>
          ) : (
            <>
              <Copy className="size-3.5" />
              Salin
            </>
          )}
        </Button>
      </div>

      {/* Length Slider */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <Label htmlFor="pw-len">Panjang Karakter</Label>
          <span className="tabular-nums font-bold">{length} karakter</span>
        </div>
        <input
          id="pw-len"
          type="range"
          min="8"
          max="48"
          value={length}
          onChange={(e) => {
            const nextLen = Number(e.target.value);
            setLength(nextLen);
            setPassword(generate(nextLen));
          }}
          className="w-full accent-foreground cursor-pointer"
        />
      </div>

      {/* Character Toggles */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
        {[
          { label: "Huruf Besar", val: upper, set: setUpper, key: "upper" },
          { label: "Huruf Kecil", val: lower, set: setLower, key: "lower" },
          { label: "Angka (0-9)", val: numbers, set: setNumbers, key: "numbers" },
          { label: "Simbol (!@#)", val: symbols, set: setSymbols, key: "symbols" },
        ].map((item) => (
          <label
            key={item.key}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer select-none ${
              item.val
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-background text-muted-foreground"
            }`}
          >
            <input
              type="checkbox"
              checked={item.val}
              onChange={(e) => {
                const nextOpt = {
                  upper,
                  lower,
                  numbers,
                  symbols,
                  [item.key]: e.target.checked,
                };
                item.set(e.target.checked);
                setPassword(generate(length, nextOpt));
              }}
              className="sr-only"
            />
            <span className="font-medium">{item.label}</span>
          </label>
        ))}
      </div>
    </section>
  );
}

/* ==================== 5. WEATHER APP (OPEN-METEO) ==================== */
function WeatherCard() {
  const [city, setCity] = useState(getSavedCity);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const { data: weather, isLoading, isError, refetch } = useWeather(city);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    try {
      const list = await searchCities(query);
      setResults(list);
    } finally {
      setSearching(false);
    }
  };

  const selectCity = (item) => {
    setCity(item);
    saveCity(item);
    setResults([]);
    setQuery("");
  };

  const current = weather?.current;
  const daily = weather?.daily;
  const meta = describeWeatherCode(current?.weather_code);

  return (
    <section className="md:col-span-12 rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
            Open-Meteo Forecast
          </span>
          <h2 className="text-lg font-bold tracking-tight">
            {city.name}
            {city.admin1 ? `, ${city.admin1}` : ""}
            {city.country ? ` · ${city.country}` : ""}
          </h2>
        </div>

        {/* Search City */}
        <div className="relative w-full sm:w-80">
          <form onSubmit={handleSearch} className="flex gap-1.5">
            <FastInput
              placeholder="Cari kota (misal: Jakarta, Surabaya)..."
              value={query}
              onValueChange={setQuery}
              className="h-9 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={searching}
              className="h-9 px-3"
            >
              <Search className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => refetch()}
              aria-label="Segarkan cuaca"
              className="h-9 px-2.5"
            >
              <RefreshCw className="size-3.5" />
            </Button>
          </form>

          {results.length > 0 && (
            <div className="absolute right-0 z-20 mt-1.5 w-full rounded-xl border border-border bg-popover p-1">
              {results.map((item, idx) => (
                <button
                  key={`${item.latitude}-${item.longitude}-${idx}`}
                  type="button"
                  onClick={() => selectCity(item)}
                  className="flex w-full flex-col rounded-lg px-3 py-2 text-left text-xs hover:bg-muted"
                >
                  <span className="font-semibold">{item.name}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {[item.admin1, item.country].filter(Boolean).join(", ")}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          Mengambil prakiraan cuaca dari Open-Meteo...
        </div>
      ) : isError || !current ? (
        <div className="mt-4 rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
          Gagal mengambil data cuaca. Periksa koneksi internetmu.
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Current Weather */}
          <div className="lg:col-span-5 flex items-center justify-between rounded-2xl border border-border bg-muted/40 p-4">
            <div>
              <div className="tabular-nums text-4xl font-bold tracking-tight">
                {Math.round(current.temperature_2m)}°C
              </div>
              <p className="mt-1 text-sm font-medium">{meta.label}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Terasa {Math.round(current.apparent_temperature)}°C · Lembap{" "}
                {current.relative_humidity_2m}% · Angin{" "}
                {Math.round(current.wind_speed_10m)} km/j
              </p>
            </div>
            <div className="flex size-16 items-center justify-center rounded-2xl border border-border bg-card">
              <WeatherIcon icon={meta.icon} className="size-8" />
            </div>
          </div>

          {/* 5-Day Forecast */}
          <div className="lg:col-span-7 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(daily?.time || []).map((day, idx) => {
              const dayMeta = describeWeatherCode(daily.weather_code[idx]);
              const label = new Date(`${day}T00:00:00`).toLocaleDateString(
                "id-ID",
                { weekday: "short", day: "numeric" },
              );
              return (
                <div
                  key={day}
                  className="flex flex-col items-center justify-between rounded-2xl border border-border p-3 text-center"
                >
                  <span className="text-xs font-medium">{label}</span>
                  <WeatherIcon icon={dayMeta.icon} className="my-2 size-5" />
                  <div className="tabular-nums text-xs">
                    <span className="font-bold">
                      {Math.round(daily.temperature_2m_max[idx])}°
                    </span>
                    <span className="text-muted-foreground">
                      {" "}
                      / {Math.round(daily.temperature_2m_min[idx])}°
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

function LocalShareRedirectCard() {
  return (
    <section className="md:col-span-12 rounded-2xl border border-foreground bg-foreground p-5 text-background">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-background/25 bg-background/10">
            <Wifi className="size-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold tracking-tight">
                Local Share (Wi-Fi)
              </h2>
              <Badge
                variant="outline"
                className="border-background/30 text-background text-[10px] uppercase"
              >
                Tanpa Kabel USB
              </Badge>
            </div>
            <p className="text-xs opacity-80">
              Kirim gambar, video, dokumen, dan teks langsung antar Linux PC &
              Android dalam satu jaringan Wi-Fi yang sama.
            </p>
          </div>
        </div>

        <Button
          asChild
          variant="outline"
          className="h-9 shrink-0 gap-1.5 border-background/30 bg-background text-foreground hover:bg-background/90"
        >
          <Link to="/tools/local-share">
            <span>Buka Local Share</span>
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>
    </section>
  );
}

export default function ToolsPage() {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Utilitas Harian
        </p>
        <h1 className="text-2xl font-bold tracking-tight">Tools & Widgets</h1>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <LocalShareRedirectCard />
        <DigitalClockCard />
        <StopwatchCard />
        <CalculatorCard />
        <PasswordGeneratorCard />
        <WeatherCard />
      </div>
    </div>
  );
}
