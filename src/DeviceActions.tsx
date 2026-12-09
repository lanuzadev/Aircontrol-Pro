import { useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";
import { db } from "./firebase";
import { Check, Trash2 } from "lucide-react";
import {
  createControllerLink,
  approveController,
  type PairingRequest,
} from "./pairing";
import type { Device } from "./domain";
export function DeleteForm({
  device,
  disabled,
  submit,
}: {
  device?: Device;
  disabled: boolean;
  submit: (payload: unknown) => void;
}) {
  const [password, setPassword] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit({ password, ...(device ? { deviceId: device.id } : {}) });
      }}
    >
      <p className="helper left">
        {device
          ? `Eliminar ${device.name} también borra su historial, mapeos, órdenes y horarios. Su controlador quedará desvinculado.`
          : "Eliminar el historial borra mediciones y consumo diario de tu cuenta. Los aires, horarios, mapeos y configuración se conservan."}
      </p>
      <label className="field">
        <span>Contraseña de Firebase</span>
        <input
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <p className="helper left">
        Esta acción no se puede deshacer. La ESP32 podrá generar nuevas lecturas
        después del borrado.
      </p>
      <button disabled={disabled} className="primary danger wide">
        Confirmar eliminación
      </button>
    </form>
  );
}
export function ControllerLink({
  device,
  disabled,
  demo,
  action,
}: {
  device: Device;
  disabled: boolean;
  demo: boolean;
  action: (name: string, payload: unknown) => Promise<boolean>;
}) {
  const [link, setLink] = useState<{ code: string; expiresAt: number }>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [requests, setRequests] = useState<Record<string, PairingRequest>>({}),
    [expired, setExpired] = useState(false);
  const code =
    link?.code ||
    (/^\d{6}$/.test(device.controllerCode || "")
      ? device.controllerCode
      : undefined);
  useEffect(() => {
    if (!code || !db || demo) {
      setRequests({});
      return;
    }
    return onValue(
      ref(db, `controllerPairings/${code}`),
      (snapshot) => {
        const value = snapshot.val();
        setRequests(value?.requests || {});
        if (value) {
          setLink({ code, expiresAt: value.expiresAt });
          setExpired(value.expiresAt <= Date.now());
        } else {
          setLink(undefined);
          setExpired(false);
        }
      },
      () => setError("No se pudo cargar el enlace."),
    );
  }, [code, demo]);
  useEffect(() => {
    if (!link) return;
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, link.expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [link]);
  return (
    <section className="controller-link">
      <h3>Control infrarrojo · ESP8266</h3>
      <p className="helper left">
        La ESP32 mide consumo en el panel; el ESP8266 envía las señales IR cerca
        del aire. En WiFiManager introduce el código en “Código ESPower”.
      </p>
      <p className="helper left">
        {device.controllerUid
          ? "Controlador enlazado. Un nuevo enlace reemplazará al circuito anterior cuando lo confirmes."
          : "Sin controlador vinculado."}
      </p>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {link && (
        <>
          <label className="field">
            <span>Código ESPower · válido 10 minutos</span>
            <input
              readOnly
              className="pairing-code"
              value={link.code}
              onFocus={(event) => event.target.select()}
            />
          </label>
          <p className="helper left">
            {expired
              ? "El código expiró. Genera uno nuevo."
              : "Introduce los seis dígitos en WiFiManager y confirma aquí la solicitud de tu circuito."}
          </p>
        </>
      )}
      {!expired &&
        Object.entries(requests).map(([requestUid, request]) => (
          <div className="pairing-request" key={requestUid}>
            <strong>Solicitud · {request.boardId}</strong>
            <code>{requestUid}</code>
            <p className="helper left">
              Comprueba que este UID coincide con el que muestra tu ESP8266
              antes de confirmar.
            </p>
            <button
              className="primary"
              disabled={disabled || busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await approveController(device, code!, requestUid);
                  setLink(undefined);
                  setRequests({});
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : "No se pudo enlazar.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Check size={17} /> Confirmar enlace
            </button>
          </div>
        ))}
      <button
        className="secondary"
        disabled={disabled || busy || demo}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            setLink(await createControllerLink(device.id));
          } catch (error) {
            setError(
              error instanceof Error
                ? error.message
                : "No se pudo generar el código.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Generando…" : "Generar código de enlace"}
      </button>
      {device.controllerUid && (
        <button
          className="text-button danger"
          disabled={disabled || busy}
          onClick={() => action("unlinkController", { deviceId: device.id })}
        >
          <Trash2 size={17} />
          Desvincular controlador
        </button>
      )}
    </section>
  );
}
