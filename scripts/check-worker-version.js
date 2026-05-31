#!/usr/bin/env node
import { readFileSync } from "node:fs";

const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const bundle = readFileSync(new URL("../dist-worker/index.js", import.meta.url), "utf8");

const match =
  bundle.match(/PACKAGE_VERSION\s*=\s*["']([^"']+)["']/) ??
  bundle.match(/PACKAGE_VERSION\s*=\s*true\s*\?\s*["']([^"']+)["']/);

if (!match) {
  console.error("Could not find PACKAGE_VERSION in dist-worker/index.js");
  process.exit(1);
}

const bundledVersion = match[1];
if (bundledVersion !== packageJson.version) {
  console.error(
    `Worker bundle version drift: package.json is ${packageJson.version}, but dist-worker has ${bundledVersion}`,
  );
  process.exit(1);
}

console.log(`Worker bundle version matches package.json: ${bundledVersion}`);
