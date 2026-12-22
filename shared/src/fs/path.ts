/** Pure POSIX-style path helpers. All results are absolute and normalized. */

export function splitPath(path: string): string[] {
  const parts: string[] = [];
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') parts.pop();
    else parts.push(segment);
  }
  return parts;
}

/** Collapse `.`, `..` and duplicate slashes. `..` above the root stays at the root. */
export function normalizePath(path: string): string {
  return '/' + splitPath(path).join('/');
}

/** Resolve `input` against `cwd` (which must be absolute). */
export function resolvePath(cwd: string, input: string): string {
  return normalizePath(input.startsWith('/') ? input : `${cwd}/${input}`);
}

export function joinPath(...segments: string[]): string {
  return normalizePath(segments.join('/'));
}

export function dirname(path: string): string {
  const parts = splitPath(path);
  parts.pop();
  return '/' + parts.join('/');
}

export function basename(path: string): string {
  return splitPath(path).at(-1) ?? '/';
}
