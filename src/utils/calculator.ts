export interface CalcResult {
  ok: boolean;
  value?: number;
  formatted?: string;
  error?: string;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: string }
  | { type: 'ident'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'percent' };

const BENGALI_TO_ASCII: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function normalizeExpression(raw: string): string {
  return raw
    .replace(/[০-৯]/g, (ch) => BENGALI_TO_ASCII[ch] ?? ch)
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/√/g, 'sqrt')
    .replace(/π/g, 'pi')
    .trim();
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let end = i;
      let dotSeen = false;
      while (end < expr.length && (/[0-9]/.test(expr[end]) || (expr[end] === '.' && !dotSeen))) {
        if (expr[end] === '.') dotSeen = true;
        end += 1;
      }
      const num = Number(expr.slice(i, end));
      if (!Number.isFinite(num)) throw new Error('Invalid number');
      tokens.push({ type: 'num', value: num });
      i = end;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let end = i;
      while (end < expr.length && /[a-zA-Z]/.test(expr[end])) {
        end += 1;
      }
      tokens.push({ type: 'ident', value: expr.slice(i, end).toLowerCase() });
      i = end;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === '%') {
      tokens.push({ type: 'percent' });
      i += 1;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    throw new Error(`Unsupported character: ${ch}`);
  }
  return tokens;
}

export function evaluateExpression(rawInput: string): CalcResult {
  const expr = normalizeExpression(rawInput);
  if (!expr) {
    return { ok: false, error: 'Empty expression' };
  }
  if (expr.length > 200) {
    return { ok: false, error: 'Expression too long' };
  }

  try {
    const tokens = tokenize(expr);
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseAddSub = (): number => {
      let left = parseMulDiv();
      while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[+-]$/)) {
        const op = (consume() as { type: 'op'; value: string }).value;
        const right = parseMulDiv();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseMulDiv = (): number => {
      let left = parsePow();
      while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[*/]$/)) {
        const op = (consume() as { type: 'op'; value: string }).value;
        const right = parsePow();
        if (op === '/') {
          if (right === 0) throw new Error('Division by zero');
          left = left / right;
        } else {
          left = left * right;
        }
      }
      return left;
    };

    const parsePow = (): number => {
      let base = parseUnary();
      if (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value === '^') {
        consume();
        const exponent = parsePow();
        base = Math.pow(base, exponent);
      }
      return base;
    };

    const parseUnary = (): number => {
      const tok = peek();
      if (tok?.type === 'op' && tok.value === '-') {
        consume();
        return -parseUnary();
      }
      if (tok?.type === 'op' && tok.value === '+') {
        consume();
        return parseUnary();
      }
      return parsePostfix();
    };

    const parsePostfix = (): number => {
      let val = parsePrimary();
      while (peek()?.type === 'percent') {
        consume();
        val = val / 100;
      }
      return val;
    };

    const parsePrimary = (): number => {
      const tok = consume();
      if (!tok) throw new Error('Unexpected end of expression');
      if (tok.type === 'num') return tok.value;
      if (tok.type === 'lparen') {
        const val = parseAddSub();
        if (consume()?.type !== 'rparen') {
          throw new Error('Missing closing parenthesis');
        }
        return val;
      }
      if (tok.type === 'ident') {
        if (tok.value === 'pi') return Math.PI;
        if (tok.value === 'e') return Math.E;
        if (consume()?.type !== 'lparen') {
          throw new Error(`Expected "(" after ${tok.value}`);
        }
        const arg = parseAddSub();
        if (consume()?.type !== 'rparen') {
          throw new Error('Missing closing parenthesis');
        }
        switch (tok.value) {
          case 'sqrt':
            if (arg < 0) throw new Error('Negative square root');
            return Math.sqrt(arg);
          case 'abs':
            return Math.abs(arg);
          case 'sin':
            return Math.sin((arg * Math.PI) / 180);
          case 'cos':
            return Math.cos((arg * Math.PI) / 180);
          case 'tan':
            return Math.tan((arg * Math.PI) / 180);
          case 'log':
            if (arg <= 0) throw new Error('Log domain error');
            return Math.log10(arg);
          case 'ln':
            if (arg <= 0) throw new Error('Ln domain error');
            return Math.log(arg);
          default:
            throw new Error(`Unknown function: ${tok.value}`);
        }
      }
      throw new Error('Unexpected token');
    };

    const result = parseAddSub();
    if (pos !== tokens.length) {
      throw new Error('Unexpected trailing input');
    }
    if (!Number.isFinite(result)) {
      throw new Error('Result is not finite');
    }
    const rounded = Math.round(result * 1e10) / 1e10;
    const formatted = Number.isInteger(rounded)
      ? rounded.toString()
      : String(Number(rounded.toPrecision(12)));

    return { ok: true, value: rounded, formatted };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid expression',
    };
  }
}
