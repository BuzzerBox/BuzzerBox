import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {dirname, resolve} from 'node:path';

const areas = {
  CU: ['client/unit', 'client/src'],
  CE: ['client/e2e', 'deploy/e2e/tests'],
  FU: ['firmware/unit', 'firmware/wireless-buzzer/test'],
  SU: ['server/unit', 'server/tests'], SE: ['server/e2e'], FE: ['firmware/e2e'], SHU: ['shared/unit'],
};
const root = 'docs/tests';
const active = new Map();
const retired = new Set();
const definitions = new Map();
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
function error(message) {
  console.error(message);
  process.exitCode = 1;
}
function files(dir, suffix) {
  return readdirSync(dir, {recursive: true, withFileTypes: true})
    .filter(entry => entry.isFile() && entry.name.endsWith(suffix))
    .map(entry => resolve(entry.parentPath, entry.name));
}
function valid(id, prefix) {
  const digits = id?.slice(prefix.length);
  return id?.startsWith(prefix) && /^\d{4,}$/.test(digits) && Number(digits) > 0 &&
    String(Number(digits)).padStart(4, '0') === digits;
}

for (const [prefix, [, source]] of Object.entries(areas)) {
  if (!source) continue;
  let missing = 0;
  const unity = prefix === 'FU';
  for (const file of files(source, unity ? '.cpp' : '.spec.ts')) {
    const code = read(file);
    const pattern = unity ? /^\s*RUN_TEST\((test_\w+)\)/gm
      : /^\s*(?:[fx]?it|test(?:\.only|\.skip|\.fixme)?)\(\s*(['"\x60])(.+?)\1\s*,/gm;
    for (const match of code.matchAll(pattern)) {
      const title = unity ? match[1] : match[2];
      const id = unity ? title.match(/^test_([A-Z]+\d*)_/)?.[1] : title.match(/^\[([^\]]*)\] /)?.[1];
      if (!id) {
        if (title.startsWith('[')) error(file + ': malformed ID in ' + title);
        missing++;
        continue;
      }
      if (!valid(id, prefix)) error(file + ': invalid ID ' + id);
      if (definitions.has(id)) error(id + ': duplicate test ID');
      if (unity && !code.includes('void ' + title + '(')) error(id + ': missing Unity function');
      definitions.set(id, {file, title});
    }
  }
  console.log(prefix + ': ' + missing + ' definitions without IDs (informational)');
}

const catalog = read(root + '/README.md');
for (const [prefix, [area]] of Object.entries(areas)) {
  const dir = root + '/' + area;
  if (!existsSync(dir)) continue;
  if (!catalog.includes('](' + area + '/README.md)')) error(area + ': missing catalog link');
  const index = read(dir + '/README.md');
  const [rows, history = ''] = index.split(/^## Retired IDs$/m);
  for (const line of history.split('\n').filter(line => line.trim())) {
    const id = line.match(/^- (\w+)\b/)?.[1];
    if (!valid(id, prefix) || retired.has(id)) error(area + ': invalid retirement ' + line);
    retired.add(id);
  }
  for (const row of rows.split('\n').filter(line => line.startsWith('|') && !/^\| (ID |---)/.test(line))) {
    const [, id, target, summary] = row.match(/^\| \[(\w+)\]\(([^)]+)\) \| ([^|]+) \|$/) ?? [];
    if (!valid(id, prefix) || target !== id + '.md') {
      error(area + ': invalid index row ' + row);
      continue;
    }
    if (active.has(id)) error(id + ': duplicate index entry');
    active.set(id, resolve(dir, target));
    const file = dir + '/' + target;
    if (!existsSync(file)) {
      error(file + ': missing detail page');
      continue;
    }
    const page = read(file);
    if (!page.startsWith('# ' + id + ' – ')) error(file + ': incorrect heading');
    const sections = new Map(page.split(/^## /m).slice(1).map(block => {
      const [name, ...lines] = block.split('\n');
      return [name, lines.join('\n').trim()];
    }));
    for (const name of ['Summary', 'Test reference', 'Preconditions', 'Procedure', 'Expected results']) {
      if (!sections.get(name)) error(file + ': missing ' + name);
    }
    if (sections.get('Summary') !== summary) error(id + ': summaries differ');
    const ref = sections.get('Test reference') ?? '';
    const link = ref.match(/^- Source: \[.+?\]\((.+?)\)$/m)?.[1];
    const def = definitions.get(id);
    if (!link || resolve(dir, link) !== def?.file || !ref.split('\n').includes('- Test: ' + '\x60' + def?.title + '\x60')) {
      error(id + ': check source, test ID and exact title');
    }
  }
}
for (const id of definitions.keys()) if (!active.has(id)) error(id + ': missing index entry');
for (const id of retired) if (active.has(id) || definitions.has(id)) error(id + ': retired ID reused');
for (const file of files(root, '.md')) {
  const name = file.split(/[\\/]/).pop();
  const id = name.slice(0, -3);
  if (name !== 'README.md' && file !== active.get(id)) {
    error(file + ': orphan detail page');
  }
  for (const [, link] of read(file).matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
    if (!existsSync(resolve(dirname(file), link))) error(file + ': broken link ' + link);
  }
}
console.log(active.size + ' catalog entries checked.');
