import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { ref, onValue } from "firebase/database";
import { useRegisterSW } from "virtual:pwa-register/react";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  Clock,
  Download,
  Fan,
  Gauge,
  Droplets,
  LogOut,
  Sun,
  Moon,
  Minus,
  Plus,
  Power,
  Radio,
  Settings,
  SlidersHorizontal,
  Snowflake,
  Thermometer,
  Trash2,
  Wifi,
  WifiOff,
  X,
  Zap,
  BarChart3,
} from "lucide-react";
import { auth, clearPrivateCache, configured, db, mutate } from "./firebase";
import {
  chartDays,
  csv,
  decimal,
  defaultClimate,
  fanLabels,
  fresh,
  freshController,
  localDate,
  mappingKey,
  millis,
  modeLabels,
  money,
  type Climate,
  type Command,
  type Device,
  type Mapping,
  type Preferences,
  type Schedule,
} from "./domain";
import { useEnergy, snapshotRows } from "./store";
import { makeDemo } from "./demo";
import ButtonMapping, { remoteButtons } from "./ButtonMapping";
import EnergyHistory from "./EnergyHistory";
import { DeleteForm, ControllerLink } from "./DeviceActions";
import { syncAndroidSession, testAndroidNotification } from "./android";
const pages = [
  { id: "control", label: "Control", icon: Thermometer },
  { id: "metricas", label: "Métricas", icon: BarChart3 },
  { id: "equipos", label: "Equipos", icon: Fan },
  { id: "ajustes", label: "Ajustes", icon: Settings },
];
const days = ["D", "L", "M", "M", "J", "V", "S"];
function DeviceDetails({
  device,
  demo,
  uid,
  disabled,
  close,
  saveDevice,
  action,
  error,
  schedules,
}: {
  device: Device;
  demo: boolean;
  uid: string | null;
  disabled: boolean;
  close: () => void;
  saveDevice: (d: Device) => void;
  action: (a: string, p: unknown) => Promise<boolean>;
  error?: string;
  schedules: Schedule[];
}) {
  const [tab, setTab] = useState("mapping");
  const [deleting, setDeleting] = useState(false);
  const [addingSchedule, setAddingSchedule] = useState(false);
  return (
    <Modal title={device.name} close={close} error={error}>
      <div className="segmented detail-tabs">
        <button
          className={tab === "schedules" ? "active" : ""}
          onClick={() => setTab("schedules")}
        >
          <CalendarClock size={16} /> Horarios
        </button>
        <button
          className={tab === "mapping" ? "active" : ""}
          onClick={() => setTab("mapping")}
        >
          Mapeo del control
        </button>
        <button
          className={tab === "device" ? "active" : ""}
          onClick={() => setTab("device")}
        >
          Equipo
        </button>
      </div>
      {tab === "mapping" ? (
        <ButtonMapping
          device={device}
          demo={demo}
          uid={uid}
          disabled={disabled}
          action={action}
        />
      ) : tab === "schedules" ? (
        <section className="device-schedules">
          <div className="panel-heading">
            <h3>Horarios de {device.name}</h3>
            <button
              className="secondary"
              disabled={disabled}
              aria-label="Añadir horario"
              onClick={() => setAddingSchedule(true)}
            >
              <Plus size={17} /> Añadir
            </button>
          </div>
          <p className="helper left">
            El ESP8266 deberá ejecutar estos horarios aunque la app esté
            cerrada. Necesita firmware compatible, conexión y señales IR
            mapeadas.
          </p>
          {addingSchedule ? (
            <>
              <button
                className="text-button"
                onClick={() => setAddingSchedule(false)}
              >
                ← Volver a horarios
              </button>
              <ScheduleForm
                devices={[device]}
                disabled={disabled}
                save={async (s) => {
                  if (await action("schedule", s)) setAddingSchedule(false);
                }}
              />
            </>
          ) : schedules.filter((s) => s.deviceId === device.id).length ? (
            schedules
              .filter((s) => s.deviceId === device.id)
              .map((s) => (
                <div className="schedule-row" key={s.id}>
                  <div>
                    <strong>
                      {s.time}{" "}
                      <span>{s.climate.power ? "Encender" : "Apagar"}</span>
                    </strong>
                    <p>{s.label}</p>
                    <div className="weekdays">
                      {days.map((d, i) => (
                        <span
                          key={i}
                          className={s.days.includes(i) ? "selected" : ""}
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="schedule-actions">
                    <button
                      className={`switch ${s.enabled ? "on" : ""}`}
                      role="switch"
                      aria-checked={s.enabled}
                      aria-label={`Activar ${s.label}`}
                      disabled={disabled}
                      onClick={() =>
                        action("toggleSchedule", {
                          id: s.id,
                          enabled: !s.enabled,
                        })
                      }
                    >
                      <i />
                    </button>
                    <button
                      className="icon-button danger"
                      aria-label={`Eliminar ${s.label}`}
                      disabled={disabled}
                      onClick={() => action("deleteSchedule", { id: s.id })}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              ))
          ) : (
            <div className="empty small">
              <CalendarClock size={30} />
              <p>Aún no hay horarios</p>
              <button
                className="secondary"
                disabled={disabled}
                onClick={() => setAddingSchedule(true)}
              >
                Crear horario
              </button>
            </div>
          )}
        </section>
      ) : (
        <>
          <DeviceForm
            value={device}
            disabled={disabled}
            save={(d) => saveDevice(d as Device)}
          />
          <ControllerLink
            device={device}
            disabled={disabled}
            demo={demo}
            action={action}
          />
          {deleting ? (
            <DeleteForm
              device={device}
              disabled={disabled}
              submit={async (payload) => {
                if (await action("deleteDevice", payload)) close();
              }}
            />
          ) : (
            <button
              className="text-button danger"
              onClick={() => setDeleting(true)}
            >
              <Trash2 size={17} />
              Eliminar aire acondicionado
            </button>
          )}
        </>
      )}
    </Modal>
  );
}
function Modal({
  title,
  children,
  close,
  error,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  error?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => {
      d?.close();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        <button className="icon-button" aria-label="Cerrar" onClick={close}>
          <X size={20} />
        </button>
      </div>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {children}
    </dialog>
  );
}
function Tag({ children, tone = "" }: { children: ReactNode; tone?: string }) {
  return <span className={`tag ${tone}`}>{children}</span>;
}
function Status({ online }: { online: boolean }) {
  return (
    <Tag tone={online ? "cyan" : "muted"}>
      {online ? <Wifi size={12} /> : <WifiOff size={12} />}{" "}
      {online ? "Conectado" : "Sin conexión"}
    </Tag>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function ClimateFields({
  value,
  change,
}: {
  value: Climate;
  change: (c: Climate) => void;
}) {
  return (
    <div className="form-grid">
      <Field label="Acción">
        <select
          value={String(value.power)}
          onChange={(e) =>
            change({ ...value, power: e.target.value === "true" })
          }
        >
          <option value="true">Encender</option>
          <option value="false">Apagar</option>
        </select>
      </Field>
      <Field label="Temperatura °C">
        <input
          type="number"
          min="16"
          max="30"
          required
          value={value.temperature}
          onChange={(e) =>
            change({ ...value, temperature: Number(e.target.value) })
          }
        />
      </Field>
      <Field label="Modo">
        <select
          value={value.mode}
          onChange={(e) =>
            change({ ...value, mode: e.target.value as Climate["mode"] })
          }
        >
          {Object.entries(modeLabels).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Ventilación">
        <select
          value={value.fan}
          onChange={(e) =>
            change({ ...value, fan: e.target.value as Climate["fan"] })
          }
        >
          {Object.entries(fanLabels).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <label className="check-row">
        <input
          type="checkbox"
          checked={value.swing}
          onChange={(e) => change({ ...value, swing: e.target.checked })}
        />
        Oscilación
      </label>
    </div>
  );
}
export default function App() {
  useEffect(() => (auth ? syncAndroidSession(auth) : undefined), []);
  const [theme, setTheme] = useState(() =>
    localStorage.getItem("espower-theme") === "light" ? "light" : "dark",
  );
  const [accountOpen, setAccountOpen] = useState(false);
  const accountMenu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("espower-theme", theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "light" ? "#f4f6fa" : "#0d0f12");
  }, [theme]);
  useEffect(() => {
    if (!accountOpen) return;
    const outside = (e: PointerEvent) => {
      if (!accountMenu.current?.contains(e.target as Node))
        setAccountOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [accountOpen]);
  const [uid, setUid] = useState<string | null>(null),
    [email, setEmail] = useState(""),
    [authReady, setAuthReady] = useState(!configured),
    [demo, setDemo] = useState(false),
    [demoData, setDemoData] = useState(makeDemo),
    [page, setPage] = useState(location.hash.slice(1) || "control"),
    [selected, setSelected] = useState(""),
    [connected, setConnected] = useState(!configured && navigator.onLine),
    [now, setNow] = useState(Date.now()),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(false),
    [modal, setModal] = useState<"notices" | "device" | "history" | null>(null),
    [details, setDetails] = useState<Device | null>(null),
    [install, setInstall] = useState<
      (Event & { prompt: () => Promise<void> }) | null
    >(null);
  const remote = useEnergy(uid, demo),
    data = demo
      ? { ...demoData, controllers: [], error: "", loading: false }
      : remote;
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => {
      setUid(u?.uid || null);
      setEmail(u?.email || "");
      setAuthReady(true);
      setSelected("");
      setDetails(null);
    });
  }, []);
  useEffect(() => {
    const hash = () =>
      setPage(
        pages.some((p) => p.id === location.hash.slice(1))
          ? location.hash.slice(1)
          : "control",
      );
    const before = (e: Event) => {
      e.preventDefault();
      setInstall(e as Event & { prompt: () => Promise<void> });
    };
    window.addEventListener("hashchange", hash);
    window.addEventListener("beforeinstallprompt", before);
    const timer = setInterval(() => setNow(Date.now()), 10000);
    const unsubscribeConnection = db
      ? onValue(
          ref(db, ".info/connected"),
          (snapshot) => setConnected(snapshot.val() === true),
          () => setConnected(false),
        )
      : undefined;
    return () => {
      clearInterval(timer);
      unsubscribeConnection?.();
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("beforeinstallprompt", before);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6500);
    return () => clearTimeout(t);
  }, [toast]);
  const device = data.devices.find((d) => d.id === selected) || data.devices[0],
    telemetry = data.telemetry.find((t) => t.id === device?.id),
    controller = data.controllers.find((t) => t.id === device?.id),
    statusNow = Date.now(),
    controlClimate = device?.controllerUid
      ? controller?.climate
      : telemetry?.climate,
    online =
      connected &&
      !demo &&
      (device?.controllerUid
        ? freshController(controller, statusNow)
        : fresh(telemetry, statusNow));
  const [draft, setDraft] = useState<Climate>(defaultClimate);
  const [operationError, setOperationError] = useState("");
  useEffect(() => setOperationError(""), [modal, details?.id]);
  const [irMappings, setIrMappings] = useState<Mapping[]>([]),
    [irReady, setIrReady] = useState(false),
    [cooldown, setCooldown] = useState(false);
  const cooldownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controlDisabled = busy || cooldown || (!demo && (!online || !irReady));
  useEffect(() => {
    setIrMappings([]);
    setIrReady(demo);
    if (!device || demo || !uid || !db) return;
    return onValue(
      ref(db, `users/${uid}/devices/${device.id}/mappings`),
      (s) => {
        setIrMappings(snapshotRows<Mapping>(s));
        setIrReady(true);
      },
      () => setToast("No se pudieron cargar los botones del control."),
    );
  }, [device?.id, demo, uid]);
  useEffect(
    () => () => {
      if (cooldownTimer.current) clearTimeout(cooldownTimer.current);
    },
    [],
  );
  function requestClimate(next: Climate, buttonId: string) {
    if (controlDisabled || !device) return;
    setDraft(next);
    setCooldown(true);
    cooldownTimer.current = setTimeout(() => setCooldown(false), 2100);
    const key = mappingKey(next),
      full = irMappings.some((x) => x.id === key);
    void act("command", {
      deviceId: device.id,
      kind: full ? "climate" : "button",
      climate: next,
      mappingId: full ? key : buttonId,
    }).then((ok) => {
      if (!ok) setDraft(controlClimate || defaultClimate);
    });
  }
  function adjustTemperature(direction: -1 | 1) {
    const temperature = Math.max(
      16,
      Math.min(30, draft.temperature + direction),
    );
    if (temperature === draft.temperature) return;
    requestClimate(
      { ...draft, temperature },
      direction < 0 ? "button_temperature_down" : "button_temperature_up",
    );
  }
  useEffect(() => {
    setDraft(controlClimate || defaultClimate);
  }, [device?.id, controlClimate]);
  async function act(action: string, payload: unknown, done?: () => void) {
    setBusy(true);
    setOperationError("");
    try {
      if (demo) {
        simulate(action, payload);
        setToast(
          "Cambio guardado en la demostración. No se envió al hardware.",
        );
      } else {
        await mutate(action, payload);
        if (action !== "command") setToast("Cambios guardados.");
      }
      done?.();
      return true;
    } catch (e) {
      setOperationError(
        e instanceof Error
          ? e.message
          : "No se pudo guardar. Intenta de nuevo.",
      );
      setToast(
        e instanceof Error ? e.message : "No se pudo completar la acción.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  function simulate(action: string, payload: unknown) {
    const p = payload as Record<string, any>;
    setDemoData((s) => {
      switch (action) {
        case "preferences":
          return { ...s, preferences: p as Preferences };
        case "clearHistory":
          return { ...s, daily: [], telemetry: [] };
        case "deleteDevice":
          return {
            ...s,
            devices: s.devices.filter((d) => d.id !== p.deviceId),
            telemetry: s.telemetry.filter((d) => d.id !== p.deviceId),
            daily: s.daily.filter((d) => d.deviceId !== p.deviceId),
            schedules: s.schedules.filter((d) => d.deviceId !== p.deviceId),
            commands: s.commands.filter((d) => d.deviceId !== p.deviceId),
          };
        case "device": {
          const d = { ...p, id: p.id || crypto.randomUUID() } as Device;
          return {
            ...s,
            devices: s.devices.some((x) => x.id === d.id)
              ? s.devices.map((x) => (x.id === d.id ? d : x))
              : [...s.devices, d],
          };
        }
        case "schedule":
          return {
            ...s,
            schedules: [
              ...s.schedules,
              { ...p, id: crypto.randomUUID() },
            ] as never[],
          };
        case "toggleSchedule":
          return {
            ...s,
            schedules: s.schedules.map((x: Schedule) =>
              x.id === p.id ? { ...x, enabled: p.enabled } : x,
            ) as never[],
          };
        case "deleteSchedule":
          return {
            ...s,
            schedules: s.schedules.filter((x: Schedule) => x.id !== p.id),
          };
        case "readNotices":
          return {
            ...s,
            notices: s.notices.map((x) => ({ ...x, read: true })),
          };
        case "command":
          return {
            ...s,
            commands: [
              {
                id: crypto.randomUUID(),
                ...p,
                status: "pending",
                createdAt: Date.now(),
                expiresAt: Date.now() + 60000,
              },
            ] as never[],
          };
        default:
          return s;
      }
    });
  }
  function exportCsv() {
    const blob = new Blob(
      [
        csv([
          [
            "Fecha",
            "Equipo",
            "Energía (kWh)",
            "Costo estimado (NIO)",
            "Tarifa aplicada (NIO/kWh)",
          ],
          ...data.daily.map((d) => [
            d.date,
            data.devices.find((x) => x.id === d.deviceId)?.name || d.deviceId,
            d.energyKwh,
            +(d.energyKwh * data.preferences.rate).toFixed(2),
            data.preferences.rate,
          ]),
        ]),
      ],
      { type: "text/csv;charset=utf-8;" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Aircontrol-Pro-consumo-${localDate()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const today = localDate(),
    month = today.slice(0, 7),
    monthly = data.daily
      .filter((d) => d.date.startsWith(month))
      .reduce((a, b) => a + b.energyKwh, 0),
    todayEnergy = data.daily
      .filter((d) => d.date === today)
      .reduce((a, b) => a + b.energyKwh, 0),
    cost = monthly * data.preferences.rate,
    unread = data.notices.filter((n) => !n.read).length;
  if (!authReady)
    return (
      <div className="login">
        <Zap size={40} />
        <p>Abriendo Aircontrol Pro…</p>
      </div>
    );
  if (!uid && !demo)
    return (
      <Login
        onDemo={() => {
          setDemoData(makeDemo());
          setDemo(true);
        }}
        notify={setToast}
        toast={toast}
      />
    );
  return (
    <>
      <header className="header">
        <a className="brand" href="#control">
          <img src="/icon.svg" alt="" />
          <span>
            ES<span className="brand-light">Power</span>
            <small>ENERGÍA & CLIMA</small>
          </span>
        </a>
        <div className="header-right">
          <span className="header-date">
            {new Intl.DateTimeFormat("es-NI", {
              timeZone: "America/Managua",
              day: "numeric",
              month: "long",
            }).format(now)}
          </span>
          <button
            className="icon-button notification-button"
            aria-label={`Notificaciones, ${unread} sin leer`}
            onClick={() => setModal("notices")}
          >
            <Bell size={20} />
            {unread > 0 && <i />}
          </button>
          <div className="account-menu" ref={accountMenu}>
            <button
              className="avatar"
              aria-label="Menú de usuario"
              aria-expanded={accountOpen}
              aria-controls="account-options"
              onClick={() => setAccountOpen(!accountOpen)}
            >
              EP
            </button>
            {accountOpen && (
              <div className="account-options" id="account-options">
                <span className="account-email">
                  {demo ? "Demostración" : email}
                </span>
                <button
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                >
                  {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
                  Modo {theme === "dark" ? "claro" : "oscuro"}
                </button>
                <button
                  onClick={async () => {
                    setAccountOpen(false);
                    try {
                      if (demo) setDemo(false);
                      else if (auth) {
                        await signOut(auth);
                        await clearPrivateCache();
                        location.reload();
                      }
                    } catch {
                      setToast("No se pudo completar el cierre de sesión.");
                    }
                  }}
                >
                  <LogOut size={17} />
                  {demo ? "Salir de demo" : "Cerrar sesión"}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <nav className="navigation" aria-label="Navegación principal">
        {pages.map((p) => (
          <a
            key={p.id}
            href={`#${p.id}`}
            aria-current={page === p.id ? "page" : undefined}
            className={page === p.id ? "active" : ""}
          >
            <p.icon size={21} />
            <span>{p.label}</span>
          </a>
        ))}
        <div className="nav-foot">
          <Zap size={15} />
          <span>Cada watt cuenta.</span>
        </div>
      </nav>
      <main className="app-main" data-page={page}>
        <div
          className="status-banner"
          style={!demo && connected ? { display: "none" } : undefined}
        >
          {demo ? (
            <>
              <Radio size={14} />
              <span>Demostración · datos de ejemplo · sin control físico</span>
            </>
          ) : !connected ? (
            <>
              <WifiOff size={14} />
              <span>
                Sin conexión · mostrando los últimos datos disponibles
              </span>
            </>
          ) : (
            <>
              <span className="status-dot" />
            </>
          )}
        </div>
        {needRefresh && (
          <div className="update-banner">
            Hay una nueva versión disponible.
            <button onClick={() => updateServiceWorker(true)}>
              Actualizar
            </button>
          </div>
        )}
        {data.error && (
          <div role="alert" className="error-banner">
            {data.error}
            <button className="secondary" onClick={() => remote.retry()}>
              Reintentar conexión
            </button>
          </div>
        )}
        {data.loading ? (
          <div className="empty">Cargando tus equipos…</div>
        ) : (
          <>
            <div className="page-heading">
              <div>
                <span className="eyebrow">
                  {page === "control"
                    ? "CONFORT BAJO CONTROL"
                    : page === "metricas"
                      ? "TU ENERGÍA, EN DETALLE"
                      : page === "equipos"
                        ? "TU RED DE CLIMATIZACIÓN"
                        : "A TU MEDIDA"}
                </span>
                <h1>
                  {pages.find((p) => p.id === page)?.label || "Control"}
                  <span className="heading-dot">.</span>
                </h1>
              </div>
              {page === "metricas" ? (
                <button
                  className="secondary compact"
                  onClick={exportCsv}
                  disabled={!data.daily.length}
                >
                  <Download size={16} />
                  <span>Exportar CSV</span>
                </button>
              ) : page === "equipos" ? (
                <button
                  className="primary compact"
                  disabled={busy || !connected}
                  onClick={() => setModal("device")}
                >
                  <Plus size={18} />
                  <span>Vincular aire</span>
                </button>
              ) : (
                <Tag tone="muted">{data.devices.length} equipos</Tag>
              )}
            </div>
            {page === "control" &&
              (device ? (
                <>
                  <div className="device-selector">
                    <div
                      className="room-tabs"
                      aria-label="Seleccionar aire acondicionado"
                    >
                      {data.devices.map((d) => (
                        <button
                          key={d.id}
                          className={d.id === device.id ? "selected" : ""}
                          aria-pressed={d.id === device.id}
                          onClick={() => setSelected(d.id)}
                        >
                          {d.room}
                        </button>
                      ))}
                    </div>
                    <button
                      className="icon-button"
                      aria-label="Configurar aire"
                      onClick={() => setDetails(device)}
                    >
                      <SlidersHorizontal size={19} />
                    </button>
                  </div>
                  <div className="control-layout">
                    <section className="panel climate-panel">
                      <div className="panel-heading">
                        <div>
                          <span className="eyebrow">{device.room}</span>
                          <h2>{device.name}</h2>
                        </div>
                        <div className="climate-heading-actions">
                          <Status online={online} />
                          <button
                            className={`power-button ${draft.power ? "is-on" : ""}`}
                            aria-label={
                              draft.power ? "Apagar equipo" : "Encender equipo"
                            }
                            aria-pressed={draft.power}
                            disabled={controlDisabled}
                            onClick={() =>
                              requestClimate(
                                { ...draft, power: !draft.power },
                                `button_power_${draft.power ? "off" : "on"}`,
                              )
                            }
                          >
                            <Power size={20} />
                          </button>
                        </div>
                      </div>
                      <div className="thermostat">
                        <div
                          className={`thermostat-ring ${draft.power ? "is-on" : ""}`}
                        >
                          <svg
                            className="dial-track"
                            viewBox="0 0 200 200"
                            role="slider"
                            aria-label="Temperatura"
                            aria-valuemin={16}
                            aria-valuemax={30}
                            aria-valuenow={draft.temperature}
                            aria-disabled={controlDisabled}
                            tabIndex={controlDisabled ? -1 : 0}
                            onClick={(event) => {
                              const bounds = event.currentTarget.getBoundingClientRect();
                              adjustTemperature(
                                event.clientX < bounds.left + bounds.width / 2
                                  ? -1
                                  : 1,
                              );
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
                                event.preventDefault();
                                adjustTemperature(-1);
                              } else if (
                                event.key === "ArrowUp" ||
                                event.key === "ArrowRight"
                              ) {
                                event.preventDefault();
                                adjustTemperature(1);
                              }
                            }}
                          >
                            <defs>
                              <linearGradient
                                id="temperatureGradient"
                                x1="100%"
                                y1="0%"
                                x2="0%"
                                y2="0%"
                              >
                                <stop
                                  offset="0%"
                                  stopColor={`hsl(${210 + (draft.temperature - 24)},100%,52%)`}
                                />
                                <stop
                                  offset="100%"
                                  stopColor={`hsl(${275 + (draft.temperature - 24) * 2},95%,55%)`}
                                />
                              </linearGradient>
                            </defs>
                            <circle
                              cx="100"
                              cy="100"
                              r="82"
                              fill="none"
                              className="dial-background"
                              strokeWidth="8"
                              strokeDasharray="386.416 128.805"
                              strokeLinecap="round"
                              transform="rotate(135 100 100)"
                            />
                            <circle
                              cx="100"
                              cy="100"
                              r="82"
                              fill="none"
                              stroke="url(#temperatureGradient)"
                              strokeWidth="8"
                              strokeLinecap="round"
                              strokeDasharray="257.611 257.611"
                              transform="rotate(180 100 100)"
                            />
                          </svg>
                          <Snowflake
                            className="dial-mode-icon"
                            size={25}
                            aria-hidden="true"
                          />
                          <span className="dial-title">Temperatura</span>
                          <div className="temperature">
                            {draft.temperature}
                            <span>°C</span>
                          </div>
                          <div
                            className={`temperature-buttons ${device.controllerUid ? "controller-linked" : "controller-unlinked"}`}
                          >
                            <button
                              aria-label="Bajar temperatura"
                              onClick={() =>
                                requestClimate(
                                  {
                                    ...draft,
                                    temperature: Math.max(
                                      16,
                                      draft.temperature - 1,
                                    ),
                                  },
                                  "button_temperature_down",
                                )
                              }
                              disabled={
                                controlDisabled || draft.temperature <= 16
                              }
                            >
                              <Minus size={19} />
                            </button>
                            <button
                              aria-label="Subir temperatura"
                              onClick={() =>
                                requestClimate(
                                  {
                                    ...draft,
                                    temperature: Math.min(
                                      30,
                                      draft.temperature + 1,
                                    ),
                                  },
                                  "button_temperature_up",
                                )
                              }
                              disabled={
                                controlDisabled || draft.temperature >= 30
                              }
                            >
                              <Plus size={19} />
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="ambient">
                        <Thermometer size={15} />
                        <span>
                          Ambiente{" "}
                          <strong>
                            {telemetry?.temperatureC !== undefined
                              ? `${decimal(telemetry.temperatureC)} °C`
                              : "—"}
                          </strong>
                        </span>
                        <span className="divider" />
                        <Droplets size={15} />
                        <strong>
                          {telemetry?.humidityPct !== undefined
                            ? `${decimal(telemetry.humidityPct)} %`
                            : "—"}
                        </strong>
                      </div>
                      <div className="mode-grid">
                        {Object.entries(modeLabels).map(([v, l]) => (
                          <button
                            className={draft.mode === v ? "chosen" : ""}
                            onClick={() =>
                              requestClimate(
                                { ...draft, mode: v as Climate["mode"] },
                                `button_mode_${v}`,
                              )
                            }
                            key={v}
                            disabled={controlDisabled}
                          >
                            {v === "cool" ? (
                              <Snowflake size={19} />
                            ) : v === "fan" ? (
                              <Fan size={19} />
                            ) : v === "dry" ? (
                              <Droplets size={19} />
                            ) : (
                              <Activity size={19} />
                            )}
                            <span>{l}</span>
                          </button>
                        ))}
                      </div>
                      <div className="control-row">
                        <div className="fan-controller">
                          <span>VENTILADOR</span>
                          <div className="fan-speeds">
                            {(["low", "medium", "high", "auto"] as const).map(
                              (v, i) => (
                                <button
                                  key={v}
                                  aria-label={`Velocidad ${fanLabels[v]}`}
                                  aria-pressed={draft.fan === v}
                                  className={draft.fan === v ? "selected" : ""}
                                  disabled={controlDisabled}
                                  onClick={() =>
                                    requestClimate(
                                      { ...draft, fan: v },
                                      `button_fan_${v}`,
                                    )
                                  }
                                >
                                  {i === 3 ? "AUTO" : i + 1}
                                </button>
                              ),
                            )}
                          </div>
                        </div>
                        <button
                          className={`swing-button ${draft.swing ? "selected" : ""}`}
                          aria-label="Oscilación"
                          aria-pressed={draft.swing}
                          disabled={controlDisabled}
                          onClick={() =>
                            requestClimate(
                              { ...draft, swing: !draft.swing },
                              `button_swing_${draft.swing ? "off" : "on"}`,
                            )
                          }
                        >
                          SWING
                        </button>
                      </div>
                      <p className="helper">
                        {busy
                          ? "Enviando ajuste…"
                          : demo
                            ? "Los cambios son simulados."
                            : online
                              ? ""
                              : "El control requiere una lectura reciente y conexión del equipo."}
                      </p>
                    </section>
                    <div className="control-side">
                      <section className="panel">
                        <div className="panel-heading">
                          <h2>
                            <Activity size={17} />
                            Lecturas del equipo
                          </h2>
                          <Tag
                            tone={demo ? "amber" : online ? "cyan" : "muted"}
                          >
                            {demo
                              ? "Ejemplo"
                              : online
                                ? "En vivo"
                                : "Última lectura"}
                          </Tag>
                        </div>
                        <div className="telemetry-grid">
                          {[
                            {
                              label: "Potencia",
                              value: telemetry?.powerW,
                              unit: "W",
                              icon: Zap,
                              color: "cyan",
                            },
                            {
                              label: "Voltaje",
                              value: telemetry?.voltageV,
                              unit: "V",
                              icon: Activity,
                              color: "blue",
                            },
                            {
                              label: "Corriente",
                              value: telemetry?.currentA,
                              unit: "A",
                              icon: Gauge,
                              color: "blue",
                            },
                            {
                              label: "Acumulado",
                              value: telemetry?.energyKwh,
                              unit: "kWh",
                              icon: BarChart3,
                              color: "cyan",
                            },
                          ].map((m) => (
                            <div className="metric-cell" key={m.label}>
                              <div className="metric-label">
                                {m.label}
                                <m.icon size={16} />
                              </div>
                              <strong className={m.color}>
                                {m.value === undefined
                                  ? "—"
                                  : decimal(
                                      m.value,
                                      m.label === "Corriente" ? 3 : 1,
                                    )}
                                <small>{m.unit}</small>
                              </strong>
                            </div>
                          ))}
                        </div>
                        <p className="helper left">
                          {telemetry
                            ? `Recibido: ${new Intl.DateTimeFormat("es-NI", { timeZone: "America/Managua", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(millis(telemetry.receivedAt))}`
                            : "A la espera de la primera medición."}
                        </p>
                      </section>
                      <div className="summary-pair">
                        <section className="summary-card energy">
                          <span>
                            <Zap size={17} />
                            CONSUMO HOY
                          </span>
                          <strong>
                            {decimal(todayEnergy, 2)}
                            <small>kWh</small>
                          </strong>
                          <p>Todos tus equipos</p>
                        </section>
                        <section className="summary-card cost">
                          <span>
                            <BarChart3 size={17} />
                            COSTO DEL MES
                          </span>
                          <strong>{money(cost)}</strong>
                          <p>Estimado · {money(data.preferences.rate)} / kWh</p>
                        </section>
                      </div>
                      <section className="panel">
                        <div className="panel-heading">
                          <h2>
                            <Clock size={17} />
                            Órdenes recientes
                          </h2>
                        </div>
                        <CommandList
                          commands={data.commands
                            .filter((c) => c.deviceId === device.id)
                            .slice(0, 4)}
                          now={now}
                        />
                      </section>
                    </div>
                  </div>
                </>
              ) : (
                <EmptyDevices add={() => setModal("device")} />
              ))}
            {page === "metricas" && (
              <Metrics
                daily={data.daily}
                devices={data.devices}
                preferences={data.preferences}
                monthly={monthly}
                cost={cost}
              />
            )}
            {page === "equipos" && (
              <>
                <div className="section-caption">
                  <span>{data.devices.length} aires vinculados</span>
                  <span>
                    <Radio size={14} /> ESP32
                  </span>
                </div>
                <div className="equipment-grid">
                  {data.devices.map((d) => {
                    const t = data.telemetry.find((x) => x.id === d.id),
                      ir = data.controllers.find((x) => x.id === d.id),
                      climate = d.controllerUid ? ir?.climate : t?.climate,
                      isOnline = !demo && connected && (d.controllerUid
                        ? freshController(ir, now)
                        : fresh(t, now));
                    return (
                      <section className="panel equipment" key={d.id}>
                        <div className="panel-heading">
                          <div className="equipment-title">
                            <div className="equipment-icon">
                              <Fan size={24} />
                            </div>
                            <div>
                              <h2>{d.name}</h2>
                              <p>
                                {d.room} · {d.brand}
                              </p>
                            </div>
                          </div>
                          <Status online={isOnline} />
                        </div>
                        <div className="equipment-state">
                          <Tag tone={climate?.power ? "cyan" : "muted"}>
                            {climate?.power ? (
                              <Snowflake size={13} />
                            ) : (
                              <Power size={13} />
                            )}{" "}
                            {climate
                              ? `${climate.power ? modeLabels[climate.mode] : "Apagado"} · ${climate.temperature} °C`
                              : "Sin estado confirmado"}
                          </Tag>
                          <span>{d.model}</span>
                        </div>
                        <div className="equipment-values">
                          <div>
                            <span>Potencia</span>
                            <strong>
                              {t ? decimal(t.powerW) : "—"} <small>W</small>
                            </strong>
                          </div>
                          <div>
                            <span>Voltaje</span>
                            <strong>
                              {t ? decimal(t.voltageV) : "—"} <small>V</small>
                            </strong>
                          </div>
                          <div>
                            <span>Corriente</span>
                            <strong>
                              {t ? decimal(t.currentA, 2) : "—"}{" "}
                              <small>A</small>
                            </strong>
                          </div>
                        </div>
                        <div className="equipment-actions">
                          <button
                            className="secondary"
                            onClick={() => {
                              setSelected(d.id);
                              location.hash = "control";
                            }}
                          >
                            <Thermometer size={16} />
                            Control
                          </button>
                          <button
                            className="secondary"
                            onClick={() => setDetails(d)}
                          >
                            <Settings size={16} />
                            Configuración
                          </button>
                        </div>
                      </section>
                    );
                  })}
                </div>
                {!data.devices.length && (
                  <EmptyDevices add={() => setModal("device")} />
                )}
                <div className="info-strip">
                  <Radio size={22} />
                  <div>
                    <strong>Vinculación por identificador</strong>
                    <p>
                      Registra el identificador de tu ESP32. La conexión física
                      se completa con el firmware.
                    </p>
                  </div>
                </div>
              </>
            )}
            {page === "ajustes" && (
              <>
                <div className="settings-layout">
                  <section className="panel">
                    <h2>Historial y mediciones</h2>
                    <p className="helper left">
                      Borra los registros de consumo con confirmación de tu
                      contraseña.
                    </p>
                    <button
                      className="text-button danger"
                      disabled={busy || !connected}
                      onClick={() => setModal("history")}
                    >
                      Eliminar historial y mediciones
                    </button>
                  </section>
                  <PreferencesForm
                    value={data.preferences}
                    save={(p) => act("preferences", p)}
                    disabled={busy || !connected}
                  />
                </div>
                <section className="panel account-panel">
                  <div>
                    <h2>Cuenta y aplicación</h2>
                    <p>{demo ? "Sesión de demostración" : email}</p>
                  </div>
                  <div className="account-actions">
                    {install && (
                      <button
                        className="secondary"
                        onClick={async () => {
                          await install.prompt();
                          setInstall(null);
                        }}
                      >
                        <ArrowDownToLine size={16} />
                        Instalar app
                      </button>
                    )}
                    <button
                      className="secondary"
                      onClick={async () => {
                        try {
                          if (demo) setDemo(false);
                          else if (auth) {
                            await signOut(auth);
                            try {
                              await clearPrivateCache();
                            } catch {
                              setToast(
                                "Sesión cerrada. Cierra otras pestañas para limpiar todos los datos locales.",
                              );
                            }
                            location.reload();
                          }
                        } catch {
                          setToast("No se pudo cerrar la sesión.");
                        }
                      }}
                    >
                      <LogOut size={16} />
                      {demo ? "Salir de demo" : "Cerrar sesión"}
                    </button>
                  </div>
                </section>
                <p className="footer-note">
                  Aircontrol Pro 1.0 · Español · Nicaragua · Historial de{" "}
                  {data.preferences.retentionMonths} meses
                </p>
              </>
            )}
          </>
        )}
      </main>
      {toast && (
        <div role="status" className="toast">
          <Check size={18} />
          <span>{toast}</span>
          <button aria-label="Cerrar aviso" onClick={() => setToast("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {modal === "notices" && (
        <Modal title="Notificaciones" close={() => setModal(null)}>
          <button
            className="text-button"
            disabled={!unread || busy || !connected}
            onClick={() => act("readNotices", {})}
          >
            Marcar como leídas
          </button>
          <div className="notice-list">
            {data.notices.length ? (
              data.notices.map((n) => (
                <article
                  className={`notice ${n.read ? "" : "unread"}`}
                  key={n.id}
                >
                  <Bell size={19} />
                  <div>
                    <h3>{n.title}</h3>
                    <p>{n.body}</p>
                    <small>
                      {new Intl.DateTimeFormat("es-NI", {
                        timeZone: "America/Managua",
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(millis(n.createdAt))}
                    </small>
                  </div>
                </article>
              ))
            ) : (
              <div className="empty small">
                <Bell size={32} />
                <p>No tienes notificaciones</p>
              </div>
            )}
          </div>
        </Modal>
      )}
      {modal === "device" && (
        <Modal
          title="Vincular aire acondicionado"
          close={() => setModal(null)}
          error={operationError}
        >
          <DeviceForm
            disabled={busy || !connected}
            save={(p) => act("device", p, () => setModal(null))}
          />
        </Modal>
      )}
      {modal === "history" && (
        <Modal
          title="Eliminar historial y mediciones"
          close={() => setModal(null)}
          error={operationError}
        >
          <DeleteForm
            disabled={busy || !connected}
            submit={(p) => act("clearHistory", p, () => setModal(null))}
          />
        </Modal>
      )}
      {details && (
        <DeviceDetails
          schedules={data.schedules}
          device={data.devices.find((d) => d.id === details.id) || details}
          error={operationError}
          demo={demo}
          uid={uid}
          disabled={busy || !connected}
          close={() => setDetails(null)}
          saveDevice={(p) => act("device", p, () => setDetails(null))}
          action={(a, p) => act(a, p)}
        />
      )}
    </>
  );
}
function Login({
  onDemo,
  notify,
  toast,
}: {
  onDemo: () => void;
  notify: (s: string) => void;
  toast: string;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!auth) return;
    setBusy(true);
    setError("");
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch {
      setError(
        "No se pudo iniciar sesión. Revisa tus credenciales y tu conexión.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <section className="login-card">
        <div className="login-brand">
          <img src="/icon.svg" alt="" />
          <h1>Aircontrol Pro</h1>
        </div>
        <h2>Iniciar sesión</h2>
        <form onSubmit={submit}>
          <Field label="Correo electrónico">
            <input
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@correo.com"
            />
          </Field>
          <Field label="Contraseña">
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tu contraseña"
            />
          </Field>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <button
            className="primary wide"
            disabled={busy || !configured}
            title={!configured ? "Acceso no disponible todavía" : undefined}
          >
            {busy ? "Ingresando…" : "Ingresar"}
            <ArrowRight size={18} />
          </button>
        </form>
        <button
          className="text-button"
          disabled={!configured || !email || busy}
          onClick={async () => {
            if (!auth) return;
            setBusy(true);
            try {
              await sendPasswordResetEmail(auth, email.trim());
              notify(
                "Si el correo corresponde a una cuenta, recibirás instrucciones para recuperar el acceso.",
              );
            } catch {
              notify(
                "No se pudo solicitar la recuperación. Revisa el correo y tu conexión.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          Recuperar contraseña
        </button>
        {import.meta.env.DEV && (
          <button className="secondary wide" onClick={onDemo}>
            Explorar demostración
            <ArrowRight size={16} />
          </button>
        )}
        {toast && <p role="status">{toast}</p>}
      </section>
    </main>
  );
}
function EmptyDevices({ add }: { add: () => void }) {
  return (
    <div className="empty">
      <Fan size={42} />
      <h2>Tu primer aire, aquí</h2>
      <p>
        Vincula un equipo para configurar su control y empezar a recibir
        mediciones.
      </p>
      <button className="primary" onClick={add}>
        <Plus size={18} />
        Vincular aire
      </button>
    </div>
  );
}
function CommandList({ commands, now }: { commands: Command[]; now: number }) {
  const labels = {
    pending: "Esperando equipo",
    acknowledged: "Confirmada",
    failed: "Fallida",
    expired: "Expirada",
  };
  return commands.length ? (
    <div className="command-list">
      {commands.map((c) => {
        const state =
          c.status === "pending" && millis(c.expiresAt) < now
            ? "expired"
            : c.status;
        return (
          <div className="command-row" key={c.id}>
            <div>
              <strong>
                {c.kind === "button"
                  ? c.label ||
                    remoteButtons.find((b) => b.id === c.mappingId)?.label ||
                    "Botón del control"
                  : c.kind === "learn"
                    ? "Aprender control"
                    : c.climate?.power
                      ? `Encender · ${c.climate.temperature} °C`
                      : "Apagar"}
              </strong>
              <small>
                {new Intl.DateTimeFormat("es-NI", {
                  timeZone: "America/Managua",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(millis(c.createdAt))}
                {c.error ? ` · ${c.error}` : ""}
              </small>
            </div>
            <Tag
              tone={
                state === "acknowledged"
                  ? "cyan"
                  : state === "pending"
                    ? "amber"
                    : "muted"
              }
            >
              {labels[state]}
            </Tag>
          </div>
        );
      })}
    </div>
  ) : (
    <div className="empty small">
      <p>Sin órdenes recientes</p>
    </div>
  );
}
function Metrics({
  daily,
  devices,
  preferences,
  monthly,
  cost,
}: {
  daily: ReturnType<typeof useEnergy>["daily"];
  devices: Device[];
  preferences: Preferences;
  monthly: number;
  cost: number;
}) {
  const percent =
    preferences.budget > 0 ? (cost / preferences.budget) * 100 : 0;
  return (
    <>
      <div className="metric-overview">
        <section className="panel">
          <span className="eyebrow">ENERGÍA ESTE MES</span>
          <strong>
            {decimal(monthly, 2)}
            <small>kWh</small>
          </strong>
          <p>Consumo registrado</p>
        </section>
        <section className="panel">
          <span className="eyebrow">COSTO ESTIMADO</span>
          <strong>{money(cost)}</strong>
          <p>Tarifa actual: {money(preferences.rate)} / kWh</p>
        </section>
        <section className="panel">
          <span className="eyebrow">PRESUPUESTO UTILIZADO</span>
          <strong className={percent >= 100 ? "amber" : "cyan"}>
            {decimal(percent)}
            <small>%</small>
          </strong>
          <p>Meta mensual: {money(preferences.budget)}</p>
        </section>
      </div>
      <EnergyHistory daily={daily} rate={preferences.rate} devices={devices} />
      <div className="metrics-lower">
        <section className="panel">
          <div className="panel-heading">
            <h2>Desglose por equipos</h2>
            <Tag tone="muted">Este mes</Tag>
          </div>
          {devices.map((d) => {
            const v = daily
              .filter(
                (x) =>
                  x.deviceId === d.id &&
                  x.date.startsWith(localDate().slice(0, 7)),
              )
              .reduce((a, b) => a + b.energyKwh, 0);
            return (
              <div className="breakdown" key={d.id}>
                <div className="equipment-icon">
                  <Fan size={19} />
                </div>
                <div>
                  <strong>{d.name}</strong>
                  <div className="progress">
                    <i
                      style={{ width: `${monthly ? (v / monthly) * 100 : 0}%` }}
                    />
                  </div>
                </div>
                <div>
                  <strong>{decimal(v, 2)} kWh</strong>
                  <small>{money(v * preferences.rate)}</small>
                </div>
              </div>
            );
          })}
          {!devices.length && <p className="helper">Sin equipos vinculados.</p>}
        </section>
        <section className="panel budget-panel">
          <div className="panel-heading">
            <h2>Tu presupuesto</h2>
            <Gauge size={20} />
          </div>
          <strong className="budget-number">
            {money(Math.max(0, preferences.budget - cost))}
          </strong>
          <p>
            {cost > preferences.budget
              ? "Presupuesto superado"
              : "Disponibles este mes"}
          </p>
          <div className="progress">
            <i
              className={percent >= 100 ? "warning" : ""}
              style={{ width: `${Math.min(percent, 100)}%` }}
            />
          </div>
          <div className="between">
            <span>{money(cost)}</span>
            <span>{money(preferences.budget)}</span>
          </div>
          <p className="helper left">
            Costos orientativos calculados con tu tarifa actual. No incluyen
            cargos adicionales de la factura.
          </p>
          <a className="text-link" href="#ajustes">
            Ajustar presupuesto <ArrowRight size={15} />
          </a>
        </section>
      </div>
    </>
  );
}
function PreferencesForm({
  value,
  save,
  disabled,
}: {
  value: Preferences;
  save: (p: Preferences) => void;
  disabled: boolean;
}) {
  const [p, setP] = useState(value);
  useEffect(() => setP(value), [value]);
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>
          <SlidersHorizontal size={18} />
          Tarifa y presupuesto
        </h2>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(p);
        }}
      >
        <div className="form-grid">
          <Field label="Tarifa · C$ / kWh">
            <input
              type="number"
              min="0.01"
              max="1000"
              step="0.01"
              required
              value={p.rate}
              onChange={(e) => setP({ ...p, rate: Number(e.target.value) })}
            />
          </Field>
          <Field label="Presupuesto mensual · C$">
            <input
              type="number"
              min="1"
              max="10000000"
              step="0.01"
              required
              value={p.budget}
              onChange={(e) => setP({ ...p, budget: Number(e.target.value) })}
            />
          </Field>
          <Field label="Alerta de potencia · W">
            <input
              type="number"
              min="1"
              max="100000"
              required
              value={p.powerLimit}
              onChange={(e) =>
                setP({ ...p, powerLimit: Number(e.target.value) })
              }
            />
          </Field>
          <Field label="Conservar historial">
            <select
              value={p.retentionMonths}
              onChange={(e) =>
                setP({ ...p, retentionMonths: Number(e.target.value) })
              }
            >
              {[1, 3, 6, 12].map((v) => (
                <option key={v} value={v}>
                  {v} meses
                </option>
              ))}
            </select>
          </Field>
        </div>
        <label className="check-row">
          <input
            type="checkbox"
            checked={p.alertsEnabled}
            onChange={(e) => setP({ ...p, alertsEnabled: e.target.checked })}
          />
          {window.ESPowerAndroid
            ? "Alertas de la app y avisos de Android"
            : "Alertas dentro de la app"}
        </label>
        <p className="helper left">
          Recibirás avisos de presupuesto, potencia y órdenes fallidas. Zona
          horaria: Nicaragua.
        </p>
        {window.ESPowerAndroid && (
          <div className="android-alert-options">
            <p className="helper left">
              Android revisa consumo, conexión y horarios aproximadamente cada
              15 minutos. El ahorro de batería puede retrasar los avisos.
            </p>
            <button
              type="button"
              className="secondary"
              onClick={testAndroidNotification}
            >
              <Bell size={16} />
              Probar notificación
            </button>
          </div>
        )}
        <button className="primary wide" disabled={disabled}>
          <Check size={17} />
          Guardar ajustes
        </button>
      </form>
    </section>
  );
}
function DeviceForm({
  value,
  save,
  disabled,
}: {
  value?: Device;
  save: (d: Omit<Device, "id"> & { id?: string }) => void;
  disabled: boolean;
}) {
  const [d, setD] = useState(
    value || { name: "", room: "", brand: "", model: "", hardwareId: "" },
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save({
          name: d.name,
          room: d.room,
          brand: d.brand,
          model: d.model,
          hardwareId: d.hardwareId,
          ...("id" in d ? { id: d.id } : {}),
        });
      }}
    >
      <p className="helper left">
        Puedes registrar el aire ahora y conectar la ESP32 después.
      </p>
      <Field label="Nombre del aire">
        <input
          required
          maxLength={80}
          value={d.name}
          onChange={(e) => setD({ ...d, name: e.target.value })}
          placeholder="Aire de la sala"
        />
      </Field>
      <Field label="Ubicación">
        <input
          required
          maxLength={80}
          value={d.room}
          onChange={(e) => setD({ ...d, room: e.target.value })}
          placeholder="Sala de estar"
        />
      </Field>
      <div className="form-grid">
        <Field label="Marca">
          <input
            required
            maxLength={60}
            value={d.brand}
            onChange={(e) => setD({ ...d, brand: e.target.value })}
          />
        </Field>
        <Field label="Modelo">
          <input
            maxLength={100}
            value={d.model}
            onChange={(e) => setD({ ...d, model: e.target.value })}
          />
        </Field>
      </div>
      <Field label="Identificador ESP32 (opcional)">
        <input
          minLength={3}
          maxLength={80}
          pattern="[a-zA-Z0-9_\-]+"
          readOnly={!!value}
          value={d.hardwareId}
          onChange={(e) => setD({ ...d, hardwareId: e.target.value })}
          placeholder="ESP-0001"
        />
      </Field>
      {!value && (
        <p className="helper left">
          Si lo dejas vacío, se asignará un identificador al guardar.
        </p>
      )}
      <button className="primary wide" disabled={disabled}>
        {value ? "Guardar equipo" : "Vincular equipo"}
        <ArrowRight size={17} />
      </button>
    </form>
  );
}
function ScheduleForm({
  devices,
  save,
  disabled,
}: {
  devices: Device[];
  save: (s: Omit<Schedule, "id">) => void;
  disabled: boolean;
}) {
  const [s, setS] = useState<Omit<Schedule, "id">>({
    deviceId: devices[0]?.id || "",
    label: "",
    time: "22:00",
    days: [1, 2, 3, 4, 5],
    enabled: true,
    climate: { ...defaultClimate, power: true },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (s.days.length) save(s);
      }}
    >
      <Field label="Nombre">
        <input
          required
          maxLength={80}
          value={s.label}
          onChange={(e) => setS({ ...s, label: e.target.value })}
          placeholder="Descanso nocturno"
        />
      </Field>
      <div className="form-grid">
        <Field label="Equipo">
          <select
            value={s.deviceId}
            onChange={(e) => setS({ ...s, deviceId: e.target.value })}
          >
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Hora · Nicaragua">
          <input
            type="time"
            required
            value={s.time}
            onChange={(e) => setS({ ...s, time: e.target.value })}
          />
        </Field>
      </div>
      <span className="eyebrow">DÍAS DE LA SEMANA</span>
      <div className="day-picker">
        {days.map((d, i) => (
          <button
            type="button"
            aria-label={
              [
                "Domingo",
                "Lunes",
                "Martes",
                "Miércoles",
                "Jueves",
                "Viernes",
                "Sábado",
              ][i]
            }
            aria-pressed={s.days.includes(i)}
            className={s.days.includes(i) ? "selected" : ""}
            key={i}
            onClick={() =>
              setS({
                ...s,
                days: s.days.includes(i)
                  ? s.days.filter((x) => x !== i)
                  : [...s.days, i],
              })
            }
          >
            {d}
          </button>
        ))}
      </div>
      <ClimateFields
        value={s.climate}
        change={(climate) => setS({ ...s, climate })}
      />
      <p className="helper left">
        Guarda primero el código infrarrojo correspondiente a este estado en la
        configuración del aire.
      </p>
      <button className="primary wide" disabled={disabled || !s.days.length}>
        Guardar horario
        <CalendarClock size={17} />
      </button>
    </form>
  );
}
