#!/usr/bin/env node
// One version and one build number for both stores.
//
//   node scripts/version.mjs            new build number, same version
//   node scripts/version.mjs 1.1.0      new version and build number
//
// The build number is the date and hour in Singapore (YYMMDDHH, e.g. 26123009). Android gets
// it as versionCode; the App Store gets <major>.<minor>.<build> as CFBundleVersion (the Mac
// release script reads it from here), so Play and the App Store show the same build.
import { readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2];
if (version && !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error("Version looks like 1.2.3");
  process.exit(1);
}
const now = new Date(Date.now() + 8 * 3600 * 1000).toISOString(); // Singapore time
const build = Number(now.slice(2, 4) + now.slice(5, 7) + now.slice(8, 10) + now.slice(11, 13));

const conf = "src-tauri/tauri.conf.json";
const c = JSON.parse(readFileSync(conf, "utf8"));
if (version) c.version = version;
if (c.bundle.android?.versionCode && c.bundle.android.versionCode >= build) {
  console.error(`Build ${c.bundle.android.versionCode} is already this hour's; wait for the next hour or edit it by hand.`);
  process.exit(1);
}
c.bundle.android = { ...c.bundle.android, versionCode: build };
c.bundle.iOS = { ...c.bundle.iOS, bundleVersion: `${c.version.split(".").slice(0, 2).join(".")}.${build}` };
writeFileSync(conf, JSON.stringify(c, null, 2) + "\n");

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
pkg.version = c.version;
writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");

console.log(`FitTogether ${c.version}, build ${build}: Android versionCode ${build}, iOS ${c.bundle.iOS.bundleVersion}`);
