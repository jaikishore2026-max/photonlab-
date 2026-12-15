import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, 'dist');
const files = ['index.html', 'styles.css', 'app.js', 'simulation.js', 'favicon.svg', 'icon.png'];

await mkdir(output, { recursive: true });
await Promise.all(files.map((file) => copyFile(path.join(root, file), path.join(output, file))));
console.log(`Built ${files.length} static assets in dist/`);
