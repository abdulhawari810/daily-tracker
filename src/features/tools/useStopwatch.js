import { useEffect, useState } from "react";

const STORAGE_KEY = "daily-tracker-stopwatch-v1";
const CHANNEL_NAME = "daily-tracker-stopwatch-sync";

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        isRunning: false,
        accumulatedMs: 0,
        startedAt: null,
        laps: [],
      };
    }
    const parsed = JSON.parse(raw);
    return {
      isRunning: Boolean(parsed.isRunning),
      accumulatedMs: Number(parsed.accumulatedMs || 0),
      startedAt: parsed.startedAt ? Number(parsed.startedAt) : null,
      laps: Array.isArray(parsed.laps) ? parsed.laps : [],
    };
  } catch {
    return {
      isRunning: false,
      accumulatedMs: 0,
      startedAt: null,
      laps: [],
    };
  }
}

function writeState(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  try {
    const bc = new BroadcastChannel(CHANNEL_NAME);
    bc.postMessage(next);
    bc.close();
  } catch {
    // ignore
  }
}

export function formatStopwatch(ms) {
  const safe = Math.max(0, Math.floor(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const centiseconds = Math.floor((safe % 1000) / 10);

  const pad = (n) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(centiseconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}.${pad(centiseconds)}`;
}

export function useSharedStopwatch() {
  const [state, setState] = useState(readState);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) {
        setState(readState());
      }
    };
    window.addEventListener("storage", onStorage);

    let bc = null;
    try {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (e) => {
        if (e.data) setState(e.data);
      };
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener("storage", onStorage);
      if (bc) bc.close();
    };
  }, []);

  useEffect(() => {
    if (!state.isRunning) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 50);
    return () => window.clearInterval(id);
  }, [state.isRunning]);

  const elapsedMs =
    state.accumulatedMs +
    (state.isRunning && state.startedAt ? Math.max(0, now - state.startedAt) : 0);

  const start = () => {
    const current = readState();
    if (current.isRunning) return;
    const ts = Date.now();
    const next = { ...current, isRunning: true, startedAt: ts };
    setNow(ts);
    setState(next);
    writeState(next);
  };

  const pause = () => {
    const current = readState();
    if (!current.isRunning) return;
    const ts = Date.now();
    const extra = current.startedAt ? Math.max(0, ts - current.startedAt) : 0;
    const next = {
      ...current,
      isRunning: false,
      accumulatedMs: current.accumulatedMs + extra,
      startedAt: null,
    };
    setNow(ts);
    setState(next);
    writeState(next);
  };

  const toggle = () => {
    if (state.isRunning) pause();
    else start();
  };

  const reset = () => {
    const next = {
      isRunning: false,
      accumulatedMs: 0,
      startedAt: null,
      laps: [],
    };
    setState(next);
    writeState(next);
  };

  const lap = () => {
    const current = readState();
    const ts = Date.now();
    const total =
      current.accumulatedMs +
      (current.isRunning && current.startedAt
        ? Math.max(0, ts - current.startedAt)
        : 0);
    if (total <= 0) return;
    const prevTotal = current.laps[0]?.totalMs ?? 0;
    const next = {
      ...current,
      laps: [
        {
          id: ts,
          index: current.laps.length + 1,
          totalMs: total,
          splitMs: Math.max(0, total - prevTotal),
        },
        ...current.laps.slice(0, 29),
      ],
    };
    setState(next);
    writeState(next);
  };

  return {
    isRunning: state.isRunning,
    elapsedMs,
    laps: state.laps,
    start,
    pause,
    toggle,
    reset,
    lap,
  };
}
