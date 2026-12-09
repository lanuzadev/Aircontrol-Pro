const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'extras', 'portal.html'), 'utf8');
if (html.includes(')ESPOWER')) throw new Error('The HTML contains the raw-string terminator )ESPOWER.');
fs.writeFileSync(
  path.join(root, 'src', 'portal_page.h'),
  '#pragma once\nstatic const char PORTAL_PAGE[] PROGMEM = R"ESPOWER(' + html + ')ESPOWER";\n',
);
console.log('Generated ESPowerPortal/src/portal_page.h from extras/portal.html.');
