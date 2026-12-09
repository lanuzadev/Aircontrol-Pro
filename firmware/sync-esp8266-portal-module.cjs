// Refresh the shared updater helper copied into sketches for Arduino IDE builds.
const fs = require('node:fs');
const path = require('node:path');

const firmwareDir = __dirname;
const source = path.join(firmwareDir, 'ESPower_IR_PortalUpdater', 'ESPowerWebOTA.h');
const targets = ['ESPowerIRController', 'ESPower_IR_WebOTA'];

for (const target of targets) {
  fs.copyFileSync(source, path.join(firmwareDir, target, 'ESPowerWebOTA.h'));
}

console.log(`Synchronized ESPowerWebOTA.h into ${targets.length} ESP8266 application sketches.`);
