#!/usr/bin/env node
// Missing-keys check: every locale must expose exactly the keys of the source
// locale (ar), with no empty values and matching ICU placeholders.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIR = path.join(ROOT, "messages");
const SOURCE = "ar";

const flatten = (value, prefix = "", out = new Map()) => {
  for (const [key, child] of Object.entries(value)) {
    const dotted = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) {
      flatten(child, dotted, out);
    } else {
      out.set(dotted, child);
    }
  }
  return out;
};

const placeholders = (message) =>
  [...new Set([...String(message).matchAll(/\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*[,}]/g)].map((m) => m[1]))]
    .sort()
    .join(",");

const locales = fs
  .readdirSync(DIR)
  .filter((file) => file.endsWith(".json"))
  .map((file) => ({ locale: path.basename(file, ".json"), file }));

// Usage check: a file that binds a translator to a namespace must only call it
// with keys that exist. Catches `t("key")` lookups that silently fall back.
const findSourceFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return findSourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });

const missingUsages = (catalog) => {
  const problems = [];
  for (const file of findSourceFiles(path.join(ROOT, "src"))) {
    const code = fs.readFileSync(file, "utf8");
    const bindings = [
      ...code.matchAll(
        /const\s+(\w+)\s*=\s*(?:await\s+)?(?:getTranslations|useTranslations)\(\s*\{?\s*(?:locale\s*,\s*)?(?:namespace:\s*)?"([\w.]+)"/g,
      ),
    ].map((match) => ({ index: match.index, name: match[1], namespace: match[2] }));

    for (const call of code.matchAll(/\b(\w+)\(\s*"([^"]+)"/g)) {
      const binding = bindings
        .filter((entry) => entry.name === call[1] && entry.index < call.index)
        .pop();
      if (!binding) continue;
      const key = `${binding.namespace}.${call[2]}`;
      if (!catalog.has(key)) {
        problems.push(`${path.relative(ROOT, file)}: uses missing key "${key}"`);
      }
    }
  }
  return [...new Set(problems)];
};

if (!locales.some((entry) => entry.locale === SOURCE)) {
  console.error(`i18n: source locale "${SOURCE}" not found in messages/`);
  process.exit(1);
}

const catalogs = new Map();
for (const { locale, file } of locales) {
  catalogs.set(locale, flatten(JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8"))));
}

const source = catalogs.get(SOURCE);
const problems = [];

for (const [locale, catalog] of catalogs) {
  for (const [key, value] of source) {
    if (!catalog.has(key)) problems.push(`${locale}: missing key "${key}"`);
    else if (String(catalog.get(key)).trim() === "") problems.push(`${locale}: empty value for "${key}"`);
    else if (placeholders(catalog.get(key)) !== placeholders(value)) {
      problems.push(
        `${locale}: placeholder mismatch for "${key}" (expected {${placeholders(value)}}, got {${placeholders(catalog.get(key))}})`,
      );
    }
  }
  for (const key of catalog.keys()) {
    if (!source.has(key)) problems.push(`${locale}: extra key "${key}" not present in ${SOURCE}`);
  }
}

const total = source.size;
for (const problem of missingUsages(source)) problems.push(problem);

if (problems.length > 0) {
  console.error(`i18n: ${problems.length} problem(s) across ${locales.length} locales`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(
  `i18n: ${locales.length} locales x ${total} keys match ${SOURCE} (no missing, extra or empty keys)`,
);
