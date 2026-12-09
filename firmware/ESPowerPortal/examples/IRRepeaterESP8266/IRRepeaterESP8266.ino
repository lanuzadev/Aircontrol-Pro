
#include <Arduino.h>
#include <ESPowerPortal.h>
#include <ArduinoJson.h>
#include <LittleFS.h>
#include <IRremoteESP8266.h>
#include <IRrecv.h>
#include <IRsend.h>
#include <IRutils.h>

constexpr uint16_t RX_PIN = 14; // GPIO14
constexpr uint16_t TX_PIN = 4;  // GPIO4
constexpr uint16_t RAW_BUFFER = 1024;
constexpr uint16_t MAX_RAW = 2048;
constexpr uint16_t IR_KHZ = 38;
constexpr uint8_t KEY_COUNT = 25;

const char* keyNames[KEY_COUNT] = {
  "power", "mute", "source",
  "volup", "up", "chup",
  "voldown", "ok", "chdown",
  "left", "down", "right",
  "home", "back", "menu",
  "n1", "n2", "n3",
  "n4", "n5", "n6",
  "n7", "n8", "n9", "n0"
};

ESPowerWebServer server(80);
ESPowerPortal portal(server);
IRrecv irrecv(RX_PIN, RAW_BUFFER, 50, false);
IRsend irsend(TX_PIN);
decode_results results;

int8_t learningKey = -1;
bool transmitting = false;
int8_t pendingKey = -1;
bool fsReady = false;

int keyIndex(const String& name) {
  for (int i = 0; i < KEY_COUNT; i++) {
    if (name == keyNames[i]) return i;
  }
  return -1;
}

String keyPath(int key) {
  return String("/ir_") + keyNames[key] + ".bin";
}

bool keyExists(int key) {
  return fsReady && key >= 0 &&
         key < KEY_COUNT &&
         LittleFS.exists(keyPath(key));
}

// Archivo: uint16_t count seguido de count duraciones.
bool saveSignal(int key, const uint16_t* raw,
                uint16_t count) {
  if (!fsReady || key < 0 || count < 8 ||
      count > MAX_RAW) return false;

  String path = keyPath(key);
  String temp = path + ".tmp";

  File f = LittleFS.open(temp, "w");
  if (!f) return false;

  size_t a = f.write(
    reinterpret_cast<const uint8_t*>(&count),
    sizeof(count)
  );

  size_t b = f.write(
    reinterpret_cast<const uint8_t*>(raw),
    size_t(count) * sizeof(uint16_t)
  );

  f.close();

  if (a != sizeof(count) ||
      b != size_t(count) * sizeof(uint16_t)) {
    LittleFS.remove(temp);
    return false;
  }

  LittleFS.remove(path);

  if (!LittleFS.rename(temp, path)) {
    LittleFS.remove(temp);
    return false;
  }

  return true;
}

bool loadSignal(int key, uint16_t* raw,
                uint16_t& count) {
  if (!keyExists(key)) return false;

  File f = LittleFS.open(keyPath(key), "r");
  if (!f) return false;

  if (f.readBytes(
        reinterpret_cast<char*>(&count),
        sizeof(count)) != sizeof(count)) {
    f.close();
    return false;
  }

  if (count < 8 || count > MAX_RAW ||
      f.size() != sizeof(count) +
                  size_t(count) * sizeof(uint16_t)) {
    f.close();
    return false;
  }

  size_t n = f.readBytes(
    reinterpret_cast<char*>(raw),
    size_t(count) * sizeof(uint16_t)
  );

  f.close();
  return n == size_t(count) * sizeof(uint16_t);
}

void sendJSON(int code, const String& message) {
  JsonDocument doc;
  doc["message"] = message;
  String body;
  serializeJson(doc, body);
  server.send(code, "application/json", body);
}

// Captura la tecla que el usuario eligió.
void captureSignal() {
  if (learningKey < 0 || transmitting) return;
  if (!irrecv.decode(&results)) return;

  bool valid = !results.overflow &&
               results.rawbuf &&
               results.rawlen > 8;

  static uint16_t raw[MAX_RAW];
  uint16_t count = 0;

  if (valid) {
    for (uint16_t i = 1; i < results.rawlen; i++) {
      uint32_t us =
        uint32_t(results.rawbuf[i]) * kRawTick;

      while (us > UINT16_MAX) {
        if (count + 2 >= MAX_RAW) {
          valid = false;
          break;
        }

        raw[count++] = UINT16_MAX;
        raw[count++] = 0;
        us -= UINT16_MAX;
      }

      if (!valid || count >= MAX_RAW) {
        valid = false;
        break;
      }

      raw[count++] = uint16_t(us);
    }
  }

  if (valid && count >= 8) {
    int key = learningKey;

    if (saveSignal(key, raw, count)) {
      portal.log(
        String("IR guardada: ") + keyNames[key]
      );
      learningKey = -1;
    } else {
      portal.log(F("Error guardando señal IR"));
    }
  } else {
    portal.log(F("Trama IR inválida o demasiado larga"));
  }

  irrecv.resume();
}

void sendKey(int key) {
  static uint16_t raw[MAX_RAW];
  uint16_t count = 0;

  if (!loadSignal(key, raw, count)) {
    portal.log(F("No se pudo leer la tecla"));
    return;
  }

  transmitting = true;
  irrecv.disableIRIn();

  delay(30);
  irsend.sendRaw(raw, count, IR_KHZ);
  delay(50);

  irrecv.enableIRIn();
  irrecv.resume();
  transmitting = false;

  portal.log(
    String("IR enviada: ") + keyNames[key]
  );
}

const char PAGE[] PROGMEM = R"HTML(
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport"
 content="width=device-width,initial-scale=1">
<title>ESPower IR Remote</title>
<style>
*{box-sizing:border-box}
body{
 margin:0;background:#0b1220;color:#f1f5f9;
 font:15px system-ui,sans-serif;
}
main{
 max-width:390px;margin:20px auto;
 padding:18px;
}
h2{margin:0 0 5px}
.sub{color:#94a3b8;font-size:13px}
.tabs{display:flex;gap:8px;margin:20px 0}
.tabs button{background:#334155}
.tabs button.active{background:#2563eb}
.remote{
 background:#172235;padding:18px;
 border-radius:24px;
 border:1px solid #334155;
 box-shadow:0 12px 35px #0005;
}
.grid{
 display:grid;
 grid-template-columns:repeat(3,1fr);
 gap:10px;
}
button{
 border:0;border-radius:12px;
 padding:12px 5px;
 background:#334155;color:white;
 font:inherit;cursor:pointer;
 min-height:55px;
}
button:active{transform:scale(.96)}
.key{position:relative}
.key b{display:block;font-size:20px}
.key small{display:block;font-size:11px}
.key.saved:after{
 content:"✓";position:absolute;
 top:3px;right:7px;color:#4ade80;
 font-size:11px;
}
.key.selected{background:#2563eb}
.key.power{background:#991b1b}
.status{
 background:#1e293b;padding:14px;
 margin-top:15px;border-radius:12px;
 font-size:13px;line-height:1.5;
}
.actions{display:flex;gap:8px;margin-top:12px}
.actions button{flex:1;background:#2563eb}
.actions button.danger{background:#991b1b}
a{color:#93c5fd}
footer{text-align:center;margin-top:20px}
</style>
</head>
<body>
<main>
<h2>ESPower IR</h2>
<div class="sub">Control remoto Wi-Fi programable</div>

<div class="tabs">
<button id="tabUse" class="active"
 onclick="setMode(false)">Controlar</button>
<button id="tabLearn"
 onclick="setMode(true)">Programar</button>
</div>

<div class="remote">
<div class="grid" id="keys"></div>
</div>

<div class="status" id="status">
Cargando...
</div>

<div class="actions" id="actions"
 style="display:none">
<button onclick="cancelLearn()">Cancelar</button>
<button class="danger"
 onclick="deleteKey()">Borrar tecla</button>
</div>

<footer>
<a href="/update">Wi-Fi / Diagnóstico / OTA</a>
</footer>
</main>

<script>
const keys=[
 ["power","⏻","Encendido"],
 ["mute","🔇","Silencio"],
 ["source","▣","Entrada"],
 ["volup","+","Vol +"],
 ["up","▲","Arriba"],
 ["chup","+","Canal +"],
 ["voldown","−","Vol −"],
 ["ok","OK","Aceptar"],
 ["chdown","−","Canal −"],
 ["left","◀","Izquierda"],
 ["down","▼","Abajo"],
 ["right","▶","Derecha"],
 ["home","⌂","Inicio"],
 ["back","↩","Volver"],
 ["menu","☰","Menú"],
 ["n1","1","1"],["n2","2","2"],
 ["n3","3","3"],["n4","4","4"],
 ["n5","5","5"],["n6","6","6"],
 ["n7","7","7"],["n8","8","8"],
 ["n9","9","9"],["n0","0","0"]
];

let learnMode=false;
let selected="";
let saved=[];
let learning="";

const grid=document.getElementById("keys");
const statusBox=document.getElementById("status");
const actions=document.getElementById("actions");

function render(){
 grid.innerHTML="";
 keys.forEach(k=>{
  const b=document.createElement("button");
  b.className="key";
  if(k[0]==="power")b.classList.add("power");
  if(saved.includes(k[0]))b.classList.add("saved");
  if(selected===k[0])b.classList.add("selected");
  b.innerHTML="<b>"+k[1]+"</b><small>"+k[2]+"</small>";
  b.onclick=()=>press(k[0]);
  grid.appendChild(b);
 });
}

function setMode(value){
 learnMode=value;
 document.getElementById("tabUse")
  .classList.toggle("active",!value);
 document.getElementById("tabLearn")
  .classList.toggle("active",value);
 actions.style.display=value?"flex":"none";
 statusBox.textContent=value
  ?"Selecciona una tecla para aprender su señal."
  :"Selecciona una tecla para controlar el televisor.";
 render();
}

async function request(url,method="GET"){
 const r=await fetch(url,{method,cache:"no-store"});
 const j=await r.json();
 if(!r.ok)throw Error(j.message||"Error HTTP");
 return j;
}

async function press(key){
 selected=key;
 render();
 try{
  if(learnMode){
   const j=await request(
    "/ir/learn?key="+encodeURIComponent(key),"POST");
   learning=key;
   statusBox.textContent=j.message;
  }else{
   if(!saved.includes(key)){
    statusBox.textContent="Tecla sin programar.";
    return;
   }
   const j=await request(
    "/ir/send?key="+encodeURIComponent(key),"POST");
   statusBox.textContent=j.message;
  }
 }catch(e){
  statusBox.textContent=e.message;
 }
}

async function cancelLearn(){
 try{
  await request("/ir/cancel","POST");
  learning="";
  selected="";
  statusBox.textContent="Captura cancelada.";
  render();
 }catch(e){statusBox.textContent=e.message;}
}

async function deleteKey(){
 if(!selected)return;
 try{
  const j=await request(
   "/ir/delete?key="+encodeURIComponent(selected),
   "POST");
  statusBox.textContent=j.message;
  selected="";
  learning="";
  await refresh();
 }catch(e){statusBox.textContent=e.message;}
}

async function refresh(){
 try{
  const j=await request("/ir/status");
  saved=j.saved||[];
  if(learning && j.learning===""){
   statusBox.textContent="Señal guardada correctamente.";
   learning="";
  }
  render();
 }catch(e){
  statusBox.textContent="ESP8266 sin conexión.";
 }
}

render();
refresh();
setInterval(refresh,1200);
</script>
</body>
</html>
)HTML";

void setup() {
  Serial.begin(115200);

  fsReady = LittleFS.begin();
  if (!fsReady) {
    Serial.println("ERROR: LittleFS no disponible");
  }

  server.on("/", HTTP_GET, []() {
    server.send_P(
      200, "text/html; charset=utf-8",
      PAGE, sizeof(PAGE) - 1
    );
  });

  server.on("/ir/status", HTTP_GET, []() {
    JsonDocument doc;
    JsonArray arr = doc["saved"].to<JsonArray>();

    for (int i = 0; i < KEY_COUNT; i++) {
      if (keyExists(i)) arr.add(keyNames[i]);
    }

    doc["learning"] = learningKey >= 0
      ? keyNames[learningKey] : "";
    doc["sending"] = transmitting || pendingKey >= 0;
    doc["storage"] = fsReady;

    String body;
    serializeJson(doc, body);
    server.send(200, "application/json", body);
  });

  server.on("/ir/learn", HTTP_POST, []() {
    int key = keyIndex(server.arg("key"));

    if (key < 0) {
      sendJSON(400, "Tecla inválida");
      return;
    }
    if (!fsReady) {
      sendJSON(503, "LittleFS no disponible");
      return;
    }
    if (transmitting || pendingKey >= 0) {
      sendJSON(409, "Transmisión en curso");
      return;
    }

    irrecv.resume();
    learningKey = key;

    sendJSON(200,
      "Apunta el control original al receptor "
      "y pulsa la tecla que deseas copiar.");
  });

  server.on("/ir/cancel", HTTP_POST, []() {
    learningKey = -1;
    sendJSON(200, "Captura cancelada");
  });

  server.on("/ir/send", HTTP_POST, []() {
    int key = keyIndex(server.arg("key"));

    if (key < 0 || !keyExists(key)) {
      sendJSON(404, "Tecla sin programar");
      return;
    }
    if (pendingKey >= 0 || transmitting ||
        learningKey >= 0) {
      sendJSON(409, "Dispositivo ocupado");
      return;
    }

    pendingKey = key;
    sendJSON(202, "Señal en cola para enviar");
  });

  server.on("/ir/delete", HTTP_POST, []() {
    int key = keyIndex(server.arg("key"));

    if (key < 0) {
      sendJSON(400, "Tecla inválida");
      return;
    }
    if (learningKey >= 0 || pendingKey >= 0 ||
        transmitting) {
      sendJSON(409, "Dispositivo ocupado");
      return;
    }

    if (!fsReady) {
      sendJSON(503, "LittleFS no disponible");
      return;
    }

    if (LittleFS.exists(keyPath(key)) &&
        !LittleFS.remove(keyPath(key))) {
      sendJSON(500, "No se pudo borrar");
      return;
    }

    sendJSON(200, "Tecla eliminada");
  });

  portal.begin();
  irsend.begin();
  irrecv.enableIRIn();

  portal.log(F("Control IR listo"));
  portal.log(F("RX GPIO14 / TX GPIO4"));
}

void loop() {
  portal.handle();

  if (portal.shouldPauseApplication()) {
    yield();
    return;
  }

  if (pendingKey >= 0) {
    int key = pendingKey;
    pendingKey = -1;
    sendKey(key);
  }

  captureSignal();
  yield();
}
