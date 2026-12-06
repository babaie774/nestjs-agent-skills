#!/usr/bin/env node
// Find logging problems in a NestJS codebase:
// - console.* calls (use the Nest Logger / pino instead)
// - logs that may contain secrets (password, token, secret, otp code, card)
// - string-built log messages that should be structured objects
// Usage: node check-logging.mjs [srcDir=src]
// Add "log-ok:" in a comment on the line above to accept a reviewed line.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const srcDir = process.argv[2] ?? 'src';
const SECRET = /\b(password|passwd|secret|token|authorization|otp|code|cvv|card(number)?)\b/i;

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const full = join(dir, n);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.ts$/.test(n) && !/\.spec\.ts$/.test(n) ? [full] : [];
  });
}

let errors = 0;
let warnings = 0;
for (const file of walk(srcDir)) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/log-ok:/.test(lines[i - 1] ?? '') || /log-ok:/.test(line)) return;
    const where = `${relative(process.cwd(), file)}:${i + 1}`;
    if (/\bconsole\.(log|info|warn|error|debug)\(/.test(line)) {
      console.log(`ERROR ${where}: console.* call. Use Logger from @nestjs/common.`);
      errors++;
    }
    const call = line.match(/\b(logger|this\.logger|Logger)\.(log|info|warn|error|debug|verbose)\((.*)/);
    if (!call) return;
    const argsText = call[3];
    const interpolated = [...argsText.matchAll(/\$\{([^}]+)\}/g)].map((m) => m[1]);
    if (interpolated.some((v) => SECRET.test(v)) || /\{[^}]*\b(password|token|secret|code)\b[^}]*\}/i.test(argsText)) {
      console.log(`ERROR ${where}: log may contain a secret. Remove it or rely on redaction.`);
      errors++;
    } else if (interpolated.length > 0) {
      console.log(`WARN  ${where}: string-built message. Prefer logger.log({ orderId, userId }, 'Order created').`);
      warnings++;
    }
  });
}
console.log(`\n${errors} error(s), ${warnings} warning(s).`);
process.exit(errors > 0 ? 1 : 0);
