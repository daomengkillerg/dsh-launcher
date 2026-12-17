import { useCallback, useEffect, useState } from 'react';
import { Delete, RotateCcw } from 'lucide-react';
import { CalcError, evaluateExpression, formatCalcNumber } from '../lib/calc';
import { useOS } from '../store/os';

interface HistoryEntry {
  id: number;
  expression: string;
  result: string;
}

const KEYPAD: Array<{ label: string; kind: 'num' | 'op' | 'fn' | 'equals'; value?: string; wide?: boolean; aria?: string }> = [
  { label: 'C', kind: 'fn', value: 'clear', aria: '清除' },
  { label: '⌫', kind: 'fn', value: 'back', aria: '退格' },
  { label: '%', kind: 'op', value: '%', aria: '百分号' },
  { label: '÷', kind: 'op', value: '÷', aria: '除以' },
  { label: '7', kind: 'num', value: '7' },
  { label: '8', kind: 'num', value: '8' },
  { label: '9', kind: 'num', value: '9' },
  { label: '×', kind: 'op', value: '×', aria: '乘以' },
  { label: '4', kind: 'num', value: '4' },
  { label: '5', kind: 'num', value: '5' },
  { label: '6', kind: 'num', value: '6' },
  { label: '−', kind: 'op', value: '−', aria: '减去' },
  { label: '1', kind: 'num', value: '1' },
  { label: '2', kind: 'num', value: '2' },
  { label: '3', kind: 'num', value: '3' },
  { label: '+', kind: 'op', value: '+', aria: '加上' },
  { label: '±', kind: 'fn', value: 'sign', aria: '正负号' },
  { label: '0', kind: 'num', value: '0' },
  { label: '.', kind: 'num', value: '.' },
  { label: '=', kind: 'equals', value: 'equals', aria: '等于' },
];

const OPERATORS = ['+', '−', '×', '÷', '^', '%'];
const DISPLAY_OPERATOR: Record<string, string> = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^', '%': '%' };

export default function CalculatorApp({ windowId }: { windowId: string }) {
  const [expression, setExpression] = useState('');
  const [displayValue, setDisplayValue] = useState('0');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [error, setError] = useState('');
  const [justEvaluated, setJustEvaluated] = useState(false);
  const activeWindowId = useOS((state) => state.activeWindowId);

  const replaceLastOperator = (expr: string, op: string) => {
    const trimmed = expr.replace(/[+\-−×÷*/^]+$/, '');
    return `${trimmed}${op}`;
  };

  const calculate = useCallback((expr: string) => {
    if (!expr.trim()) return;
    try {
      const value = evaluateExpression(expr);
      const formatted = formatCalcNumber(value);
      setHistory((items) => [{ id: Date.now(), expression: expr, result: formatted }, ...items].slice(0, 12));
      setExpression(formatted);
      setDisplayValue(formatted);
      setError('');
      setJustEvaluated(true);
    } catch (err) {
      setError(err instanceof CalcError ? err.message : '算式格式不正确');
      setJustEvaluated(false);
    }
  }, []);

  const pressKey = useCallback((key: string, kind?: string) => {
    setError('');
    if (key === 'clear') {
      setExpression('');
      setDisplayValue('0');
      setJustEvaluated(false);
      return;
    }
    if (key === 'back') {
      if (justEvaluated) {
        setExpression('');
        setDisplayValue('0');
        setJustEvaluated(false);
        return;
      }
      setExpression((expr) => {
        const next = expr.slice(0, -1);
        setDisplayValue(next || '0');
        return next;
      });
      return;
    }
    if (key === 'equals') {
      calculate(expression);
      return;
    }
    if (key === 'sign') {
      if (justEvaluated || !expression) {
        const next = expression.startsWith('-') ? expression.slice(1) : `-${expression || '0'}`;
        setExpression(next);
        setDisplayValue(next);
        setJustEvaluated(false);
      } else {
        setExpression((expr) => {
          const next = expr.startsWith('-') ? expr.slice(1) : `-${expr}`;
          setDisplayValue(next);
          return next;
        });
      }
      return;
    }
    const isOperator = kind === 'op' || OPERATORS.includes(key) || ['+', '-', '*', '/', '^', '%'].includes(key);
    if (isOperator) {
      const normalized = key === '*' ? '×' : key === '/' ? '÷' : key === '-' ? '−' : key;
      setExpression((expr) => {
        const base = justEvaluated ? displayValue : expr;
        let next: string;
        if (!base) {
          next = normalized === '−' ? '−' : `0${normalized}`;
        } else if (OPERATORS.includes(base.slice(-1))) {
          next = replaceLastOperator(base, normalized);
        } else {
          next = `${base}${normalized}`;
        }
        setDisplayValue(next);
        return next;
      });
      setJustEvaluated(false);
      return;
    }
    // Number or decimal point
    if (justEvaluated) {
      const next = key === '.' ? '0.' : key;
      setExpression(next);
      setDisplayValue(next);
      setJustEvaluated(false);
      return;
    }
    setExpression((expr) => {
      if (key === '.') {
        const lastNumber = expr.split(/[+\-−×÷^%()]/).pop() || '';
        if (lastNumber.includes('.')) return expr;
        const next = !expr || OPERATORS.includes(expr.slice(-1)) || expr.endsWith('(') ? `${expr}0.` : `${expr}.`;
        setDisplayValue(next);
        return next;
      }
      const next = expr === '0' ? key : `${expr}${key}`;
      setDisplayValue(next);
      return next;
    });
  }, [calculate, displayValue, expression, justEvaluated]);

  useEffect(() => {
    if (activeWindowId !== windowId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      let key: string | null = null;
      if (/^[0-9.]$/.test(event.key)) key = event.key;
      else if (event.key === '+') key = '+';
      else if (event.key === '-') key = '−';
      else if (event.key === '*') key = '×';
      else if (event.key === '/') { event.preventDefault(); key = '÷'; }
      else if (event.key === '%' || event.key === '^' || event.key === '(' || event.key === ')') key = event.key;
      else if (event.key === 'Enter' || event.key === '=') { event.preventDefault(); key = 'equals'; }
      else if (event.key === 'Backspace') { event.preventDefault(); key = 'back'; }
      else if (event.key === 'Escape' || event.key.toLowerCase() === 'c') key = 'clear';
      if (key) {
        event.preventDefault();
        pressKey(key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeWindowId, windowId, pressKey]);

  let preview = '';
  if (expression && !justEvaluated && !error && !OPERATORS.includes(expression.slice(-1)) && /[0-9)]$/.test(expression)) {
    try {
      preview = formatCalcNumber(evaluateExpression(expression));
    } catch {
      preview = '';
    }
  }

  const displayText = displayValue.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');

  return (
    <div className="calc-app">
      <div className="calc-display">
        <div className="calc-display__expression">{displayText}</div>
        <div className={`calc-display__preview ${error ? 'is-error' : ''}`}>
          {error ? error : preview && preview !== displayValue ? `= ${preview}` : '\u00a0'}
        </div>
      </div>
      <div className="calc-toolbar">
        <span>标准计算器</span>
        <button type="button" className="icon-button" onClick={() => setHistory([])} title="清除历史" aria-label="清除历史">
          <Delete size={14} />
        </button>
      </div>
      <div className="calc-history" aria-label="计算历史">
        {history.length === 0 ? (
          <div className="calc-history__empty">历史记录会显示在这里</div>
        ) : (
          history.slice(0, 3).map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="calc-history__item"
              onClick={() => {
                setExpression(entry.result);
                setDisplayValue(entry.result);
                setJustEvaluated(true);
                setError('');
              }}
            >
              <span>{entry.expression} =</span>
              <strong>{entry.result}</strong>
            </button>
          ))
        )}
      </div>
      <div className="calc-keypad">
        {KEYPAD.map((key) => (
          <button
            key={key.label}
            type="button"
            className={`calc-key calc-key--${key.kind}`}
            onClick={() => pressKey(key.value || key.label, key.kind)}
            aria-label={key.aria || key.label}
          >
            {key.label}
          </button>
        ))}
      </div>
      <div className="calc-foot">
        <RotateCcw size={12} /> 支持键盘输入：数字、+ − * /、Enter 计算、Backspace 退格
      </div>
    </div>
  );
}
