const assert=require('node:assert/strict');
const {Readable}=require('node:stream');
const {createRequire}=require('node:module');
if(!process.env.FIREBASE_AUTH_EMULATOR_HOST||!process.env.FIREBASE_DATABASE_EMULATOR_HOST)throw Error('Solo emuladores');
const adminRequire=require;
const {initializeApp,deleteApp}=adminRequire('firebase-admin/app');
const {getDatabase}=adminRequire('firebase-admin/database');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
(async()=>{
 const owner='demo-owner-secondary', device='ir-transport-test';
 const app=initializeApp({projectId:'demo-espower',databaseURL:'https://demo-espower-default-rtdb.firebaseio.com'});
 const env=await initializeTestEnvironment({projectId:'demo-espower-default-rtdb',database:{rules:require('fs').readFileSync('database.rules.json','utf8')}});
 try{
  const signup=await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'ir-transport@example.test',password:'OnlyEmulator123!',returnSecureToken:true})});
  assert.equal(signup.status,200);const identity=await signup.json();
  const db=getDatabase(app),base=db.ref(`users/${owner}`);
  await base.child(`devices/${device}`).set({name:'IR emulado',room:'Laboratorio',brand:'Prueba',model:'',hardwareId:'ESP_TEST',createdAt:Date.now(),controllerUid:identity.localId});
  await db.ref(`controllerAssignments/${identity.localId}`).set({ownerUid:owner,deviceId:device,pairedAt:Date.now()});
  await base.child('commands/learn-stream-test').set({deviceId:device,kind:'learn',mappingId:'button_power_on',status:'pending',createdAt:Date.now(),expiresAt:Date.now()+120000});
  const mapping={id:'button_power_on',label:'Encender',icon:'power',protocol:'RAW',bits:0,frequencyKhz:38,code:Array.from({length:1023},(_,i)=>i===0?9000:i===1?4500:560).join(',')};
  const payload=Buffer.from(JSON.stringify(mapping)),chunks=[];for(let i=0;i<payload.length;i+=128)chunks.push(payload.subarray(i,i+128));
  const endpoint=`http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}/users/${owner}`;
  const options=`ns=demo-espower-default-rtdb&auth=${identity.idToken}&print=silent`;
  const response=await fetch(`${endpoint}/devices/${device}/mappings/button_power_on.json?${options}`,{method:'PUT',headers:{'Content-Type':'application/json','Content-Length':String(payload.length)},body:Readable.from(chunks),duplex:'half'});
  assert.equal(response.status,204);assert.equal(await response.text(),'');
  assert.deepEqual((await base.child(`devices/${device}/mappings/button_power_on`).get()).val(),mapping);
  assert.equal((await base.child('commands/learn-stream-test/status').get()).val(),'pending','subir no confirma antes de tiempo');
  for(let retry=0;retry<2;retry++){
   const ack=await fetch(`${endpoint}/commands/learn-stream-test.json?${options}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'acknowledged',acknowledgedAt:{'.sv':'timestamp'}})});
   assert.equal(ack.status,204);assert.equal(await ack.text(),'');
  }
  assert.equal((await base.child('commands/learn-stream-test/status').get()).val(),'acknowledged');
  assert.deepEqual((await base.child(`devices/${device}/mappings/button_power_on`).get()).val(),mapping,'reintentar ACK conserva la captura');
  console.log('OK: RAW de 1023 tiempos enviado por bloques, PUT silencioso 204, ACK separado y repetible con permisos reales del controlador emulado.');
 }finally{await env.cleanup();await deleteApp(app);}
})().catch(e=>{console.error(e);process.exitCode=1});
