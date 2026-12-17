import { describe, expect, it } from 'vitest';
import {
  HOME_DIR,
  GITHUB_MOUNT_ROOT,
  basename,
  dirname,
  joinPath,
  mountPath,
  normalizePath,
  resolveLocation,
  resolvePath,
} from '../src/lib/path';
import { CalcError, evaluateExpression, formatCalcNumber } from '../src/lib/calc';
import { compactDiff, computeLineDiff } from '../src/lib/diff';
import {
  buildReaderDocument,
  normalizeAddress,
  validateProxyTemplate,
} from '../src/lib/browserReader';
import { parseRepoInput } from '../src/lib/github';
import { listDirectory } from '../src/lib/fsView';
import { createInitialFiles } from '../src/store/fs';
import type { LocalFileEntry, MountedRepo, TreeEntry } from '../src/types';

describe('virtual path utilities', () => {
  it('normalizes separators, dot segments and traversal', () => {
    expect(normalizePath('/home/nova/../nova/./Desktop/')).toBe('/home/nova/Desktop');
    expect(normalizePath('///')).toBe('/');
    expect(normalizePath('/../../etc')).toBe('/etc');
    expect(normalizePath('a\\b\\..\\c')).toBe('/a/c');
  });

  it('joins and resolves home-relative paths', () => {
    expect(joinPath('/home/nova', 'Projects', 'hello.js')).toBe('/home/nova/Projects/hello.js');
    expect(resolvePath('/home/nova/Projects', '..')).toBe('/home/nova');
    expect(resolvePath('/tmp', '~/Documents')).toBe('/home/nova/Documents');
    expect(resolvePath('/tmp', '~')).toBe(HOME_DIR);
    expect(dirname('/home/nova/Projects/hello.js')).toBe('/home/nova/Projects');
    expect(basename('/home/nova/Projects/hello.js')).toBe('hello.js');
  });

  it('classifies local, mount-root and repository locations', () => {
    expect(resolveLocation('/home/nova/Desktop')).toEqual({ kind: 'local', path: '/home/nova/Desktop' });
    expect(resolveLocation(GITHUB_MOUNT_ROOT)).toEqual({ kind: 'github-root', path: GITHUB_MOUNT_ROOT, owner: undefined });
    const loc = resolveLocation('/mnt/github/daomengkillerg/dsh-launcher/desktop/src/App.tsx');
    expect(loc.kind).toBe('github');
    if (loc.kind === 'github') {
      expect(loc.repoId).toBe('daomengkillerg/dsh-launcher');
      expect(loc.subpath).toBe('desktop/src/App.tsx');
      expect(mountPath(loc.repoId, loc.subpath)).toBe(loc.path);
    }
  });
});

describe('GitHub repository input parsing', () => {
  it('accepts shorthand, https, ssh and trailing git suffixes', () => {
    expect(parseRepoInput('owner/repo')).toMatchObject({ owner: 'owner', repo: 'repo', fullName: 'owner/repo' });
    expect(parseRepoInput('https://github.com/owner/repo.git')).toMatchObject({ fullName: 'owner/repo' });
    expect(parseRepoInput('https://github.com/owner/repo/tree/main')).toMatchObject({ fullName: 'owner/repo' });
    expect(parseRepoInput('git@github.com:owner/my.repo.git')).toMatchObject({ fullName: 'owner/my.repo' });
    expect(parseRepoInput(' github.com/owner/repo/ ')).toMatchObject({ fullName: 'owner/repo' });
  });

  it('rejects malformed input', () => {
    expect(() => parseRepoInput('')).toThrow('请输入仓库地址');
    expect(() => parseRepoInput('justoneword')).toThrow('仓库格式');
    expect(() => parseRepoInput('owner/../bad')).toThrow('不支持的字符');
  });
});

describe('calculator expression engine', () => {
  it('respects operator precedence, parentheses, unary minus and powers', () => {
    expect(evaluateExpression('7+8')).toBe(15);
    expect(evaluateExpression('2 + 3 * 4')).toBe(14);
    expect(evaluateExpression('(2 + 3) * 4')).toBe(20);
    expect(evaluateExpression('-5 + 2')).toBe(-3);
    expect(evaluateExpression('2^3^2')).toBe(512);
  });

  it('supports postfix percentages and unicode operators', () => {
    expect(evaluateExpression('200 * 15%')).toBe(30);
    expect(evaluateExpression('12 ÷ 3 + 2 × 4')).toBe(12);
    expect(formatCalcNumber(0.1 + 0.2)).toBe('0.3');
  });

  it('reports division by zero and malformed input', () => {
    expect(() => evaluateExpression('10 / 0')).toThrow(CalcError);
    expect(() => evaluateExpression('2 +')).toThrow(CalcError);
    expect(() => evaluateExpression('(2 + 3')).toThrow('缺少右括号');
    expect(() => evaluateExpression('abc')).toThrow(CalcError);
  });
});

describe('line diff', () => {
  it('computes additions and deletions from LCS', () => {
    const diff = computeLineDiff('a\nb\nc\n', 'a\nB\nc\nd\n');
    expect(diff.additions).toBe(2);
    expect(diff.deletions).toBe(1);
    expect(diff.lines.filter((line) => line.type === 'add').map((line) => line.text)).toEqual(['B', 'd']);
    expect(diff.lines.filter((line) => line.type === 'del').map((line) => line.text)).toEqual(['b']);
  });

  it('compacts unchanged regions while keeping nearby context', () => {
    const before = Array.from({ length: 30 }, (_, i) => `line-${i}`).join('\n');
    const after = before.replace('line-15', 'line-fifteen');
    const compact = compactDiff(computeLineDiff(before, after).lines);
    expect(compact.some((line) => line.text.includes('未变化'))).toBe(true);
    expect(compact.some((line) => line.text === 'line-fifteen' && line.type === 'add')).toBe(true);
    expect(compact.length).toBeLessThan(18);
  });
});

describe('browser helpers and reader sanitization', () => {
  it('normalizes addresses versus search queries', () => {
    expect(normalizeAddress('', 'baidu')).toBe('nova://home');
    expect(normalizeAddress('example.com', 'baidu')).toBe('https://example.com');
    expect(normalizeAddress('https://example.com/a', 'baidu')).toBe('https://example.com/a');
    expect(normalizeAddress('localhost:3000', 'baidu')).toBe('http://localhost:3000');
    const searched = normalizeAddress('web desktop', 'bing');
    expect(searched).toMatch(/^https:\/\/www\.bing\.com\/search\?q=web%20desktop$/);
    expect(normalizeAddress('nova://welcome', 'google')).toBe('nova://welcome');
  });

  it('validates custom proxy templates', () => {
    expect(validateProxyTemplate('')).toBeNull();
    expect(validateProxyTemplate('https://proxy.example/?url={url}')).toBeNull();
    expect(validateProxyTemplate('https://proxy.example/?url=raw')).toContain('{url}');
    expect(validateProxyTemplate('http://proxy.example/?url={url}')).toContain('https://');
  });

  it('extracts readable content and strips scripts, forms and site chrome', () => {
    const raw = `<!doctype html><html><head><title>Original title</title>
      <script>window.evil = 1</script></head><body>
      <nav>site navigation</nav><article><h1>Hello Reader</h1>
      <p>This is a reasonably long article paragraph with useful content for the reader mode extraction test.</p>
      <form action="/steal"><input name="token"></form><script>steal(document.cookie)</script>
      <a href="/next-page" onclick="evil()">Next page</a>
      <img src="http://example.com/pic.png" onerror="bad()">
      </article><footer>footer content</footer></body></html>`;
    const result = buildReaderDocument(raw, 'https://example.com/start', 'UnitProxy', true);
    expect(result.title).toBe('Original title');
    expect(result.text).toContain('Hello Reader');
    expect(result.text).toContain('useful content');
    expect(result.text).not.toContain('site navigation');
    expect(result.html).toContain('<base href="https://example.com/start">');
    expect(result.html).toContain('https://example.com/pic.png');
    expect(result.html).toContain('nova-reader-host');
    expect(result.html).not.toContain('window.evil');
    expect(result.html).not.toContain('steal(document.cookie)');
    expect(result.html).not.toContain('onerror=');
    expect(result.html).not.toContain('onclick=');
    expect(result.html).not.toContain('<form');
    expect(result.html).not.toContain('<nav');
    expect(result.via).toBe('UnitProxy');
  });
});

describe('virtual filesystem view over local files and GitHub mounts', () => {
  const localFiles = createInitialFiles();

  it('lists starter directories with folders first', () => {
    const home = listDirectory(HOME_DIR, localFiles, {});
    expect(home[0].kind).toBe('dir');
    expect(home.map((entry) => entry.name)).toEqual(expect.arrayContaining(['Desktop', 'Documents', 'Projects', 'README.md']));
    const root = listDirectory('/', localFiles, {});
    expect(root.some((entry) => entry.name === 'mnt' && entry.kind === 'dir')).toBe(true);
    expect(listDirectory('/mnt', localFiles, {})[0]).toMatchObject({ name: 'github', kind: 'dir' });
  });

  it('merges a mounted repo tree, staged edits and deletions', () => {
    const tree: TreeEntry[] = [
      { path: 'src', type: 'tree', sha: 't1' },
      { path: 'src/app.ts', type: 'blob', sha: 'b1', size: 12 },
      { path: 'README.md', type: 'blob', sha: 'b2', size: 10 },
      { path: 'old.txt', type: 'blob', sha: 'b3', size: 4 },
    ];
    const mount: MountedRepo = {
      id: 'owner/repo', owner: 'owner', name: 'repo', defaultBranch: 'main', branch: 'main', branches: ['main'],
      private: false, tree, changes: { 'src/app.ts': 'console.log(1)', 'new.md': '# new', 'old.txt': null },
      virtualDirs: [], fileCache: {}, mountedAt: 1, refreshedAt: 1,
    };
    const mounts = { 'owner/repo': mount };
    const root = listDirectory(mountPath('owner/repo'), localFiles, mounts);
    expect(root.map((entry) => entry.name)).toEqual(['src', 'new.md', 'README.md']);
    expect(root.find((entry) => entry.name === 'new.md')?.staged).toBe('added');
    expect(root.some((entry) => entry.name === 'old.txt')).toBe(false);
    const src = listDirectory(mountPath('owner/repo', 'src'), localFiles, mounts);
    expect(src.find((entry) => entry.name === 'app.ts')?.staged).toBe('modified');
    expect(listDirectory(GITHUB_MOUNT_ROOT, localFiles, mounts)[0]).toMatchObject({ name: 'repo', isMount: true });
  });
});
