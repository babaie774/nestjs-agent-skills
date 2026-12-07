// Run: node --test skills/nestjs-auth-jwt-otp-rbac/scripts/tests
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'check-public-routes.mjs');

const BASE_CONTROLLER = `import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators';

@Controller('products')
export class ProductsController {
  // public: the catalog is open to guests
  @Public()
  @Get()
  list() {
    return [];
  }
}
`;

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'public-check-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  git('init', '-q');
  mkdirSync(join(dir, 'src/products'), { recursive: true });
  writeFileSync(join(dir, 'src/products/products.controller.ts'), BASE_CONTROLLER);
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base');
  return dir;
}

function run(dir) {
  const r = spawnSync('node', [script, dir], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout };
}

test('passes when nothing changed', () => {
  const dir = repo();
  assert.equal(run(dir).code, 0);
});

test('fails when a new route is made public without a reason', () => {
  const dir = repo();
  writeFileSync(
    join(dir, 'src/products/products.controller.ts'),
    BASE_CONTROLLER.replace(
      '  list() {',
      `  list() {
    return [];
  }

  @Public()
  @Get('export')
  exportAll() {`,
    ),
  );
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /ERROR src\/products\/products\.controller\.ts:\d+: skip-auth decorator added in the same change as a new route/);
});

test('accepts a new public route with a reason comment', () => {
  const dir = repo();
  writeFileSync(
    join(dir, 'src/products/products.controller.ts'),
    BASE_CONTROLLER.replace(
      '  list() {',
      `  list() {
    return [];
  }

  // public: guests can see product images
  @Public()
  @Get('images')
  images() {`,
    ),
  );
  assert.equal(run(dir).code, 0);
});

test('fails for a new untracked controller with @Public()', () => {
  const dir = repo();
  mkdirSync(join(dir, 'src/reports'), { recursive: true });
  writeFileSync(
    join(dir, 'src/reports/reports.controller.ts'),
    `@Controller('reports')
export class ReportsController {
  @Public()
  @Get('daily')
  daily() {
    return {};
  }
}
`,
  );
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /reports\.controller\.ts:3/);
});

test('fails when a whole controller is made public', () => {
  const dir = repo();
  writeFileSync(
    join(dir, 'src/products/products.controller.ts'),
    BASE_CONTROLLER.replace("@Controller('products')", "@Public()\n@Controller('products')"),
  );
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /whole controller/);
});

test('only warns for @Public() added to an existing route', () => {
  const dir = repo();
  const changed = BASE_CONTROLLER.replace('  // public: the catalog is open to guests\n  @Public()\n', '').replace(
    '  list() {',
    '  list() {\n    return [];\n  }\n\n  @Get(":id")\n  get() {',
  );
  // First commit a version with a protected route, then make it public in the change.
  writeFileSync(join(dir, 'src/products/products.controller.ts'), changed);
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'protected'], { cwd: dir });
  writeFileSync(join(dir, 'src/products/products.controller.ts'), changed.replace('  @Get(":id")', '  @Public()\n  @Get(":id")'));
  const r = run(dir);
  assert.equal(r.code, 0);
  assert.match(r.out, /WARN .*added to existing code/);
});

test('ignores test files', () => {
  const dir = repo();
  mkdirSync(join(dir, 'test'), { recursive: true });
  writeFileSync(join(dir, 'test/app.e2e-spec.ts'), "@Public()\n@Get('x')\nfoo() {}\n");
  assert.equal(run(dir).code, 0);
});

test('--log appends one JSON line per run with the findings', async () => {
  const { readFileSync } = await import('node:fs');
  const dir = repo();
  writeFileSync(
    join(dir, 'src/products/products.controller.ts'),
    BASE_CONTROLLER.replace('  list() {', "  list() {\n    return [];\n  }\n\n  @Public()\n  @Get('export')\n  exportAll() {"),
  );
  const logArgs = [script, '--log', '.review-stats/public-routes.jsonl', dir];
  spawnSync('node', logArgs, { encoding: 'utf8' });
  spawnSync('node', logArgs, { encoding: 'utf8' });
  const lines = readFileSync(join(dir, '.review-stats/public-routes.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].check, 'public-routes');
  assert.equal(lines[0].errors, 1);
  assert.match(lines[0].findings[0].where, /products\.controller\.ts:\d+/);
});
