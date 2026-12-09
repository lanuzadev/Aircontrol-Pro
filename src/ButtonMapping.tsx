import { useEffect, useRef, useState } from "react";
import { ref, onValue } from "firebase/database";
import { snapshotRows } from "./store";
import {
  Plus,
  Power,
  Thermometer,
  Snowflake,
  Fan,
  Radio,
  Check,
  Trash2,
  ChevronRight,
  X,
  SlidersHorizontal,
  Zap,
  Moon,
  Timer,
} from "lucide-react";
import { db, mutate } from "./firebase";
import {
  defaultClimate,
  mappingKey,
  type Device,
  type Mapping,
  type Climate,
} from "./domain";
export const remoteButtons = [
  { id: "button_power_on", label: "Encender", icon: Power },
  { id: "button_power_off", label: "Apagar", icon: Power },
  { id: "button_temperature_up", label: "Temperatura +", icon: Plus },
  { id: "button_temperature_down", label: "Temperatura −", icon: Thermometer },
  { id: "button_mode_cool", label: "Frío", icon: Snowflake },
  { id: "button_mode_dry", label: "Secado", icon: Snowflake },
  { id: "button_mode_fan", label: "Ventilación", icon: Fan },
  { id: "button_mode_auto", label: "Modo automático", icon: Fan },
  { id: "button_fan_low", label: "Velocidad 1", icon: Fan },
  { id: "button_fan_medium", label: "Velocidad 2", icon: Fan },
  { id: "button_fan_high", label: "Velocidad 3", icon: Fan },
  { id: "button_fan_auto", label: "Ventilador auto", icon: Fan },
  {
    id: "button_swing_on",
    label: "Oscilación activada",
    icon: SlidersHorizontal,
  },
  {
    id: "button_swing_off",
    label: "Oscilación desactivada",
    icon: SlidersHorizontal,
  },
];
const buttonIcons = {
  radio: Radio,
  power: Power,
  thermometer: Thermometer,
  snowflake: Snowflake,
  fan: Fan,
  zap: Zap,
  moon: Moon,
  timer: Timer,
};
const iconNames = {
  radio: "Señal",
  power: "Encendido",
  thermometer: "Temperatura",
  snowflake: "Frío",
  fan: "Ventilador",
  zap: "Turbo",
  moon: "Noche",
  timer: "Temporizador",
};
type IconName = keyof typeof buttonIcons;
export default function ButtonMapping({
  device,
  demo,
  uid,
  disabled,
  action,
}: {
  device: Device;
  demo: boolean;
  uid: string | null;
  disabled: boolean;
  action: (a: string, p: unknown) => Promise<boolean>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState<Mapping[]>([]),
    [selected, setSelected] = useState<string | null>(null),
    [custom, setCustom] = useState<
      { id: string; label: string; icon: IconName }[]
    >([]),
    [adding, setAdding] = useState(false),
    [customName, setCustomName] = useState(""),
    [customIcon, setCustomIcon] = useState<IconName>("radio"),
    [learning, setLearning] = useState(false),
    [learnCommandId, setLearnCommandId] = useState<string | null>(null),
    [error, setError] = useState(""),
    [stateMode, setStateMode] = useState(false),
    [state, setState] = useState<Climate>({ ...defaultClimate, power: true }),
    [m, setM] = useState({
      label: "",
      icon: "radio",
      protocol: "RAW",
      code: "",
      bits: 0,
      frequencyKhz: 38,
    });
  useEffect(() => {
    if (demo) {
      try {
        setSaved(
          JSON.parse(
            sessionStorage.getItem(`espower-demo-mappings-${device.id}`) ||
              "[]",
          ),
        );
      } catch {}
      return;
    }
    if (!uid || !db) return;
    return onValue(
      ref(db, `users/${uid}/devices/${device.id}/mappings`),
      (s) => setSaved(snapshotRows<Mapping>(s)),
      () => setError("No se pudieron cargar tus botones."),
    );
  }, [device.id, demo, uid]);
  const extras = saved.filter(
    (x) =>
      !remoteButtons.some((b) => b.id === x.id) && !x.id.startsWith("state_"),
  );
  const buttons = [
    ...remoteButtons,
    ...extras.map((x) => ({
      id: x.id,
      label: x.label,
      icon: buttonIcons[x.icon as IconName] || Radio,
    })),
    ...custom
      .filter((x) => !saved.some((s) => s.id === x.id))
      .map((x) => ({ ...x, icon: buttonIcons[x.icon] })),
  ];
  const target = buttons.find((x) => x.id === selected),
    existing = saved.find((x) => x.id === selected);
  useEffect(() => {
    if (!selected) return;
    const match = saved.find((x) => x.id === selected);
    setM(
      match
        ? {
            label: match.label,
            icon: match.icon || "radio",
            protocol: match.protocol,
            code: match.code,
            bits: match.bits,
            frequencyKhz: match.frequencyKhz,
          }
        : {
            label: buttons.find((x) => x.id === selected)?.label || "",
            icon: custom.find((x) => x.id === selected)?.icon || "radio",
            protocol: "RAW",
            code: "",
            bits: 0,
            frequencyKhz: 38,
          },
    );
  }, [selected, saved]);
  useEffect(() => {
    if (!learning || !learnCommandId || !uid || !db) return;
    return onValue(
      ref(db, `users/${uid}/commands/${learnCommandId}`),
      (snapshot) => {
        const command = snapshot.val();
        if (!command) return;
        if (command.status === "acknowledged") {
          setLearning(false);
          setLearnCommandId(null);
        } else if (command.status === "failed" || command.status === "expired") {
          setLearning(false);
          setLearnCommandId(null);
          setError(command.error || "El controlador no pudo completar la captura. Vuelve a intentarlo.");
        }
      },
      () => {
        setLearning(false);
        setLearnCommandId(null);
        setError("No se pudo consultar la confirmación del controlador.");
      },
    );
  }, [learning, learnCommandId, uid]);
  useEffect(() => {
    root.current?.closest("dialog")?.scrollTo({ top: 0, behavior: "auto" });
  }, [selected, stateMode]);
  useEffect(() => {
    if (!learning) return;
    const timer = setTimeout(() => {
      setLearning(false);
      setLearnCommandId(null);
      setError(
        "No llegó una captura en dos minutos. Revisa el receptor y vuelve a intentarlo.",
      );
    }, 120000);
    return () => clearTimeout(timer);
  }, [learning]);
  function demoSave(items: Mapping[]) {
    setSaved(items);
    sessionStorage.setItem(
      `espower-demo-mappings-${device.id}`,
      JSON.stringify(items),
    );
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const id = stateMode ? mappingKey(state) : selected;
    if (!id) return;
    const item = {
      ...m,
      id,
      label: m.label.trim() || target?.label || "Estado completo",
    };
    if (demo) {
      demoSave([...saved.filter((x) => x.id !== id), item]);
      setSelected(null);
      setStateMode(false);
    } else if (await action("mapping", { deviceId: device.id, ...item })) {
      setSelected(null);
      setStateMode(false);
    }
  }
  async function learn() {
    if (!selected || learning || demo || disabled) return;
    setError("");
    setLearnCommandId(null);
    setLearning(true);
    try {
      const result = await mutate("command", {
        deviceId: device.id,
        kind: "learn",
        mappingId: selected,
        label: m.label.trim() || target?.label || "Botón IR",
        icon: m.icon,
      });
      if (!("id" in result) || !result.id) throw new Error("No se recibió el identificador de la orden.");
      setLearnCommandId(result.id);
    } catch (cause) {
      setLearning(false);
      setError(cause instanceof Error ? cause.message : "No se pudo iniciar el aprendizaje.");
    }
  }
  return (
    <div className="button-mapping" ref={root}>
      <div className="mapping-intro">
        <div>
          <h3>Mapea tu control</h3>
          <p>Selecciona un botón y captura su señal.</p>
        </div>
        <span className="tag cyan">
          {buttons.filter((x) => saved.some((s) => s.id === x.id)).length}/
          {buttons.length}
        </span>
      </div>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {!selected && !stateMode ? (
        <>
          <div className="remote-button-grid">
            {buttons.map((b) => {
              const ready = saved.some((x) => x.id === b.id);
              return (
                <button
                  key={b.id}
                  className={ready ? "mapped" : ""}
                  onClick={() => {
                    setSelected(b.id);
                    setLearning(false);
                  }}
                >
                  <b.icon size={18} />
                  <span>
                    {b.label}
                    <small>{ready ? "Mapeado" : "Sin configurar"}</small>
                  </span>
                  {ready ? <Check size={15} /> : <ChevronRight size={15} />}
                </button>
              );
            })}
          </div>
          {adding ? (
            <form
              className="add-remote-button"
              onSubmit={(e) => {
                e.preventDefault();
                const id = `button_custom_${crypto.randomUUID()}`;
                setCustom((p) => [
                  ...p,
                  { id, label: customName.trim(), icon: customIcon },
                ]);
                setSelected(id);
                setCustomName("");
                setAdding(false);
              }}
            >
              <input
                autoFocus
                required
                maxLength={100}
                placeholder="Nombre del botón, por ejemplo: Turbo"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
              />
              <label className="field">
                <span>Icono</span>
                <select
                  aria-label="Icono"
                  value={customIcon}
                  onChange={(e) => setCustomIcon(e.target.value as IconName)}
                >
                  {Object.entries(iconNames).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary">Añadir</button>
              <button
                type="button"
                className="icon-button"
                aria-label="Cancelar"
                onClick={() => setAdding(false)}
              >
                <X size={16} />
              </button>
            </form>
          ) : (
            <button className="secondary wide" onClick={() => setAdding(true)}>
              <Plus size={16} />
              Añadir otro botón
            </button>
          )}
          <details className="advanced-mapping">
            <summary>Controles que envían el estado completo</summary>
            <p>
              Algunos aires transmiten temperatura, modo y ventilación en una
              sola señal. Guarda esas combinaciones para el control y los
              horarios.
            </p>
            <button
              className="secondary wide"
              onClick={() => {
                setStateMode(true);
                setM({
                  label: "",
                  icon: "radio",
                  protocol: "RAW",
                  code: "",
                  bits: 0,
                  frequencyKhz: 38,
                });
              }}
            >
              Mapear una combinación
            </button>
            {saved
              .filter((x) => x.id.startsWith("state_"))
              .map((x) => (
                <div className="mapping-row" key={x.id}>
                  <strong>{x.label}</strong>
                  <button
                    className="icon-button danger"
                    aria-label={`Eliminar ${x.label}`}
                    disabled={disabled}
                    onClick={() =>
                      demo
                        ? demoSave(saved.filter((y) => y.id !== x.id))
                        : action("deleteMapping", {
                            deviceId: device.id,
                            id: x.id,
                          })
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
          </details>
        </>
      ) : (
        <div className="mapping-editor">
          <button
            className="text-button"
            onClick={() => {
              setSelected(null);
              setStateMode(false);
              setLearning(false);
            }}
          >
            ← Todos los botones
          </button>
          <h3>
            {stateMode ? "Estado completo" : target?.label || existing?.label}
          </h3>
          {!stateMode && (
            <div className={`learn-box ${learning ? "listening" : ""}`}>
              <Radio size={28} />
              <strong>
                {learning
                  ? "Esperando señal…"
                  : existing
                    ? "Señal guardada"
                    : "Captura la señal del botón"}
              </strong>
              <p>
                {learning
                  ? "Apunta el control al receptor y pulsa este botón. La captura aparecerá aquí cuando el ESP8266 la confirme."
                  : "Apunta tu control al receptor infrarrojo del ESP8266."}
              </p>
              <button
                className="primary wide"
                disabled={disabled || demo || learning}
                onClick={learn}
              >
                {learning
                  ? "Escuchando…"
                  : existing
                    ? "Volver a aprender"
                    : "Aprender botón"}
              </button>
              {demo && (
                <small>
                  La captura estará disponible al conectar el ESP8266. Puedes
                  probar el ingreso manual.
                </small>
              )}
            </div>
          )}
          <form onSubmit={save}>
            {selected?.startsWith("button_custom_") && (
              <fieldset className="icon-picker">
                <legend>Icono del botón</legend>
                {Object.entries(buttonIcons).map(([key, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={iconNames[key as IconName]}
                    aria-pressed={m.icon === key}
                    className={m.icon === key ? "active" : ""}
                    onClick={() => setM({ ...m, icon: key })}
                  >
                    <Icon size={22} />
                  </button>
                ))}
              </fieldset>
            )}
            {stateMode && (
              <div className="form-grid">
                <label className="field">
                  <span>Acción</span>
                  <select
                    value={String(state.power)}
                    onChange={(e) =>
                      setState({ ...state, power: e.target.value === "true" })
                    }
                  >
                    <option value="true">Encender</option>
                    <option value="false">Apagar</option>
                  </select>
                </label>
                <label className="field">
                  <span>Temperatura °C</span>
                  <input
                    required
                    type="number"
                    min="16"
                    max="30"
                    value={state.temperature}
                    onChange={(e) =>
                      setState({ ...state, temperature: +e.target.value })
                    }
                  />
                </label>
                <label className="field">
                  <span>Modo</span>
                  <select
                    value={state.mode}
                    onChange={(e) =>
                      setState({
                        ...state,
                        mode: e.target.value as Climate["mode"],
                      })
                    }
                  >
                    {["cool", "dry", "fan", "auto"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Ventilación</span>
                  <select
                    value={state.fan}
                    onChange={(e) =>
                      setState({
                        ...state,
                        fan: e.target.value as Climate["fan"],
                      })
                    }
                  >
                    {["auto", "low", "medium", "high"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={state.swing}
                    onChange={(e) =>
                      setState({ ...state, swing: e.target.checked })
                    }
                  />
                  Oscilación
                </label>
              </div>
            )}
            <details open={stateMode || undefined} className="manual-code">
              <summary>Ingresar código manualmente</summary>
              <label className="field">
                <span>Nombre del botón</span>
                <input
                  maxLength={100}
                  value={m.label}
                  onChange={(e) => setM({ ...m, label: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Código HEX o tiempos RAW</span>
                <textarea
                  required
                  maxLength={12000}
                  rows={3}
                  value={m.code}
                  onChange={(e) => setM({ ...m, code: e.target.value })}
                  placeholder="0x… o 9000,4500,560,…"
                />
              </label>
              <div className="form-grid">
                <label className="field">
                  <span>Protocolo</span>
                  <input
                    required
                    maxLength={40}
                    value={m.protocol}
                    onChange={(e) => setM({ ...m, protocol: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Frecuencia · kHz</span>
                  <input
                    required
                    type="number"
                    min="20"
                    max="60"
                    value={m.frequencyKhz}
                    onChange={(e) =>
                      setM({ ...m, frequencyKhz: +e.target.value })
                    }
                  />
                </label>
                <label className="field">
                  <span>Bits · 0 para RAW</span>
                  <input
                    required
                    type="number"
                    min="0"
                    max="1024"
                    value={m.bits}
                    onChange={(e) => setM({ ...m, bits: +e.target.value })}
                  />
                </label>
              </div>
              <button className="primary wide" disabled={disabled}>
                <Check size={16} />
                Guardar botón
              </button>
            </details>
          </form>
          {(existing || selected?.startsWith("button_custom_")) && (
            <button
              className="text-button danger"
              disabled={disabled}
              onClick={async () => {
                if (!existing || demo) {
                  demoSave(saved.filter((x) => x.id !== selected));
                  setCustom((items) => items.filter((x) => x.id !== selected));
                  setSelected(null);
                } else if (
                  await action("deleteMapping", {
                    deviceId: device.id,
                    id: selected,
                  })
                ) {
                  setCustom((items) => items.filter((x) => x.id !== selected));
                  setSelected(null);
                }
              }}
            >
              <Trash2 size={14} />
              {selected?.startsWith("button_custom_")
                ? "Eliminar botón"
                : "Eliminar señal guardada"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
