#!/usr/bin/env node
// Menaikkan versi patch (1.0.0 -> 1.0.1) di ketiga file yang dipakai build:
// package.json, src-tauri/tauri.conf.json, dan src-tauri/Cargo.toml.
// Dipanggil otomatis oleh script build di package.json.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");
const write = (rel, content) => writeFileSync(path.join(root, rel), content);

// package.json -> sumber versi utama
const pkgPath = "package.json";
const pkg = JSON.parse(read(pkgPath));
const parts = pkg.version
  .split(".")
  .map((part) => Number.parseInt(part, 10) || 0);
while (parts.length < 3) parts.push(0);
const next = `${parts[0]}.${parts[1]}.${parts[2] + 1}`;

pkg.version = next;
write(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

// tauri.conf.json -> versi yang tertanam di APK/deb
const confPath = "src-tauri/tauri.conf.json";
const conf = JSON.parse(read(confPath));
conf.version = next;
write(confPath, `${JSON.stringify(conf, null, 2)}\n`);

// Cargo.toml -> hanya baris version pertama (bagian [package])
const cargoPath = "src-tauri/Cargo.toml";
const cargo = read(cargoPath);
write(cargoPath, cargo.replace(/^version = "[^"]+"/m, `version = "${next}"`));

console.log(`[version] dinaikkan ke ${next}`);
