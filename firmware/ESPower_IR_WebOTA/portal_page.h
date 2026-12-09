#pragma once
static const char PORTAL_PAGE[] PROGMEM = R"ESPOWER(<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ESPower IR · Configuración</title>
<style>
:root{color-scheme:dark;--bg:#0b1017;--card:#111821;--field:#0d141c;--line:#263241;--text:#e7ecf3;--muted:#9aa7b6;--blue:#5b8def;--cyan:#6d8fbe}
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:var(--bg);color:var(--text);font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{width:min(100% - 32px,570px);margin:38px auto 56px}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 2px 15px;border-bottom:1px solid var(--line);margin-bottom:22px}
.brand{font-size:18px;font-weight:700;letter-spacing:-.03em}.brand span{color:var(--blue);font-weight:550}.tag{font-size:10px;color:var(--muted);letter-spacing:.12em}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:22px;margin-bottom:12px}
h1{font-size:20px;letter-spacing:-.025em;line-height:1.25;margin:0 0 3px}h2{font-size:14px;margin:0 0 8px}p{margin:0;color:var(--muted)}.sub{font-size:12px;margin-bottom:17px}
.state{display:flex;align-items:flex-start;gap:9px;padding:9px 11px;background:#151e28;border:1px solid var(--line);border-radius:6px;color:#d8e3f0;font-size:12px;margin-bottom:15px}.dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--cyan);margin-top:5px}
label{display:block;font-size:12px;font-weight:600;color:#c4ceda;margin:13px 0 5px}input{width:100%;min-height:40px;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--text);font:inherit;padding:8px 10px;outline:none}input:focus-visible,button:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid #5b8def55;outline-offset:2px}input:disabled{opacity:.55}
input::placeholder{color:#758397}.password-row{display:flex;gap:8px}.password-row input{min-width:0}.password-row button{width:62px;flex:none}
button{border:1px solid var(--line);border-radius:6px;min-height:38px;padding:7px 11px;background:#151e28;color:var(--text);font:inherit;font-weight:600;cursor:pointer}button:hover{background:#1a2633;border-color:#435267}button:disabled{opacity:.5;cursor:not-allowed}.primary{width:100%;background:var(--blue);border-color:var(--blue);color:#fff;margin-top:12px}.primary:hover{background:#4a7bd9;border-color:#4a7bd9}
.check{display:flex;align-items:center;gap:9px;margin:12px 0 3px;color:var(--text);font-size:12px;font-weight:500}.check input{width:16px;min-height:16px;height:16px;accent-color:var(--blue);margin:0}.hint{font-size:11px;margin-top:7px}.current{font-size:12px;color:var(--muted);margin-bottom:3px;overflow-wrap:anywhere}.current strong{color:var(--text);font-weight:600}
#message{font-size:12px;margin-top:10px;white-space:pre-wrap}#message:empty{display:none}.uid-row{display:flex;align-items:center;gap:8px}.uid-row code{flex:1;min-width:0;overflow-wrap:anywhere;font:12px/1.5 ui-monospace,monospace;color:#8fb4ff}.uid-row button{font-size:12px}
details{font-size:12px;color:var(--muted)}summary{cursor:pointer;color:#dfe6ee;font-size:13px;font-weight:650}details[open] summary{margin-bottom:13px}details p{margin-top:8px;overflow-wrap:anywhere}a{display:inline-block;color:#8fb4ff;font-size:12px;margin-top:12px;text-decoration:none}a:hover{text-decoration:underline}
#init{border-color:#594b31}#init p{font-size:12px}#init button{width:100%;margin-top:12px;background:#2a2419;border-color:#5b4930;color:#f0c579}
#ota{border-top:1px solid var(--line);margin-top:18px;padding-top:16px}#ota p{font-size:12px}.upload-progress{width:100%;height:6px;margin-top:10px;accent-color:var(--blue)}#uploadMessage{min-height:18px;margin-top:8px;font-size:12px;color:var(--muted)}
@media(max-width:520px){main{margin:20px auto 34px}.card{padding:17px}header{margin-bottom:18px}}
</style>
</head>
<body>
<main>
<header><div class="brand">ESPower <span>IR</span></div><span class="tag">CONFIGURACIÓN</span></header>
<section class="card">
  <h1>Conecta tu controlador</h1>
  <p class="sub">Configura el Wi‑Fi y, si hace falta, enlaza el aire.</p>
  <div class="state"><span class="dot"></span><span id="status">Consultando el circuito…</span></div>
  <form id="setup">
    <p class="current">Red guardada: <strong id="currentSsid">Ninguna</strong></p>
    <label class="check"><input id="keep" type="checkbox"> Mantener la red guardada</label>
    <div id="wifiFields">
      <label for="ssid">Nueva red Wi‑Fi</label><input id="ssid" maxlength="32" autocomplete="off" placeholder="Nombre de la red">
      <label for="password">Contraseña</label><div class="password-row"><input id="password" type="password" maxlength="64" autocomplete="new-password" placeholder="Contraseña de la red"><button id="togglePassword" type="button" aria-label="Mostrar contraseña" aria-pressed="false">Ver</button></div>
    </div>
    <label for="code">Código de enlace <span style="color:var(--muted);font-weight:400">(opcional)</span></label><input id="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6 dígitos" autocomplete="off">
    <p class="hint">Si ya está enlazado, deja el código vacío.</p>
    <button class="primary" id="save" type="submit">Guardar y conectar</button>
  </form>
  <p id="message" role="status" aria-live="polite"></p>
  <section id="ota">
    <h2>Actualizar firmware</h2>
    <p>Selecciona el archivo .bin compilado para este ESP8266. Mantén el circuito encendido mientras se instala.</p>
    <form id="firmwareForm">
      <label for="firmware">Archivo de firmware</label>
      <input id="firmware" name="firmware" type="file" accept=".bin,application/octet-stream" required>
      <button class="primary" id="uploadFirmware" type="submit">Instalar actualización</button>
    </form>
    <progress id="uploadProgress" class="upload-progress" max="100" value="0" hidden></progress>
    <p id="uploadMessage" role="status" aria-live="polite"></p>
  </section>
</section>
<section id="init" class="card" hidden><h2>Preparar almacenamiento</h2><p>Esto borra la identidad y los archivos locales del circuito.</p><label class="check"><input id="confirm" type="checkbox"> Entiendo que se borrarán los datos locales</label><button id="format" type="button">Inicializar almacenamiento</button></section>
<section class="card"><h2>Identidad del circuito</h2><div class="uid-row"><code id="uid">Pendiente de conexión</code><button id="copy" type="button" disabled>Copiar</button></div><p class="hint">Comprueba este UID en ESPower antes de confirmar el enlace.</p><a href="https://YOUR_FIREBASE_PROJECT_ID.web.app/">Abrir ESPower</a></section>
<section class="card"><details><summary>Diagnóstico</summary><p id="diagnostic"></p><p id="memory"></p><p id="address"></p></details></section>
</main>
<script>
const el=id=>document.getElementById(id);let nonce='',pending=false,hadNetwork=false;
function wifiMode(){const keep=el('keep').checked;el('wifiFields').hidden=keep;el('ssid').disabled=keep;el('password').disabled=keep;el('togglePassword').disabled=keep;el('save').textContent=keep?'Guardar configuración':'Guardar y conectar';}
el('keep').addEventListener('change',wifiMode);
el('togglePassword').onclick=()=>{const input=el('password'),show=input.type==='password';input.type=show?'text':'password';el('togglePassword').textContent=show?'Ocultar':'Ver';el('togglePassword').setAttribute('aria-label',show?'Ocultar contraseña':'Mostrar contraseña');el('togglePassword').setAttribute('aria-pressed',String(show));};
async function post(path,data){const response=await fetch(path,{method:'POST',body:new URLSearchParams({...data,nonce})});const result=await response.json();if(!response.ok)throw Error(result.message);el('message').textContent=result.message;}
async function refresh(){try{const r=await fetch('/api/status',{cache:'no-store'});if(!r.ok)throw Error('Sin respuesta');const s=await r.json();nonce=s.nonce;el('init').hidden=s.fs;el('setup').hidden=!s.fs;el('currentSsid').textContent=s.ssid||'Ninguna';hadNetwork=!!s.ssid;el('keep').disabled=!hadNetwork;if(!hadNetwork&&el('keep').checked){el('keep').checked=false;wifiMode();}el('uid').textContent=s.uid||'Pendiente de conexión';el('copy').disabled=!s.uid;el('diagnostic').textContent=s.diagnostic||'Sin errores registrados';el('memory').textContent=`RAM: ${s.dram} bytes · bloque ${s.dramBlock}. Segundo heap: ${s.iram} bytes · bloque ${s.iramBlock}.`;el('address').textContent=`Wi‑Fi: ${s.ssid||'pendiente'} · IP: ${s.ip} · Hora: ${s.clock?'sincronizada':'pendiente'}`;el('status').textContent=s.wifiFailed?`No se pudo conectar a ${s.wifiTarget}. Revisa la contraseña y vuelve a guardar.`:s.wifiConnecting?`Conectando a ${s.wifiTarget}…`:s.linked?'Conectado y enlazado':s.connected?(s.uid?'Conectado. Esperando confirmación en ESPower.':'Conectado. Preparando identidad.'):'Sin conexión Wi‑Fi. Introduce una red nueva.';}catch(e){el('status').textContent='Sin respuesta del circuito. Vuelve a su red de configuración.';}setTimeout(refresh,3000);}
el('setup').onsubmit=async e=>{e.preventDefault();if(pending)return;const keep=el('keep').checked,ssid=el('ssid').value.trim(),code=el('code').value;if(!keep&&!ssid){el('message').textContent='Escribe el nombre de la nueva red.';el('ssid').focus();return;}if(keep&&!hadNetwork){el('message').textContent='No hay una red actual para conservar.';return;}if(code&&!/^[0-9]{6}$/.test(code)){el('message').textContent='Introduce exactamente seis dígitos.';return;}pending=true;el('save').disabled=true;try{await post('/api/save',{ssid,password:el('password').value,code,keep:keep?'1':'0'});el('password').value='';}catch(err){el('message').textContent=err.message;}finally{pending=false;el('save').disabled=false;}};
el('format').onclick=async()=>{if(!el('confirm').checked){el('message').textContent='Confirma el borrado de archivos locales.';return;}try{await post('/api/storage/init',{confirm:'BORRAR'});}catch(e){el('message').textContent=e.message;}};
el('firmwareForm').onsubmit=e=>{e.preventDefault();const file=el('firmware').files[0];if(!file)return;pending=true;el('uploadFirmware').disabled=true;el('firmware').disabled=true;el('uploadProgress').hidden=false;el('uploadProgress').value=0;el('uploadMessage').textContent='Preparando actualización…';const request=new XMLHttpRequest();request.open('POST','/update?nonce='+encodeURIComponent(nonce));request.upload.onprogress=event=>{if(event.lengthComputable){const percent=Math.round(event.loaded/event.total*100);el('uploadProgress').value=percent;el('uploadMessage').textContent=`Subiendo firmware… ${percent}%`;}};request.onload=()=>{pending=false;if(request.status>=200&&request.status<300){el('uploadProgress').value=100;el('uploadMessage').textContent='Firmware recibido. El circuito se reiniciará; espera a que vuelva a aparecer en la red.';}else{el('uploadMessage').textContent=request.responseText||'No se pudo actualizar el firmware.';el('uploadFirmware').disabled=false;el('firmware').disabled=false;}};request.onerror=()=>{pending=false;el('uploadMessage').textContent='Se perdió la conexión durante la carga. Comprueba el circuito antes de intentar otra vez.';el('uploadFirmware').disabled=false;el('firmware').disabled=false;};const data=new FormData();data.append('firmware',file,file.name);request.send(data);};
el('copy').onclick=async()=>{const value=el('uid').textContent;try{await navigator.clipboard.writeText(value);el('message').textContent='UID copiado.';}catch(e){const range=document.createRange();range.selectNodeContents(el('uid'));getSelection().removeAllRanges();getSelection().addRange(range);el('message').textContent='UID seleccionado. Mantén pulsado para copiar.';}};wifiMode();refresh();
</script>
</body></html>
)ESPOWER";
