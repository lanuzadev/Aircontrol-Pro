const fs = require('node:fs');
const path = require('node:path');

const directory = path.join(__dirname, 'ESPowerIRController');
const html = fs.readFileSync(path.join(directory, 'portal.html'), 'utf8');
fs.writeFileSync(
  path.join(directory, 'portal_page.h'),
  '#pragma once\nstatic const char PORTAL_PAGE[] PROGMEM = R"ESPOWER(' + html + ')ESPOWER";\n',
);
