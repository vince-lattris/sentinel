import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const banned = /\bv-html\b|\binnerHTML\b|\bouterHTML\b/;
const scriptBlock = /<script\b[^>]*>([\s\S]*?)<\/script>/g;
const maxScriptLines = 30;

function rawHtmlFindings(name: string, source: string): string[] {
  return source
    .split('\n')
    .flatMap((line, index) =>
      banned.test(line)
        ? [
            `${name}:${index + 1}: raw HTML is banned; render text, or sanitise through the one sanitiser`,
          ]
        : [],
    );
}

function scriptWarnings(name: string, source: string): string[] {
  const lines = [...source.matchAll(scriptBlock)].reduce(
    (total, block) =>
      total + (block[1] ?? '').split('\n').filter((line) => line.trim() !== '').length,
    0,
  );
  return lines > maxScriptLines
    ? [
        `${name}: warning: the script block is ${lines} lines, over ${maxScriptLines}; does logic belong in a .ts file?`,
      ]
    : [];
}

const files = readdirSync(join(root, 'web', 'src'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.vue'))
  .map((entry) => {
    const path = join(entry.parentPath, entry.name);
    return { name: relative(root, path), source: readFileSync(path, 'utf8') };
  });

const warnings = files.flatMap(({ name, source }) => scriptWarnings(name, source));
const findings = files.flatMap(({ name, source }) => rawHtmlFindings(name, source));

if (warnings.length > 0) {
  process.stderr.write(`${warnings.join('\n')}\n`);
}
if (findings.length > 0) {
  process.stderr.write(`${findings.join('\n')}\n`);
  process.exit(1);
}
