#!/usr/bin/env node
// Design-system guard: themes must define the same tokens, the design page must
// only reference tokens that exist, and text tokens must stay readable.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
const designPage = readFileSync(
  join(root, "src/app/[locale]/design/page.tsx"),
  "utf8",
);
const failures = [];
const report = [];

function parseThemes(source) {
  const themes = {};
  let selector = null;
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    const open = line.match(/^([^{}@;][^{}]*)\{\s*$/);
    if (open) selector = open[1].trim();
    if (line.startsWith("}")) selector = null;
    const token = line.match(/^(--[a-z0-9-]+)\s*:\s*([^;]+);/);
    if (token && selector) {
      const isDark = /data-theme\s*=\s*["']dark["']|\.dark\b/.test(selector);
      const isLight = /^:root\b/.test(selector) && !isDark;
      if (isDark || isLight) (themes[isDark ? "dark" : "light"] ??= {})[token[1]] = token[2].trim();
    }
  }
  return themes;
}

const themes = parseThemes(css);
for (const name of ["light", "dark"]) {
  if (!themes[name]) failures.push(`theme "${name}" not found in globals.css`);
}
if (themes.light && themes.dark) {
  const light = new Set(Object.keys(themes.light));
  const dark = new Set(Object.keys(themes.dark));
  for (const token of light) if (!dark.has(token)) failures.push(`--${token} is missing in the dark theme`);
  for (const token of dark) if (!light.has(token)) failures.push(`--${token} is missing in the light theme`);
  report.push(`tokens: ${light.size} light / ${dark.size} dark`);
}

const usedTokens = new Set([...designPage.matchAll(/"(--[a-z0-9-]+)"/g)].map((m) => m[1]));
for (const token of usedTokens) {
  if (themes.light && !themes.light[token]) failures.push(`design page shows ${token}, which globals.css does not define`);
}
report.push(`design page tokens: ${usedTokens.size}, all defined`);

function hex(value) {
  const match = value?.match(/^#([0-9a-f]{6})$/i);
  if (!match) return null;
  const n = parseInt(match[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance([r, g, b]) {
  const channel = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS = [
  ["--ink", "--bg"],
  ["--ink", "--surface"],
  ["--ink-muted", "--surface"],
  ["--accent-fg", "--accent"],
  ["--success-text", "--success-weak"],
  ["--warning-text", "--warning-weak"],
  ["--danger-text", "--danger-weak"],
  ["--info-text", "--info-weak"],
];
const MIN_RATIO = 4.5;

for (const [themeName, tokens] of Object.entries(themes)) {
  for (const [fg, bg] of PAIRS) {
    const front = hex(tokens[fg]);
    const back = hex(tokens[bg]);
    if (!front || !back) {
      failures.push(`${themeName}: cannot measure ${fg} on ${bg} (expected #rrggbb)`);
      continue;
    }
    const ratio = contrast(front, back);
    const line = `${themeName.padEnd(5)} ${fg.padEnd(15)} on ${bg.padEnd(15)} ${ratio.toFixed(2)}:1`;
    if (ratio < MIN_RATIO) failures.push(`${line} is below ${MIN_RATIO}:1`);
    else report.push(line);
  }
}

for (const line of report) console.log(`  ${line}`);
if (failures.length) {
  console.error(`\ndesign:check failed (${failures.length})`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`\ndesign:check passed: ${PAIRS.length * 2} contrast pairs >= ${MIN_RATIO}:1`);
