import { useEffect, useState } from "react";
import {
  onValue,
  ref,
  query,
  orderByChild,
  limitToLast,
  startAt,
  type DataSnapshot,
} from "firebase/database";
import { db, reconnectDatabase } from "./firebase";
import {
  defaults,
  localDate,
  type Device,
  type Telemetry,
  type ControllerStatus,
  type Daily,
  type Preferences,
  type Notice,
  type Schedule,
  type Command,
} from "./domain";
export function snapshotRows<T>(s: DataSnapshot): T[] {
  const rows: T[] = [];
  s.forEach((child) => {
    rows.push({ id: child.key, ...child.val() });
  });
  return rows;
}
export function useEnergy(uid: string | null, demo: boolean) {
  const [retryKey, setRetryKey] = useState(0);
  const [devices, setDevices] = useState<Device[]>([]),
    [telemetry, setTelemetry] = useState<Telemetry[]>([]),
    [controllers, setControllers] = useState<ControllerStatus[]>([]),
    [daily, setDaily] = useState<Daily[]>([]),
    [preferences, setPreferences] = useState<Preferences>(defaults),
    [notices, setNotices] = useState<Notice[]>([]),
    [schedules, setSchedules] = useState<Schedule[]>([]),
    [commands, setCommands] = useState<Command[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  useEffect(() => {
    setDevices([]);
    setTelemetry([]);
    setControllers([]);
    setDaily([]);
    setNotices([]);
    setSchedules([]);
    setCommands([]);
    setPreferences(defaults);
    setError("");
    if (!uid || demo || !db) return;
    const key = `espower-cache-${uid}`;
    let cache: Record<string, any> = {};
    try {
      cache = JSON.parse(localStorage.getItem(key) || "{}");
    } catch {}
    if (!navigator.onLine) {
      setDevices(cache.devices || []);
      setTelemetry(cache.telemetry || []);
      setControllers(cache.controllers || []);
      setDaily(cache.daily || []);
      setPreferences(cache.preferences || defaults);
      setNotices(cache.notices || []);
      setSchedules(cache.schedules || []);
      setCommands(cache.commands || []);
    }
    setLoading(navigator.onLine);
    let receivedDevices = false;
    const transportTimer = setTimeout(() => {
      if (!receivedDevices && navigator.onLine) reconnectDatabase(true);
    }, 10000);
    const loadTimer = setTimeout(() => {
      if (!receivedDevices) {
        setLoading(false);
        setError(
          "No se pudo conectar con la base de datos. Reintenta o comprueba la conexión de este dispositivo.",
        );
      }
    }, 25000);
    const remember = (k: string, v: unknown) => {
      cache[k] = v;
      try {
        localStorage.setItem(key, JSON.stringify(cache));
      } catch {}
    };
    const fail = (e: Error) => {
      clearTimeout(transportTimer);
      clearTimeout(loadTimer);
      setError(
        /permission/i.test(e.message)
          ? "Esta cuenta aún no tiene acceso a la base. Solicita que se habilite su UID."
          : "No se pudieron cargar los datos. Verifica tu acceso y conexión.",
      );
      setLoading(false);
    };
    const base = `users/${uid}`,
      since = new Date();
    since.setUTCMonth(since.getUTCMonth() - 12);
    const subs = [
      onValue(
        ref(db, `${base}/controllers`),
        (s) => {
          const rows = snapshotRows<ControllerStatus>(s);
          setControllers(rows);
          remember("controllers", rows);
        },
        fail,
      ),
      onValue(
        query(ref(db, `${base}/devices`), orderByChild("name")),
        (s) => {
          receivedDevices = true;
          clearTimeout(transportTimer);
          clearTimeout(loadTimer);
          setError("");
          const rows = snapshotRows<Device>(s);
          setDevices(rows);
          remember("devices", rows);
          setLoading(false);
        },
        fail,
      ),
      onValue(
        ref(db, `${base}/telemetry`),
        (s) => {
          const rows = snapshotRows<Telemetry>(s);
          setTelemetry(rows);
          remember("telemetry", rows);
        },
        fail,
      ),
      onValue(
        query(
          ref(db, `${base}/daily`),
          orderByChild("date"),
          startAt(localDate(since)),
        ),
        (s) => {
          const rows = snapshotRows<Daily>(s);
          setDaily(rows);
          remember("daily", rows);
        },
        fail,
      ),
      onValue(
        ref(db, `${base}/settings/preferences`),
        (s) => {
          const p = s.val() || defaults;
          setPreferences(p);
          remember("preferences", p);
        },
        fail,
      ),
      onValue(
        query(
          ref(db, `${base}/notifications`),
          orderByChild("createdAt"),
          limitToLast(100),
        ),
        (s) => {
          const rows = snapshotRows<Notice>(s).reverse();
          setNotices(rows);
          remember("notices", rows);
        },
        fail,
      ),
      onValue(
        ref(db, `${base}/schedules`),
        (s) => {
          const rows = snapshotRows<Schedule>(s);
          setSchedules(rows);
          remember("schedules", rows);
        },
        fail,
      ),
      onValue(
        query(
          ref(db, `${base}/commands`),
          orderByChild("createdAt"),
          limitToLast(40),
        ),
        (s) => {
          const rows = snapshotRows<Command>(s).reverse();
          setCommands(rows);
          remember("commands", rows);
        },
        fail,
      ),
    ];
    return () => {
      clearTimeout(transportTimer);
      clearTimeout(loadTimer);
      subs.forEach((u) => u());
    };
  }, [uid, demo, retryKey]);
  return {
    devices,
    telemetry,
    controllers,
    daily,
    preferences,
    notices,
    schedules,
    commands,
    error,
    loading,
    retry: () => {
      reconnectDatabase(true);
      setRetryKey((key) => key + 1);
    },
  };
}
