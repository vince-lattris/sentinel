import { tableOwnership } from './table-ownership.ts';

const maxPositionalParameters = 3;
const maxInjectedParameters = 5;

interface Context {
  report(problem: { node: unknown; message: string }): void;
}

type Visitor = Record<string, (node: unknown) => void>;

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && key in value
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined;
}

function parameterCount(fn: unknown): number {
  const parameters = field(fn, 'params');
  return Array.isArray(parameters)
    ? parameters.filter((parameter) => field(parameter, 'name') !== 'this').length
    : 0;
}

function isInjectedConstructor(fn: unknown): boolean {
  const method = field(fn, 'parent');
  if (field(method, 'type') !== 'MethodDefinition' || field(method, 'kind') !== 'constructor') {
    return false;
  }
  const decorators = field(field(field(method, 'parent'), 'parent'), 'decorators');
  return Array.isArray(decorators) && decorators.length > 0;
}

function onEveryFunction(check: (node: unknown) => void): Visitor {
  return Object.fromEntries(
    [
      'FunctionDeclaration',
      'FunctionExpression',
      'ArrowFunctionExpression',
      'TSDeclareFunction',
      'TSEmptyBodyFunctionExpression',
    ].map((type) => [type, check]),
  );
}

const maxParams = {
  create(context: Context): Visitor {
    return onEveryFunction((node) => {
      if (parameterCount(node) > maxPositionalParameters && !isInjectedConstructor(node)) {
        context.report({
          node,
          message: `Take at most ${maxPositionalParameters} positional parameters; more go in one named object.`,
        });
      }
    });
  },
};

const maxInjectedParams = {
  create(context: Context): Visitor {
    return onEveryFunction((node) => {
      if (parameterCount(node) > maxInjectedParameters && isInjectedConstructor(node)) {
        context.report({
          node,
          message: `This injectable takes more than ${maxInjectedParameters} constructor parameters. Should it split?`,
        });
      }
    });
  },
};

const yahooJsonImport = {
  create(context: Context): Visitor {
    function check(node: unknown, specifier: unknown): void {
      const name = field(specifier, 'value');
      if (
        typeof name === 'string' &&
        (name === 'lossless-json' || name.startsWith('lossless-json/'))
      ) {
        context.report({ node, message: 'Import lossless-json only inside the Yahoo adapter.' });
      }
    }

    const source = (node: unknown): void => check(node, field(node, 'source'));
    return {
      ImportDeclaration: source,
      ImportExpression: source,
      ExportAllDeclaration: source,
      ExportNamedDeclaration: source,
      TSImportType: source,
      TSExternalModuleReference: (node) => check(node, field(node, 'expression')),
      CallExpression(node) {
        const args = field(node, 'arguments');
        if (field(field(node, 'callee'), 'name') === 'require' && Array.isArray(args)) {
          check(node, args[0]);
        }
      },
    };
  },
};

export default {
  meta: { name: 'sentinel' },
  rules: {
    'max-params': maxParams,
    'max-injected-params': maxInjectedParams,
    'table-ownership': tableOwnership,
    'yahoo-json-import': yahooJsonImport,
  },
};
