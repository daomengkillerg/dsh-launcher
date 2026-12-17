import type { GitHubRepoInfo, GitHubUser, TreeEntry } from '../types';

const API = 'https://api.github.com';
const TOKEN_KEY = 'nova.github.token';
let memoryToken = '';

function readSessionToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function initGitHubToken(): void {
  memoryToken = readSessionToken();
}

export function getGitHubToken(): string {
  if (!memoryToken) memoryToken = readSessionToken();
  return memoryToken;
}

export function setGitHubToken(token: string): void {
  memoryToken = token.trim();
  try {
    if (memoryToken) sessionStorage.setItem(TOKEN_KEY, memoryToken);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Private browsing may deny sessionStorage; the in-memory token still works.
  }
}

export function clearGitHubToken(): void {
  memoryToken = '';
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export class GitHubError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status = 0, details?: unknown) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

export async function githubRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = getGitHubToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers: { ...headers, ...(options.headers as Record<string, string> | undefined) },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new GitHubError('无法连接 GitHub API，请检查网络连接后重试。', 0);
  }
  if (response.status === 204) return undefined as T;
  const raw = await response.text();
  let data: unknown = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = raw;
  }
  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'message' in data
        ? String((data as { message: unknown }).message)
        : `GitHub API 请求失败（${response.status}）`;
    if (response.status === 401) {
      throw new GitHubError('GitHub 登录已失效，请重新连接账户。', 401, data);
    }
    if (response.status === 403 && /rate limit/i.test(message)) {
      throw new GitHubError('已触发 GitHub API 速率限制，请稍后重试，或连接 GitHub 账户提高额度。', 403, data);
    }
    throw new GitHubError(message, response.status, data);
  }
  return data as T;
}

export function parseRepoInput(input: string): { owner: string; repo: string; fullName: string } {
  let value = (input || '').trim();
  if (!value) throw new GitHubError('请输入仓库地址，例如 owner/repo');
  value = value.replace(/^git@github\.com:/i, '').replace(/^https?:\/\/(www\.)?github\.com\//i, '');
  value = value.replace(/^(www\.)?github\.com\//i, '');
  value = value.split(/[?#]/)[0].replace(/\.git$/i, '').replace(/\/+$/, '');
  const parts = value.split('/').filter(Boolean);
  if (parts.length < 2) throw new GitHubError('仓库格式应为 owner/repo 或完整的 GitHub 链接');
  const [owner, repo] = parts;
  const valid = /^[A-Za-z0-9_.-]+$/;
  if (!valid.test(owner) || !valid.test(repo) || owner === '.' || owner === '..' || repo === '.' || repo === '..') {
    throw new GitHubError('仓库名包含不支持的字符');
  }
  return { owner, repo, fullName: `${owner}/${repo}` };
}

export function fetchCurrentUser(): Promise<GitHubUser> {
  return githubRequest<GitHubUser>('/user');
}

export function fetchRepository(owner: string, repo: string): Promise<GitHubRepoInfo> {
  return githubRequest<GitHubRepoInfo>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
}

export interface GitHubBranch {
  name: string;
  commit: { sha: string };
  protected?: boolean;
}

export async function fetchBranches(owner: string, repo: string): Promise<GitHubBranch[]> {
  return githubRequest<GitHubBranch[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`);
}

interface GitHubTreeResponse {
  sha: string;
  tree: Array<{ path: string; mode: string; type: 'blob' | 'tree' | 'commit'; sha: string; size?: number }>;
  truncated?: boolean;
}

export async function fetchTree(owner: string, repo: string, ref: string): Promise<{ tree: TreeEntry[]; truncated: boolean }> {
  const data = await githubRequest<GitHubTreeResponse>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
  );
  const tree = data.tree
    .filter((item): item is GitHubTreeResponse['tree'][number] & { type: 'blob' | 'tree' } => item.type === 'blob' || item.type === 'tree')
    .map((item) => {
      const entry: TreeEntry = { path: item.path, type: item.type, sha: item.sha };
      if (item.size !== undefined) entry.size = item.size;
      return entry;
    });
  return { tree, truncated: Boolean(data.truncated) };
}

interface GitHubBlobResponse {
  sha: string;
  size: number;
  encoding: string;
  content: string;
}

export async function fetchBlobBase64(owner: string, repo: string, sha: string): Promise<string> {
  const data = await githubRequest<GitHubBlobResponse>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs/${encodeURIComponent(sha)}`,
  );
  if (data.encoding !== 'base64') {
    return btoa(unescape(encodeURIComponent(data.content || '')));
  }
  return (data.content || '').replace(/\s+/g, '');
}

export function decodeBase64Utf8(base64: string): string {
  const binary = atob(base64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}

export async function fetchBlobText(owner: string, repo: string, sha: string): Promise<string> {
  return decodeBase64Utf8(await fetchBlobBase64(owner, repo, sha));
}

interface GitHubRefResponse {
  ref: string;
  object: { sha: string; type: string };
}

interface GitHubCommitResponse {
  sha: string;
  tree: { sha: string };
  html_url?: string;
}

function refPath(branch: string): string {
  return branch.split('/').map(encodeURIComponent).join('/');
}

export async function resolveBranchRef(owner: string, repo: string, branch: string): Promise<GitHubRefResponse> {
  return githubRequest<GitHubRefResponse>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/${refPath(branch)}`,
  );
}

export interface CommitFilesParams {
  owner: string;
  repo: string;
  currentBranch: string;
  targetBranch?: string;
  createBranch?: boolean;
  message: string;
  files: Record<string, string | null>;
}

export interface CommitResult {
  sha: string;
  url: string;
  branch: string;
  createdBranch: boolean;
  fileCount: number;
}

export async function commitFiles(params: CommitFilesParams): Promise<CommitResult> {
  const { owner, repo, currentBranch, message, files } = params;
  const targetBranch = (params.targetBranch || currentBranch).trim();
  if (!targetBranch) throw new GitHubError('分支名不能为空');
  if (!message.trim()) throw new GitHubError('提交说明不能为空');
  const changedPaths = Object.keys(files);
  if (!changedPaths.length) throw new GitHubError('没有可提交的改动');

  const baseRepo = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const currentRef = await resolveBranchRef(owner, repo, currentBranch);
  let targetRef: GitHubRefResponse | undefined;
  let targetExists = false;
  let createdBranch = false;
  if (targetBranch === currentBranch) {
    targetRef = currentRef;
    targetExists = true;
  } else {
    try {
      targetRef = await resolveBranchRef(owner, repo, targetBranch);
      targetExists = true;
    } catch (error) {
      if (!(error instanceof GitHubError) || error.status !== 404) throw error;
      if (!params.createBranch) {
        throw new GitHubError(`分支 “${targetBranch}” 不存在。请切换已有分支，或选择创建新分支。`, 404);
      }
      createdBranch = true;
    }
  }
  const parentSha = targetExists && targetRef ? targetRef.object.sha : currentRef.object.sha;
  const parentCommit = await githubRequest<GitHubCommitResponse>(`${baseRepo}/git/commits/${parentSha}`);
  const baseTreeSha = parentCommit.tree.sha;

  const treeEntries: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string | null }> = [];
  for (const filePath of changedPaths) {
    const content = files[filePath];
    if (content === null) {
      treeEntries.push({ path: filePath, mode: '100644', type: 'blob', sha: null });
    } else {
      const blob = await githubRequest<{ sha: string }>(`${baseRepo}/git/blobs`, {
        method: 'POST',
        body: { content, encoding: 'utf-8' },
      });
      treeEntries.push({ path: filePath, mode: '100644', type: 'blob', sha: blob.sha });
    }
  }
  const newTree = await githubRequest<{ sha: string }>(`${baseRepo}/git/trees`, {
    method: 'POST',
    body: { base_tree: baseTreeSha, tree: treeEntries },
  });
  const commit = await githubRequest<GitHubCommitResponse>(`${baseRepo}/git/commits`, {
    method: 'POST',
    body: { message: message.trim(), tree: newTree.sha, parents: [parentSha] },
  });
  if (targetExists) {
    await githubRequest<GitHubRefResponse>(`${baseRepo}/git/refs/heads/${refPath(targetBranch)}`, {
      method: 'PATCH',
      body: { sha: commit.sha, force: false },
    });
  } else {
    await githubRequest<GitHubRefResponse>(`${baseRepo}/git/refs`, {
      method: 'POST',
      body: { ref: `refs/heads/${targetBranch}`, sha: commit.sha },
    });
  }
  return {
    sha: commit.sha,
    url: commit.html_url || `https://github.com/${owner}/${repo}/commit/${commit.sha}`,
    branch: targetBranch,
    createdBranch,
    fileCount: changedPaths.length,
  };
}

export interface WorkflowRun {
  id: number;
  status: string;
  conclusion: string | null;
  html_url: string;
  created_at: string;
  updated_at: string;
  event?: string;
  display_title?: string;
}

export async function dispatchWorkflow(
  owner: string,
  repo: string,
  workflowFile: string,
  ref: string,
  inputs: Record<string, string>,
): Promise<void> {
  await githubRequest<void>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(workflowFile)}/dispatches`,
    { method: 'POST', body: { ref, inputs } },
  );
}

export async function fetchWorkflowRuns(owner: string, repo: string, workflowFile: string): Promise<WorkflowRun[]> {
  const data = await githubRequest<{ workflow_runs: WorkflowRun[] }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(workflowFile)}/runs?per_page=5&event=workflow_dispatch`,
  );
  return data.workflow_runs || [];
}
