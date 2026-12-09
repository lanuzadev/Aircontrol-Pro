// Habilita únicamente una cuenta que el administrador eligió explícitamente.
const fs = require("node:fs");
const auth = require("firebase-tools/lib/auth");
const { findUser } = require("firebase-tools/lib/gcp/auth");
const uid = process.argv[2];
if (!uid || !/^[\w-]+$/.test(uid))
  throw new Error("Uso: npm run allow-user -- UID");
const { project } = require("./local-project.cjs");
const account = auth.getProjectDefaultAccount(process.cwd());
if (!account) throw new Error("Inicia sesión en Firebase CLI.");
auth.setActiveAccount({}, account);
(async () => {
  const user = await findUser(project, undefined, undefined, uid);
  if (!user || user.disabled)
    throw new Error("La cuenta no existe o está deshabilitada.");
  const config = JSON.parse(fs.readFileSync("firebase-users.json", "utf8"));
  config.allowedUids = [...new Set([...config.allowedUids, uid])];
  fs.writeFileSync(
    "firebase-users.json",
    JSON.stringify(config, null, 2) + "\n",
  );
  require("./database-rules.cjs");
  console.log(
    "Cuenta habilitada en las reglas locales. Publica con: npx firebase deploy --only database --project " +
      project,
  );
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
