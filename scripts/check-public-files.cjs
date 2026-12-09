// Scan tracked files only; never print a matched credential.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const checks = [
  ["Google API key", /AIza[\w-]{30,}/],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ["Private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["JWT", /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/],
  ["Service account", /"private_key_id"\s*:/],
];
let failures = 0;
for (const file of files) {
  if (file !== "tests/fixtures/firebase-users.json" && /(?:^|\/)(?:config\.h|\.env\.local|\.firebaserc|firebase-users\.json|keystore\.properties|local\.properties)$|\.(?:zip|bin|elf|map|jks|keystore|apk|aab|log)$/i.test(file)) {
    console.error(`Excluded file tracked: ${file}`); failures++;
  }
  if (/\.(?:png|webp|jpe?g|ico|jar|woff2?)$/i.test(file)) continue;
  const text = fs.readFileSync(file, "utf8");
  for (const [name, pattern] of checks) if (pattern.test(text)) {
    console.error(`${name}: ${file} (value hidden)`); failures++;
  }
}
if (failures) process.exitCode = 1;
else console.log(`Checked ${files.length} tracked files: no recognized credentials or excluded artifacts.`);
