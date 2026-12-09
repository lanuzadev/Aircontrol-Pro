#pragma once
static const char PORTAL_PAGE[] PROGMEM = R"ESPOWER(<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>ESPower · Portal</title>
  <style>
    :root{color-scheme:dark;--bg:#0b1017;--panel:#111821;--field:#0d141c;--line:#263241;--text:#e7ecf3;--muted:#9aa7b6;--blue:#5b8def;--green:#62c394;--amber:#f0b65f}
    *{box-sizing:border-box}body{margin:0;min-height:100vh;background:var(--bg);color:var(--text);font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
    main{width:min(100% - 32px,570px);margin:38px auto 56px}header{display:flex;align-items:center;justify-content:space-between;padding:0 2px 15px;border-bottom:1px solid var(--line);margin-bottom:22px}.brand{font-size:18px;font-weight:700;letter-spacing:-.03em}.brand span{color:var(--blue);font-weight:550}.tag{font-size:10px;color:var(--muted);letter-spacing:.12em}
    .card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:22px;margin-bottom:12px}h1{font-size:20px;letter-spacing:-.025em;margin:0 0 3px}h2{font-size:14px;margin:0 0 8px}p{margin:0;color:var(--muted)}.intro{font-size:12px;margin-bottom:17px}
    .state{padding:9px 11px;border:1px solid var(--line);border-radius:6px;color:var(--muted);font-size:12px;margin-bottom:15px}.state.online{color:var(--green);background:#102019}.state.offline{color:var(--amber);background:#241c11}
    label{display:block;margin:13px 0 5px;font-size:12px;font-weight:600;color:#c4ceda}.row{display:flex;gap:8px}.row input{min-width:0;flex:1}.field{width:100%;min-height:40px;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--text);font:inherit}.field:focus{outline:2px solid #5b8def44;border-color:var(--blue)}button{min-height:38px;padding:7px 11px;border:1px solid var(--line);border-radius:6px;background:#151e28;color:var(--text);font:inherit;font-weight:600;cursor:pointer}button:hover{background:#1a2633;border-color:#435267}button:disabled{opacity:.55;cursor:wait}.small{min-width:62px;font-size:12px;color:#c4ceda}.primary{width:100%;margin-top:12px;background:var(--blue);border-color:var(--blue);color:#fff}.primary:hover{background:#4a7bd9;border-color:#4a7bd9}.hint{font-size:11px;line-height:1.45}.message{min-height:17px;margin-top:8px;font-size:12px;color:var(--muted)}
    .divider{border:0;border-top:1px solid var(--line);margin:18px 0}.progress{width:100%;height:6px;margin-top:10px;accent-color:var(--blue)}details summary{cursor:pointer;font-size:13px;font-weight:650;color:#dfe6ee}details[open] summary{margin-bottom:13px}.diag-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.metric{min-width:0;padding:8px 9px;border:1px solid var(--line);border-radius:6px;background:#0f161f}.metric span{display:block;color:var(--muted);font-size:9px;text-transform:uppercase;letter-spacing:.07em}.metric strong{display:block;margin-top:3px;font:12px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}.console-head{display:flex;align-items:center;justify-content:space-between;margin:14px 0 6px;color:var(--muted);font-size:11px}.console{height:165px;overflow:auto;margin:0;padding:10px;border:1px solid #252c35;border-radius:6px;background:#080d12;color:#c8d9eb;font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}.note{font-size:10px;margin-top:7px}.restart{width:100%;margin-top:4px;background:#2a1618;border-color:#593035;color:#ffc4c7}
    @media(max-width:480px){main{margin:20px auto 34px}.card{padding:17px}.diag-grid{grid-template-columns:1fr 1fr}.console{height:150px}}
  </style>
</head>
<body>
  <main>
    <header><div class="brand">ESPower <span>Device</span></div><span class="tag">PORTAL</span></header>
    <section class="card">
      <h1>Wi‑Fi</h1>
      <p class="intro">En la red de casa, abre este portal con la IP del dispositivo. El AP directo queda para recuperación.</p>
      <div id="state" class="state">Consultando el circuito…</div>
      <form id="wifiForm">
        <label for="ssid">Nombre de la red</label>
        <input class="field" id="ssid" name="ssid" maxlength="32" autocomplete="off" required>
        <label for="password">Contraseña</label>
        <div class="row"><input class="field" id="password" name="password" type="password" maxlength="64" autocomplete="new-password"><button class="small" id="togglePassword" type="button" aria-label="Mostrar contraseña" aria-pressed="false">Ver</button></div>
        <button class="primary" id="saveWifi" type="submit">Guardar y conectar</button>
      </form>
      <p class="message" id="wifiMessage" role="status" aria-live="polite"></p>
      <hr class="divider">
      <h2>Firmware</h2>
      <p class="hint">Elige un archivo .bin compilado para esta placa. No cortes la alimentación durante la carga.</p>
      <form id="firmwareForm">
        <label for="firmware">Archivo .bin</label>
        <input class="field" id="firmware" name="firmware" type="file" accept=".bin,application/octet-stream" required>
        <button class="primary" id="uploadFirmware" type="submit">Instalar firmware</button>
      </form>
      <progress id="progress" class="progress" max="100" value="0" hidden></progress>
      <p class="message" id="uploadMessage" role="status" aria-live="polite"></p>
    </section>
    <section class="card">
      <details id="diagnostics">
        <summary>Diagnóstico en vivo</summary>
        <div class="diag-grid">
          <div class="metric"><span>Acceso directo</span><strong id="apIp">—</strong></div>
          <div class="metric"><span>IP de casa</span><strong id="staIp">—</strong></div>
          <div class="metric"><span>Puerta de enlace</span><strong id="gateway">—</strong></div>
          <div class="metric"><span>Red conectada</span><strong id="connectedSsid">—</strong></div>
          <div class="metric"><span>Señal</span><strong id="rssi">—</strong></div>
          <div class="metric"><span>Tiempo activo</span><strong id="uptime">—</strong></div>
          <div class="metric"><span>Heap libre</span><strong id="heap">—</strong></div>
          <div class="metric"><span>Chip ID</span><strong id="chipId">—</strong></div>
          <div class="metric"><span>MAC</span><strong id="macAddress">—</strong></div>
          <div class="metric"><span>Último reinicio</span><strong id="resetReason">—</strong></div>
        </div>
        <div class="console-head"><span>Acciones del dispositivo</span></div>
        <button class="restart" id="restartDevice" type="button">Reiniciar dispositivo</button>
        <p class="message" id="restartMessage" role="status" aria-live="polite"></p>
        <div class="console-head"><span>Registro del dispositivo</span><button class="small" id="clearConsole" type="button">Limpiar</button></div>
        <pre id="console" class="console" aria-live="polite">Esperando registros…</pre>
        <p class="note">Eventos recientes del portal, Wi‑Fi y actualizaciones. No es una conexión UART en directo.</p>
      </details>
    </section>
  </main>
  <script>
    const el=id=>document.getElementById(id);let nonce='',busy=false,firstStatus=true;
    const duration=s=>{const d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60),sec=s%60;return `${d?d+'d ':''}${h}h ${m}m ${sec}s`;};
    el('togglePassword').onclick=()=>{const input=el('password'),show=input.type==='password';input.type=show?'text':'password';el('togglePassword').textContent=show?'Ocultar':'Ver';el('togglePassword').setAttribute('aria-label',show?'Ocultar contraseña':'Mostrar contraseña');el('togglePassword').setAttribute('aria-pressed',String(show));};
    async function refreshDiagnostics(){if(!busy){try{const r=await fetch('/update/api/status',{cache:'no-store'});if(!r.ok)throw Error('Sin estado');const s=await r.json();nonce=s.nonce;el('state').textContent=s.connected?`Portal en ${s.ip} · Wi‑Fi ${s.ssid}`:`Sin Wi‑Fi de casa · conecta a ${s.apName} (${s.apIp})`;el('state').className='state '+(s.connected?'online':'offline');el('apIp').textContent=s.ap?(s.apIp||'—'):'Desactivado';el('staIp').textContent=s.connected?s.ip:'Sin conexión';el('gateway').textContent=s.connected?s.gateway:'—';el('connectedSsid').textContent=s.connected?s.ssid:'—';el('rssi').textContent=s.connected?`${s.rssi} dBm`:'—';el('uptime').textContent=duration(s.uptime||0);el('heap').textContent=`${s.freeHeap||0} bytes`;el('chipId').textContent=s.chipId||'—';el('macAddress').textContent=s.mac||'—';el('resetReason').textContent=s.resetReason||'—';if(firstStatus){if(s.ssid)el('ssid').value=s.ssid;firstStatus=false;}const logs=await fetch('/update/api/logs',{cache:'no-store'});if(logs.ok){const box=el('console'),nearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<24;box.textContent=await logs.text();if(nearBottom)box.scrollTop=box.scrollHeight;}}catch(e){el('state').textContent='No responde el ESP';el('state').className='state offline';}}setTimeout(refreshDiagnostics,busy?5000:2000);}
    el('wifiForm').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;el('saveWifi').disabled=true;try{const r=await fetch('/update/api/wifi?nonce='+encodeURIComponent(nonce),{method:'POST',body:new URLSearchParams({ssid:el('ssid').value.trim(),password:el('password').value})});const j=await r.json();el('wifiMessage').textContent=j.message||'Solicitud completada.';if(r.ok)el('password').value='';}catch(e){el('wifiMessage').textContent='No se pudo guardar la red.';}finally{busy=false;el('saveWifi').disabled=false;}};
    el('firmwareForm').onsubmit=e=>{e.preventDefault();if(busy)return;const file=el('firmware').files[0];if(!file)return;busy=true;el('uploadFirmware').disabled=true;el('firmware').disabled=true;el('progress').hidden=false;el('progress').value=0;el('uploadMessage').textContent='Preparando actualización…';const x=new XMLHttpRequest();x.open('POST','/update?nonce='+encodeURIComponent(nonce));x.upload.onprogress=e=>{if(e.lengthComputable){const p=Math.round(e.loaded/e.total*100);el('progress').value=p;el('uploadMessage').textContent=`Subiendo firmware… ${p}%`;}};x.onload=()=>{busy=false;if(x.status>=200&&x.status<300){el('progress').value=100;el('uploadMessage').textContent='Firmware recibido. Espera el reinicio y vuelve a conectar.';}else{el('uploadMessage').textContent=x.responseText||'No se pudo instalar el firmware.';el('uploadFirmware').disabled=false;el('firmware').disabled=false;}};x.onerror=()=>{busy=false;el('uploadMessage').textContent='Se perdió la conexión. Comprueba el ESP8266 antes de reintentar.';el('uploadFirmware').disabled=false;el('firmware').disabled=false;};const data=new FormData();data.append('firmware',file,file.name);x.send(data);};
    el('clearConsole').onclick=async()=>{try{await fetch('/update/api/logs/clear?nonce='+encodeURIComponent(nonce),{method:'POST'});}catch(e){}};
    el('restartDevice').onclick=async()=>{if(busy||!confirm('¿Reiniciar el microcontrolador ahora?'))return;busy=true;el('restartDevice').disabled=true;el('restartMessage').textContent='Solicitando reinicio…';try{const r=await fetch('/update/api/restart?nonce='+encodeURIComponent(nonce),{method:'POST'});const j=await r.json();el('restartMessage').textContent=j.message||'Reinicio solicitado.';if(!r.ok){busy=false;el('restartDevice').disabled=false;}}catch(e){el('restartMessage').textContent='El dispositivo se está reiniciando. Espera unos segundos y vuelve a abrir el portal.';}};
    refreshDiagnostics();
  </script>
</body>
</html>
)ESPOWER";
