const fs=require('node:fs');
const file='firebase-users.json';
if(process.env.AIRCONTROL_RULES_CONFIG)throw Error('No desplegar reglas de fixtures. Elimina AIRCONTROL_RULES_CONFIG.');
if(!fs.existsSync(file))throw Error('Crea firebase-users.json desde el ejemplo y habilita los UID reales localmente.');
const {allowedUids}=JSON.parse(fs.readFileSync(file,'utf8'));
if(!Array.isArray(allowedUids)||!allowedUids.length||allowedUids.some(x=>!/^[\w-]+$/.test(x)||x.startsWith('demo-')))throw Error('La lista local de propietarios debe contener UID reales, no fixtures.');
require('./local-project.cjs');
require('./database-rules.cjs');
console.log('Reglas locales regeneradas para el despliegue seleccionado.');
