const fs = require('node:fs');
const path = require('node:path');

const directory = path.join(__dirname, 'ESPower_IR_PortalUpdater');
const html = fs.readFileSync(path.join(directory, 'portal.html'), 'utf8');
if (html.includes(')ESPOWER')) throw new Error('The HTML contains the raw-string terminator )ESPOWER.');
fs.writeFileSync(
  path.join(directory, 'portal_page.h'),
  '#pragma once\nstatic const char PORTAL_PAGE[] PROGMEM = R"ESPOWER(' + html + ')ESPOWER";\n',
);
console.log('Generated ESP8266 portal_page.h from portal.html.');
