export class CalcError extends Error {}

type Token = { type: 'number' | 'op' | 'lparen' | 'rparen'; value: string };

function tokenize(input: string): Token[] {
  const normalized = input
    .replace(/[×✕]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/，/g, ',')
    .replace(/\s+/g, '');
  const tokens: Token[] = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (/[0-9.]/.test(ch)) {
      let j = i;
      let dots = 0;
      while (j < normalized.length && /[0-9.]/.test(normalized[j])) {
        if (normalized[j] === '.') dots += 1;
        j += 1;
      }
      const value = normalized.slice(i, j);
      if (dots > 1 || value === '.') throw new CalcError('数字格式不正确');
      tokens.push({ type: 'number', value });
      i = j;
      continue;
    }
    if ('+-*/%^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch });
      i += 1;
      continue;
    }
    throw new CalcError(`无法识别字符 “${ch}”`);
  }
  return tokens;
}

export function evaluateExpression(input: string): number {
  const tokens = tokenize(input);
  if (!tokens.length) throw new CalcError('请输入算式');
  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const take = (): Token => {
    const token = tokens[pos];
    if (!token) throw new CalcError('算式不完整');
    pos += 1;
    return token;
  };

  function parseExpression(): number {
    let value = parseTerm();
    while (peek()?.type === 'op' && ['+', '-'].includes(peek()!.value)) {
      const op = take().value;
      const right = parseTerm();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }

  function parseTerm(): number {
    let value = parseUnary();
    while (peek()?.type === 'op' && ['*', '/'].includes(peek()!.value)) {
      const op = take().value;
      const right = parseUnary();
      if (op === '*') value *= right;
      else {
        if (right === 0) throw new CalcError('不能除以 0');
        value /= right;
      }
    }
    return value;
  }

  function parseUnary(): number {
    const token = peek();
    if (token?.type === 'op' && ['+', '-'].includes(token.value)) {
      take();
      const value = parseUnary();
      return token.value === '-' ? -value : value;
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePostfix();
    if (peek()?.type === 'op' && peek()!.value === '^') {
      take();
      const exponent = parseUnary();
      return base ** exponent;
    }
    return base;
  }

  function parsePostfix(): number {
    let value = parsePrimary();
    // Postfix percent, e.g. 200 * 15% = 30
    while (peek()?.type === 'op' && peek()!.value === '%') {
      take();
      value /= 100;
    }
    return value;
  }

  function parsePrimary(): number {
    const token = take();
    if (token.type === 'number') return Number(token.value);
    if (token.type === 'lparen') {
      const value = parseExpression();
      const closing = peek();
      if (!closing) throw new CalcError('缺少右括号');
      if (take().type !== 'rparen') throw new CalcError('缺少右括号');
      return value;
    }
    throw new CalcError('算式格式不正确');
  }

  const result = parseExpression();
  if (pos < tokens.length) throw new CalcError('算式格式不正确');
  if (!Number.isFinite(result)) throw new CalcError('结果超出范围');
  return result;
}

export function formatCalcNumber(value: number): string {
  if (!Number.isFinite(value)) return '错误';
  if (Math.abs(value) < 1e-12) return '0';
  const rounded = Number.parseFloat(value.toPrecision(12));
  if (Math.abs(rounded) >= 1e15 || (Math.abs(rounded) < 1e-6 && rounded !== 0)) return rounded.toExponential(8);
  return String(rounded);
}
