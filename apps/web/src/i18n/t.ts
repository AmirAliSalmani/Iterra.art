import en from './en.json';

type Tree = { [k: string]: string | Tree };

/**
 * Looks up UI copy by dotted key ("nav.learn") and fills {placeholders}.
 * Throws on a missing key so a typo fails the build instead of shipping blank text.
 */
export function t(key: string, vars?: Record<string, string | number>): string {
  let node: string | Tree | undefined = en as Tree;
  for (const part of key.split('.')) {
    node = typeof node === 'object' ? node[part] : undefined;
  }
  if (typeof node !== 'string') throw new Error(`Missing copy for "${key}" in en.json`);
  if (!vars) return node;
  return node.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}
