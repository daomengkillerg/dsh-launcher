import { extname, basename } from './path';

export type FileCategory = 'code' | 'web' | 'markdown' | 'style' | 'config' | 'data' | 'image' | 'archive' | 'text' | 'other';
export type EditorLanguage = 'javascript' | 'typescript' | 'json' | 'html' | 'css' | 'markdown' | 'python' | 'xml' | 'yaml' | 'text';

const CODE_EXT = new Set([
  'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'kts', 'c', 'h', 'cc', 'cpp', 'cxx', 'hpp',
  'cs', 'php', 'swift', 'scala', 'lua', 'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'cmd', 'sql', 'vue', 'svelte', 'astro', 'dart', 'ex', 'exs',
]);
const WEB_EXT = new Set(['html', 'htm', 'xhtml']);
const STYLE_EXT = new Set(['css', 'scss', 'sass', 'less', 'styl']);
const CONFIG_EXT = new Set(['toml', 'ini', 'cfg', 'conf', 'env', 'properties', 'yaml', 'yml']);
const DATA_EXT = new Set(['json', 'jsonc', 'json5', 'xml', 'csv', 'tsv', 'graphql', 'gql', 'lock']);
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp', 'avif']);
const ARCHIVE_EXT = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz']);
const TEXT_EXT = new Set([
  'txt', 'md', 'markdown', 'mdx', 'rst', 'log', 'csv', 'tsv', 'gitignore', 'editorconfig', 'dockerignore', 'npmrc', 'babelrc', 'eslintrc',
  ...CODE_EXT, ...WEB_EXT, ...STYLE_EXT, ...CONFIG_EXT, ...DATA_EXT, ...IMAGE_EXT,
]);
const SPECIAL_TEXT_NAMES = new Set([
  'readme', 'license', 'licence', 'dockerfile', 'makefile', 'procfile', 'gemfile', 'rakefile', 'vagrantfile', 'caddyfile',
  '.gitignore', '.gitattributes', '.editorconfig', '.env', '.npmrc', '.nvmrc', '.prettierrc', '.eslintrc', '.dockerignore', 'codeowners',
]);

export function isImageFile(path: string): boolean {
  return IMAGE_EXT.has(extname(path));
}

export function isTextFile(path: string): boolean {
  const ext = extname(path);
  if (TEXT_EXT.has(ext) || IMAGE_EXT.has(ext)) return true;
  const name = basename(path).toLowerCase();
  if (SPECIAL_TEXT_NAMES.has(name)) return true;
  if (name.startsWith('.')) return true;
  if (name.startsWith('dockerfile') || name.startsWith('readme')) return true;
  return false;
}

export function mimeForPath(path: string): string {
  const ext = extname(path);
  const map: Record<string, string> = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
    ico: 'image/x-icon', bmp: 'image/bmp', avif: 'image/avif', html: 'text/html', htm: 'text/html', css: 'text/css',
    js: 'text/javascript', ts: 'text/typescript', json: 'application/json', md: 'text/markdown', pdf: 'application/pdf',
    zip: 'application/zip', mp4: 'video/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', woff2: 'font/woff2',
  };
  return map[ext] || 'text/plain;charset=utf-8';
}

export function languageForFile(path: string): EditorLanguage {
  const ext = extname(path);
  const name = basename(path).toLowerCase();
  if (['js', 'jsx', 'mjs', 'cjs'].includes(ext)) return 'javascript';
  if (['ts', 'tsx'].includes(ext)) return 'typescript';
  if (['json', 'jsonc', 'json5', 'lock'].includes(ext)) return 'json';
  if (['html', 'htm', 'xhtml', 'vue', 'svelte'].includes(ext)) return 'html';
  if (['css', 'scss', 'sass', 'less'].includes(ext)) return 'css';
  if (['md', 'markdown', 'mdx'].includes(ext)) return 'markdown';
  if (ext === 'py') return 'python';
  if (['xml', 'svg', 'xhtml'].includes(ext)) return 'xml';
  if (['yaml', 'yml'].includes(ext)) return 'yaml';
  if (['tsconfig', 'jsconfig'].includes(name)) return 'json';
  return 'text';
}

export function languageLabel(path: string): string {
  const map: Record<EditorLanguage, string> = {
    javascript: 'JavaScript', typescript: 'TypeScript', json: 'JSON', html: 'HTML', css: 'CSS',
    markdown: 'Markdown', python: 'Python', xml: 'XML', yaml: 'YAML', text: 'Plain Text',
  };
  return map[languageForFile(path)];
}

export function fileCategory(path: string): FileCategory {
  const ext = extname(path);
  const name = basename(path).toLowerCase();
  if (IMAGE_EXT.has(ext)) return 'image';
  if (WEB_EXT.has(ext)) return 'web';
  if (STYLE_EXT.has(ext)) return 'style';
  if (['md', 'markdown', 'mdx', 'rst'].includes(ext)) return 'markdown';
  if (CODE_EXT.has(ext)) return 'code';
  if (DATA_EXT.has(ext)) return 'data';
  if (CONFIG_EXT.has(ext) || name.startsWith('.')) return 'config';
  if (ARCHIVE_EXT.has(ext)) return 'archive';
  if (['txt', 'log'].includes(ext) || SPECIAL_TEXT_NAMES.has(name)) return 'text';
  return 'other';
}

export function categoryLabel(category: FileCategory): string {
  const labels: Record<FileCategory, string> = {
    code: '源代码', web: '网页', markdown: 'Markdown 文档', style: '样式表', config: '配置文件', data: '数据文件',
    image: '图片', archive: '压缩包', text: '文本文件', other: '文件',
  };
  return labels[category];
}
