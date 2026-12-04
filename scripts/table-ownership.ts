import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

interface Context {
  readonly filename: string;
  readonly cwd: string;
  readonly options: readonly unknown[];
  report(problem: { node: unknown; message: string }): void;
}

type Visitor = Record<string, (node: unknown) => void>;

const root = resolve(import.meta.dirname, '..');
const sourceRoot = join('server', 'src');
const migrationsRoot = join(root, 'server', 'migrations');
const migrationsRunner = join('server', 'src', 'database', 'migrations.ts');
const namingKeywords = 'from|join|into|update|table|references';
const quoteOpen = '["`\\[]';
const quoteClose = '["`\\]]';
const createTable = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([a-z_][a-z0-9_]*)"?/gi;

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && key in value
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined;
}

function readOwners(options: readonly unknown[]): Map<string, string[]> {
  const owners = new Map<string, string[]>();
  const declared = field(options[0], 'owners');
  if (typeof declared !== 'object' || declared === null) {
    return owners;
  }
  for (const [module, tables] of Object.entries(declared)) {
    owners.set(
      module,
      Array.isArray(tables)
        ? tables.filter((table): table is string => typeof table === 'string')
        : [],
    );
  }
  return owners;
}

function fromRoot({ filename, cwd }: { filename: string; cwd: string }): string {
  return relative(root, resolve(cwd, filename));
}

function moduleOf(location: { filename: string; cwd: string }): string | null {
  const parts = fromRoot(location).split(sep);
  const source = sourceRoot.split(sep);
  const inside = source.every((part, index) => parts[index] === part);
  return inside && parts.length > source.length + 1 ? (parts[source.length] ?? null) : null;
}

function migratedTables(): string[] {
  const directory = migrationsRoot;
  return readdirSync(directory)
    .filter((name) => name.endsWith('.sql'))
    .flatMap((name) =>
      [...readFileSync(join(directory, name), 'utf8').matchAll(createTable)].flatMap((match) =>
        match[1] === undefined ? [] : [match[1].toLowerCase()],
      ),
    );
}

function textOf(node: unknown): string | null {
  const type = field(node, 'type');
  if (type === 'Literal') {
    const value = field(node, 'value');
    return typeof value === 'string' ? value : null;
  }
  const quasis = field(node, 'quasis');
  if (type === 'TemplateLiteral' && Array.isArray(quasis)) {
    return quasis
      .map((quasi: unknown) => {
        const cooked = field(field(quasi, 'value'), 'cooked');
        return typeof cooked === 'string' ? cooked : '';
      })
      .join('?');
  }
  return null;
}

function namesTable(text: string, table: string): boolean {
  const schema = `(?:${quoteOpen}?(?:main|temp)${quoteClose}?\\s*\\.\\s*)?`;
  const pattern = `\\b(?:${namingKeywords})(?=[\\s(])\\s*\\(?\\s*${schema}${quoteOpen}?${table}(?![A-Za-z0-9_])`;
  return new RegExp(pattern, 'i').test(text);
}

function bareTableName(text: string | null): string | null {
  return text === null
    ? null
    : text
        .replace(new RegExp(`^${quoteOpen}?(?:main|temp)${quoteClose}?\\.`, 'i'), '')
        .replace(new RegExp(`^${quoteOpen}?([A-Za-z0-9_]+)${quoteClose}?$`), '$1');
}

function ownersProblems({
  owners,
  tables,
}: {
  owners: Map<string, string[]>;
  tables: string[];
}): string[] {
  const claimed = [...owners.values()].flat();
  return [
    ...tables
      .filter((table) => !claimed.includes(table))
      .map((table) => `The table ${table} has no owner in sentinel/table-ownership.`),
    ...claimed
      .filter((table) => !tables.includes(table))
      .map((table) => `sentinel/table-ownership names ${table}, which no migration creates.`),
    ...[...new Set(claimed)]
      .filter((table) => claimed.filter((other) => other === table).length > 1)
      .map((table) => `The table ${table} has more than one owner.`),
  ];
}

function importedModule({
  specifier,
  filename,
  cwd,
}: {
  specifier: string;
  filename: string;
  cwd: string;
}): { module: string; path: string } | null {
  if (!specifier.startsWith('.')) {
    return null;
  }
  const target = resolve(dirname(resolve(cwd, filename)), specifier);
  const module = moduleOf({ filename: target, cwd });
  return module === null ? null : { module, path: relative(root, target) };
}

export const tableOwnership = {
  meta: {
    schema: [
      {
        type: 'object',
        properties: {
          owners: {
            type: 'object',
            additionalProperties: { type: 'array', items: { type: 'string' } },
          },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context: Context): Visitor {
    const owners = readOwners(context.options);
    const own = moduleOf(context);
    const ownTables = own === null ? [] : (owners.get(own) ?? []);
    const foreign = [...owners.entries()].flatMap(([module, tables]) =>
      module === own ? [] : tables.map((table) => ({ module, table })),
    );
    const visitor: Visitor = {};
    if (fromRoot(context) === migrationsRunner) {
      visitor.Program = (node) => {
        for (const message of ownersProblems({
          owners,
          tables: migratedTables(),
        })) {
          context.report({ node, message });
        }
      };
    }
    if (own === null) {
      return visitor;
    }
    const check = (node: unknown): void => {
      const text = textOf(node);
      if (text === null) {
        return;
      }
      for (const { module, table } of foreign) {
        if (!ownTables.includes(table) && namesTable(text, table)) {
          context.report({
            node,
            message: `${own} names the table ${table}, which ${module} owns. Reach it through ${module}'s index.ts.`,
          });
        }
      }
    };
    visitor.Literal = check;
    visitor.TemplateLiteral = check;
    visitor.Property = (node) => {
      if (field(field(node, 'key'), 'name') !== 'table') {
        return;
      }
      const named = bareTableName(textOf(field(node, 'value')));
      const owner = foreign.find(({ table }) => table === named && !ownTables.includes(table));
      if (owner !== undefined) {
        context.report({
          node,
          message: `${own} declares the table ${owner.table}, which ${owner.module} owns.`,
        });
      }
    };
    visitor.ImportDeclaration = (node) => {
      const specifier = field(field(node, 'source'), 'value');
      if (typeof specifier !== 'string') {
        return;
      }
      const target = importedModule({ specifier, filename: context.filename, cwd: context.cwd });
      if (
        target !== null &&
        target.module !== own &&
        /(^|[\\/])entities[\\/]|\.entity(\.[jt]s)?$/.test(target.path)
      ) {
        context.report({
          node,
          message: `${own} imports an entity of ${target.module}. An entity belongs to its own module.`,
        });
      }
    };
    return visitor;
  },
};
