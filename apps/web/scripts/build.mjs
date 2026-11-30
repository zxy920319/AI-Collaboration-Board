import { cp, mkdir } from 'node:fs/promises';

// Preserve classic scripts and runtime-resolved photo paths in this reference demo.
// Production React bundling is a later increment, after business contracts settle.
const source = new URL('../../../prototypes/collaboration-hifi/', import.meta.url);
const output = new URL('../dist/', import.meta.url);
await mkdir(output, { recursive: true });
for (const path of ['index.html', 'styles.css', 'app.js', 'assets', 'shots']) {
  await cp(new URL(path, source), new URL(path, output), { recursive: true });
}
console.log('Built reference prototype with original scripts and assets.');
