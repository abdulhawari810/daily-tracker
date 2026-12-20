#!/usr/bin/env node
// Align + sign APK Android tanpa path keystore yang di-hardcode.
// Mencari build-tools terbaru di Android SDK, memakai keystore di
// $ANDROID_KEYSTORE_DIR (default: $HOME/android-keys), lalu menyimpan
// salinan hasil rilis sebagai daily-tracker-v<versi>.apk.
//
// Pemakaian: npm run apk:release-local

import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;

const fail = (message) => {
  console.error(`[apk] ${message}`);
  process.exit(1);
};

if (!sdk) fail("ANDROID_HOME / ANDROID_SDK_ROOT belum diatur.");

// build-tools terbaru (urut versi numerik, bukan alfabetis).
const buildToolsRoot = path.join(sdk, "build-tools");
if (!existsSync(buildToolsRoot)) {
  fail(`build-tools tidak ditemukan di ${buildToolsRoot}`);
}
const versionKey = (version) =>
  version.split(".").map((part) => Number.parseInt(part, 10) || 0);
const buildTools = readdirSync(buildToolsRoot).sort((a, b) => {
  const [av, bv] = [versionKey(a), versionKey(b)];
  for (let i = 0; i < Math.max(av.length, bv.length); i += 1) {
    if ((av[i] || 0) !== (bv[i] || 0)) return (av[i] || 0) - (bv[i] || 0);
  }
  return 0;
}).at(-1);

const toolsDir = path.join(buildToolsRoot, buildTools);
const zipalign = path.join(toolsDir, "zipalign");
const apksigner = path.join(toolsDir, "apksigner");
if (!existsSync(zipalign) || !existsSync(apksigner)) {
  fail(`zipalign/apksigner tidak ditemukan di ${toolsDir}`);
}

// Keystore: bisa dioverride lewat env, default $HOME/android-keys.
const keystoreDir =
  process.env.ANDROID_KEYSTORE_DIR || path.join(process.env.HOME, "android-keys");
const keystore = path.join(keystoreDir, "daily-tracker.keystore");
const keystorePass = path.join(keystoreDir, "daily-tracker.keystore.pass");
const keyPass = path.join(keystoreDir, "daily-tracker.keystore.keypass");
for (const file of [keystore, keystorePass, keyPass]) {
  if (!existsSync(file)) fail(`File keystore tidak ditemukan: ${file}`);
}

// APK universal hasil build terbaru.
const apkDir = path.join(
  root,
  "src-tauri/gen/android/app/build/outputs/apk/universal/release",
);
if (!existsSync(apkDir)) {
  fail(`APK belum dibuild di ${apkDir}. Jalankan "npm run tauri-apk" dulu.`);
}
const candidates = readdirSync(apkDir)
  .filter((name) => name.endsWith(".apk"))
  .map((name) => path.join(apkDir, name))
  .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
if (candidates.length === 0) {
  fail(`Tidak ada file APK di ${apkDir}.`);
}
const input = candidates[0];

const aligned = path.join(root, "daily-tracker.apk");
const signed = path.join(root, "daily-tracker-signed.apk");

console.log(`[apk] Input      : ${path.relative(root, input)}`);
console.log(`[apk] Build tools: ${buildTools}`);

execFileSync(zipalign, ["-f", "4", input, aligned], { stdio: "inherit" });
execFileSync(
  apksigner,
  [
    "sign",
    "--ks",
    keystore,
    "--ks-pass",
    `file:${keystorePass}`,
    "--key-pass",
    `file:${keyPass}`,
    "--out",
    signed,
    aligned,
  ],
  { stdio: "inherit" },
);
execFileSync(apksigner, ["verify", "--print-certs", signed], {
  stdio: "inherit",
});

const { version } = JSON.parse(
  readFileSync(path.join(root, "package.json"), "utf8"),
);
const release = path.join(root, `daily-tracker-v${version}.apk`);
copyFileSync(signed, release);

console.log(`[apk] Selesai: ${path.basename(signed)} + ${path.basename(release)}`);
