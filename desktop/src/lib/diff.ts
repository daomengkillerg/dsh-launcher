export interface DiffLine {
  type: 'add' | 'del' | 'ctx';
  text: string;
}

export interface DiffResult {
  lines: DiffLine[];
  additions: number;
  deletions: number;
  truncated: boolean;
}

function splitLines(value: string): string[] {
  const normalized = value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

export function computeLineDiff(before: string, after: string, maxCells = 300_000): DiffResult {
  const a = splitLines(before);
  const b = splitLines(after);
  let additions = 0;
  let deletions = 0;
  if (a.length * b.length > maxCells) {
    for (const text of a) { additions += 0; deletions += 1; }
    for (const text of b) { additions += 1; }
    return {
      lines: [
        ...a.map<DiffLine>((text) => ({ type: 'del', text })),
        ...b.map<DiffLine>((text) => ({ type: 'add', text })),
      ],
      additions,
      deletions,
      truncated: true,
    };
  }
  const dp: Uint32Array[] = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    const row = dp[i];
    const next = dp[i + 1];
    for (let j = b.length - 1; j >= 0; j -= 1) {
      row[j] = a[i] === b[j] ? next[j + 1] + 1 : Math.max(next[j], row[j + 1]);
    }
  }
  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({ type: 'ctx', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'del', text: a[i] });
      deletions += 1;
      i += 1;
    } else {
      lines.push({ type: 'add', text: b[j] });
      additions += 1;
      j += 1;
    }
  }
  while (i < a.length) {
    lines.push({ type: 'del', text: a[i] });
    deletions += 1;
    i += 1;
  }
  while (j < b.length) {
    lines.push({ type: 'add', text: b[j] });
    additions += 1;
    j += 1;
  }
  return { lines, additions, deletions, truncated: false };
}

const CONTEXT_LINES = 2;

export function compactDiff(lines: DiffLine[]): DiffLine[] {
  const keep = new Array<boolean>(lines.length).fill(false);
  lines.forEach((line, index) => {
    if (line.type === 'ctx') return;
    for (let offset = -CONTEXT_LINES; offset <= CONTEXT_LINES; offset += 1) {
      const target = index + offset;
      if (target >= 0 && target < lines.length) keep[target] = true;
    }
  });
  const output: DiffLine[] = [];
  let skipped = 0;
  lines.forEach((line, index) => {
    if (keep[index]) {
      if (skipped > 0) {
        output.push({ type: 'ctx', text: `… ${skipped} 行未变化 …` });
        skipped = 0;
      }
      output.push(line);
    } else {
      skipped += 1;
    }
  });
  return output;
}
