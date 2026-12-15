import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');

test('production build contains the browser app and excludes the development server', async () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: root, stdio: 'pipe' });

  for (const asset of ['index.html', 'styles.css', 'app.js', 'simulation.js', 'favicon.svg', 'icon.png']) {
    await access(path.join(output, asset));
  }

  const html = await readFile(path.join(output, 'index.html'), 'utf8');
  assert.match(html, /\/styles\.css/);
  assert.match(html, /\/app\.js/);
  await assert.rejects(access(path.join(output, 'server.mjs')));
});
