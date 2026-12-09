/**
 * Pilot Pseudocode Lexer, Recursive-Descent AST Parser, Whitelist Interpreter,
 * and Virtual File Workspace (04).
 *
 * 100% pure TypeScript with ZERO eval, Function, vm, host OS, fs, or network access.
 */

import { PSEUDO_EXERCISES } from './pseudocodeExercises.ts';
import type { PseudoExercise, PseudoExerciseCheck, PseudoExerciseId } from './pseudocodeExercises.ts';

export const PSEUDO_SYNTAX_DISCLAIMER =
  '试点语法（纯内存白名单解释器），非 IGCSE / A-Level 考试标准；绝不执行宿主代码或读写真实磁盘。' as const;

export const PSEUDO_LIMITS = {
  maxSourceBytes: 65536,
  maxStringChars: 4096,
  maxAstNodes: 10000,
  maxNestingDepth: 32,
  maxSteps: 10000,
  maxWallTimeMs: 2000,
  maxOutputLines: 1000,
  maxOutputBytes: 65536,
  maxInt: 1000000,
  minInt: -1000000,
  maxVirtualFiles: 10,
  maxInitialVariables: 32,
  maxTraceEntries: 200,
} as const;

export const DEFAULT_PILOT_EXAMPLE = [
  'count <- 0',
  'WHILE count < 3 DO',
  '  OUTPUT count',
  '  count <- count + 1',
  'ENDWHILE',
  'IF count = 3 THEN',
  '  OUTPUT "完成"',
  'ELSE',
  '  OUTPUT "未完成"',
  'ENDIF',
].join('\n');

const NEW_FILE_STARTER = 'score <- 10\nOUTPUT score\n';

export const SYMBOL_BAR_TOKENS: ReadonlyArray<string> = [
  '<-',
  '<>',
  '<=',
  '>=',
  '=',
  '(',
  ')',
  '"',
  '#',
];

export type PseudoLocale = 'zh' | 'en';
export type PseudoStatus = 'success' | 'error' | 'cancelled';

export type PseudoErrorCode =
  | 'SOURCE_LIMIT'
  | 'STRING_LIMIT'
  | 'STRUCTURE_LIMIT'
  | 'SYNTAX_ERROR'
  | 'UNCLOSED_STRING'
  | 'UNEXPECTED_TOKEN'
  | 'MISSING_ENDIF'
  | 'MISSING_ENDWHILE'
  | 'UNEXPECTED_ELSE'
  | 'UNASSIGNED_VAR'
  | 'TYPE_MISMATCH'
  | 'NON_BOOLEAN_COND'
  | 'INT_OVERFLOW'
  | 'INVALID_INITIAL_VARIABLE'
  | 'STEP_LIMIT'
  | 'TIME_LIMIT'
  | 'OUTPUT_LIMIT'
  | 'CANCELLED';

export interface PseudoDiagnostic {
  code: PseudoErrorCode;
  line: number | null;
  column: number | null;
  message: string;
  detail?: string;
}

export type PseudoTraceEntry =
  | { kind: 'assign'; line: number; column: number; name: string; value: string }
  | { kind: 'output'; line: number; column: number; value: string }
  | { kind: 'condition'; line: number; column: number; branch: 'IF' | 'WHILE'; value: boolean };

export interface PseudoRunResult {
  status: PseudoStatus;
  outputs: ReadonlyArray<string>;
  diagnostic: PseudoDiagnostic | null;
  steps: number;
  trace?: readonly PseudoTraceEntry[];
  traceTruncated?: boolean;
}

export interface PseudoRunOptions {
  maxSteps?: number;
  maxWallTimeMs?: number;
  maxOutputLines?: number;
  maxOutputBytes?: number;
  maxAstNodes?: number;
  maxNestingDepth?: number;
  now?: () => number;
  initialVariables?: Readonly<Record<string, number>>;
  captureTrace?: boolean;
}

export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
        continue;
      }
      bytes += 3;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export function formatDiagnostic(
  code: PseudoErrorCode,
  locale: PseudoLocale,
  line: number | null,
  column: number | null,
  detail?: string
): PseudoDiagnostic {
  const zhTemplates: Record<PseudoErrorCode, string> = {
    SOURCE_LIMIT: '源码超过 64 KiB 上限，已拒绝解析。',
    STRING_LIMIT: '单个字符串超过 4096 字符上限，已拒绝解析。',
    STRUCTURE_LIMIT: '语法树节点数或嵌套深度超过限制（最多 10000 节点 / 32 层）。',
    SYNTAX_ERROR: '语法不支持或结构不合法，仅接受白名单试点语法。',
    UNCLOSED_STRING: '双引号字符串未闭合或包含非法换行。',
    UNEXPECTED_TOKEN: '出现意外符号或不支持的运算符（例如一元负号或多余比较）。',
    MISSING_ENDIF: '缺少对应的 ENDIF 结束标记。',
    MISSING_ENDWHILE: '缺少对应的 ENDWHILE 结束标记。',
    UNEXPECTED_ELSE: '出现多余或未配对的 ELSE。',
    UNASSIGNED_VAR: '使用了尚未赋值的变量。',
    TYPE_MISMATCH: '运算或比较两侧类型不匹配。',
    NON_BOOLEAN_COND: 'IF / WHILE 条件必须为布尔比较表达式。',
    INT_OVERFLOW: '整数超出允许范围（字面量 0..1000000，结果 -1000000..1000000）。',
    INVALID_INITIAL_VARIABLE: '练习输入无效：最多 32 个合法变量，值须是 -1000000 到 1000000 的整数。',
    STEP_LIMIT: '运行步数达到上限（10000 步），已中止以防止无限循环。',
    TIME_LIMIT: '单次运行达到 2 秒时间上限，已自动中止。',
    OUTPUT_LIMIT: '控制台输出超过行数（1000 行）或体积（64 KiB）上限，已中止。',
    CANCELLED: '用户已手动停止本次运行。',
  };

  const enTemplates: Record<PseudoErrorCode, string> = {
    SOURCE_LIMIT: 'Source exceeds the 64 KiB limit and was rejected.',
    STRING_LIMIT: 'A string literal exceeds the 4096-character limit.',
    STRUCTURE_LIMIT: 'AST nodes or nesting depth exceed the safety limit (10000 nodes / 32 depth).',
    SYNTAX_ERROR: 'Unsupported or invalid syntax; only the whitelisted pilot syntax is allowed.',
    UNCLOSED_STRING: 'Unterminated string literal or unexpected newline inside quotes.',
    UNEXPECTED_TOKEN: 'Unexpected token or unsupported operator.',
    MISSING_ENDIF: 'Missing matching ENDIF keyword.',
    MISSING_ENDWHILE: 'Missing matching ENDWHILE keyword.',
    UNEXPECTED_ELSE: 'Unexpected or unmatched ELSE keyword.',
    UNASSIGNED_VAR: 'Variable read before being assigned.',
    TYPE_MISMATCH: 'Type mismatch in arithmetic or comparison expression.',
    NON_BOOLEAN_COND: 'IF / WHILE condition must evaluate to a boolean comparison.',
    INT_OVERFLOW: 'Integer value out of allowed range (literals 0..1000000, results -1000000..1000000).',
    INVALID_INITIAL_VARIABLE: 'Invalid exercise input: use at most 32 valid names with integer values between -1000000 and 1000000.',
    STEP_LIMIT: 'Execution aborted after reaching the step budget (10000 steps).',
    TIME_LIMIT: 'Execution aborted after reaching the 2-second wall-clock limit.',
    OUTPUT_LIMIT: 'Output aborted after reaching 1000 lines or 64 KiB.',
    CANCELLED: 'Execution cancelled by user.',
  };

  const base = locale === 'zh' ? zhTemplates[code] : enTemplates[code];
  const loc =
    line !== null
      ? locale === 'zh'
        ? `（第 ${line} 行${column !== null ? `第 ${column} 列` : ''}）`
        : ` (line ${line}${column !== null ? `, col ${column}` : ''})`
      : '';
  const suffix = detail ? ` [${detail}]` : '';
  return {
    code,
    line,
    column,
    message: `${base}${loc}${suffix}`,
    ...(detail ? { detail } : {}),
  };
}

type TokenType =
  | 'IDENT'
  | 'KEYWORD'
  | 'INT'
  | 'STRING'
  | 'ASSIGN'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN';

interface Token {
  type: TokenType;
  value: string;
  line: number;
  column: number;
}

const KEYWORDS = new Set([
  'OUTPUT',
  'IF',
  'THEN',
  'ELSE',
  'ENDIF',
  'WHILE',
  'DO',
  'ENDWHILE',
]);

class PseudoSyntaxException {
  code: PseudoErrorCode;
  line: number | null;
  column: number | null;
  detail?: string;

  constructor(
    code: PseudoErrorCode,
    line: number | null,
    column: number | null,
    detail?: string
  ) {
    this.code = code;
    this.line = line;
    this.column = column;
    this.detail = detail;
  }
}

function isAlpha(ch: string): boolean {
  return (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z');
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isIdentContinue(ch: string): boolean {
  return isAlpha(ch) || isDigit(ch) || ch === '_';
}

function tokenizeLine(rawLine: string, lineNumber: number): Token[] {
  const chars = Array.from(rawLine);
  const tokens: Token[] = [];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];
    if (ch === ' ' || ch === '\t') {
      i += 1;
      continue;
    }
    if (ch === '#') {
      break;
    }
    const col = i + 1;

    if (ch === '"') {
      i += 1;
      let strVal = '';
      let closed = false;
      while (i < chars.length) {
        const inner = chars[i];
        if (inner === '"') {
          closed = true;
          i += 1;
          break;
        }
        strVal += inner;
        if (Array.from(strVal).length > PSEUDO_LIMITS.maxStringChars) {
          throw new PseudoSyntaxException('STRING_LIMIT', lineNumber, col);
        }
        i += 1;
      }
      if (!closed) {
        throw new PseudoSyntaxException('UNCLOSED_STRING', lineNumber, col);
      }
      tokens.push({ type: 'STRING', value: strVal, line: lineNumber, column: col });
      continue;
    }

    const two = i + 1 < chars.length ? ch + chars[i + 1] : '';
    if (two === '<-') {
      tokens.push({ type: 'ASSIGN', value: '<-', line: lineNumber, column: col });
      i += 2;
      continue;
    }
    if (two === '<>' || two === '<=' || two === '>=') {
      tokens.push({ type: 'OP', value: two, line: lineNumber, column: col });
      i += 2;
      continue;
    }

    if (ch === '<' || ch === '>' || ch === '=' || ch === '+' || ch === '-' || ch === '*') {
      tokens.push({ type: 'OP', value: ch, line: lineNumber, column: col });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(', line: lineNumber, column: col });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')', line: lineNumber, column: col });
      i += 1;
      continue;
    }

    if (isDigit(ch)) {
      let numStr = '';
      while (i < chars.length && isDigit(chars[i])) {
        numStr += chars[i];
        i += 1;
      }
      if (i < chars.length && (isAlpha(chars[i]) || chars[i] === '_')) {
        throw new PseudoSyntaxException('SYNTAX_ERROR', lineNumber, col, numStr + chars[i]);
      }
      const parsed = Number(numStr);
      if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > PSEUDO_LIMITS.maxInt) {
        throw new PseudoSyntaxException('INT_OVERFLOW', lineNumber, col, numStr);
      }
      tokens.push({ type: 'INT', value: numStr, line: lineNumber, column: col });
      continue;
    }

    if (isAlpha(ch)) {
      let word = '';
      while (i < chars.length && isIdentContinue(chars[i])) {
        word += chars[i];
        i += 1;
      }
      if (KEYWORDS.has(word)) {
        tokens.push({ type: 'KEYWORD', value: word, line: lineNumber, column: col });
      } else {
        tokens.push({ type: 'IDENT', value: word, line: lineNumber, column: col });
      }
      continue;
    }

    throw new PseudoSyntaxException('SYNTAX_ERROR', lineNumber, col, ch);
  }

  return tokens;
}

type ExprNode =
  | { kind: 'int'; value: number; line: number; column: number }
  | { kind: 'str'; value: string; line: number; column: number }
  | { kind: 'var'; name: string; line: number; column: number }
  | {
      kind: 'bin';
      op: '+' | '-' | '*' | '=' | '<>' | '<' | '<=' | '>' | '>=';
      left: ExprNode;
      right: ExprNode;
      line: number;
      column: number;
    };

type StmtNode =
  | { kind: 'assign'; name: string; expr: ExprNode; line: number; column: number }
  | { kind: 'output'; expr: ExprNode; line: number; column: number }
  | {
      kind: 'if';
      cond: ExprNode;
      thenBody: StmtNode[];
      elseBody: StmtNode[] | null;
      line: number;
      column: number;
    }
  | {
      kind: 'while';
      cond: ExprNode;
      body: StmtNode[];
      line: number;
      column: number;
    };

const COMP_OPS = new Set(['=', '<>', '<', '<=', '>', '>=']);

function parseProgram(
  source: string,
  maxAstNodes: number,
  maxNestingDepth: number
): StmtNode[] {
  let nodeCount = 0;
  function countNode(line: number, col: number): void {
    nodeCount += 1;
    if (nodeCount > maxAstNodes) {
      throw new PseudoSyntaxException('STRUCTURE_LIMIT', line, col);
    }
  }

  function parseExpression(tokens: Token[], startIdx: number): { node: ExprNode; nextIdx: number } {
    let idx = startIdx;

    function peek(): Token | undefined {
      return tokens[idx];
    }

    function parsePrimary(): ExprNode {
      const tok = peek();
      if (!tok) {
        const last = tokens[tokens.length - 1];
        throw new PseudoSyntaxException(
          'UNEXPECTED_TOKEN',
          last ? last.line : 1,
          last ? last.column : 1
        );
      }
      if (tok.type === 'INT') {
        idx += 1;
        countNode(tok.line, tok.column);
        return { kind: 'int', value: Number(tok.value), line: tok.line, column: tok.column };
      }
      if (tok.type === 'STRING') {
        idx += 1;
        countNode(tok.line, tok.column);
        return { kind: 'str', value: tok.value, line: tok.line, column: tok.column };
      }
      if (tok.type === 'IDENT') {
        idx += 1;
        countNode(tok.line, tok.column);
        return { kind: 'var', name: tok.value, line: tok.line, column: tok.column };
      }
      if (tok.type === 'LPAREN') {
        idx += 1;
        const inner = parseComparison();
        const close = peek();
        if (!close || close.type !== 'RPAREN') {
          throw new PseudoSyntaxException('SYNTAX_ERROR', tok.line, tok.column, ')');
        }
        idx += 1;
        return inner;
      }
      throw new PseudoSyntaxException('UNEXPECTED_TOKEN', tok.line, tok.column, tok.value);
    }

    function parseMult(): ExprNode {
      let left = parsePrimary();
      while (peek() && peek()!.type === 'OP' && peek()!.value === '*') {
        const opTok = peek()!;
        idx += 1;
        const right = parsePrimary();
        countNode(opTok.line, opTok.column);
        left = {
          kind: 'bin',
          op: '*',
          left,
          right,
          line: opTok.line,
          column: opTok.column,
        };
      }
      return left;
    }

    function parseAdditive(): ExprNode {
      let left = parseMult();
      while (
        peek() &&
        peek()!.type === 'OP' &&
        (peek()!.value === '+' || peek()!.value === '-')
      ) {
        const opTok = peek()!;
        idx += 1;
        const right = parseMult();
        countNode(opTok.line, opTok.column);
        left = {
          kind: 'bin',
          op: opTok.value as '+' | '-',
          left,
          right,
          line: opTok.line,
          column: opTok.column,
        };
      }
      return left;
    }

    function parseComparison(): ExprNode {
      const left = parseAdditive();
      const opTok = peek();
      if (opTok && opTok.type === 'OP' && COMP_OPS.has(opTok.value)) {
        idx += 1;
        const right = parseAdditive();
        if (peek() && peek()!.type === 'OP' && COMP_OPS.has(peek()!.value)) {
          throw new PseudoSyntaxException(
            'UNEXPECTED_TOKEN',
            peek()!.line,
            peek()!.column,
            peek()!.value
          );
        }
        countNode(opTok.line, opTok.column);
        return {
          kind: 'bin',
          op: opTok.value as '=' | '<>' | '<' | '<=' | '>' | '>=',
          left,
          right,
          line: opTok.line,
          column: opTok.column,
        };
      }
      return left;
    }

    const node = parseComparison();
    return { node, nextIdx: idx };
  }

  const lines = source.split(/\r?\n/);
  interface OpenIfBlock {
    kind: 'if';
    cond: ExprNode;
    thenBody: StmtNode[];
    elseBody: StmtNode[] | null;
    inElse: boolean;
    line: number;
    column: number;
  }
  interface OpenWhileBlock {
    kind: 'while';
    cond: ExprNode;
    body: StmtNode[];
    line: number;
    column: number;
  }
  type OpenBlock = OpenIfBlock | OpenWhileBlock;

  const rootBody: StmtNode[] = [];
  const blockStack: OpenBlock[] = [];

  function currentTargetBody(): StmtNode[] {
    if (blockStack.length === 0) {
      return rootBody;
    }
    const top = blockStack[blockStack.length - 1];
    if (top.kind === 'while') {
      return top.body;
    }
    return top.inElse && top.elseBody ? top.elseBody : top.thenBody;
  }

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const lineNum = lineIdx + 1;
    const tokens = tokenizeLine(lines[lineIdx], lineNum);
    if (tokens.length === 0) {
      continue;
    }

    const first = tokens[0];

    if (first.type === 'IDENT') {
      if (tokens.length < 3 || tokens[1].type !== 'ASSIGN') {
        throw new PseudoSyntaxException('SYNTAX_ERROR', first.line, first.column, first.value);
      }
      const { node, nextIdx } = parseExpression(tokens, 2);
      if (nextIdx !== tokens.length) {
        const extra = tokens[nextIdx];
        throw new PseudoSyntaxException('UNEXPECTED_TOKEN', extra.line, extra.column, extra.value);
      }
      countNode(first.line, first.column);
      currentTargetBody().push({
        kind: 'assign',
        name: first.value,
        expr: node,
        line: first.line,
        column: first.column,
      });
      continue;
    }

    if (first.type === 'KEYWORD' && first.value === 'OUTPUT') {
      if (tokens.length < 2) {
        throw new PseudoSyntaxException('SYNTAX_ERROR', first.line, first.column, 'OUTPUT');
      }
      const { node, nextIdx } = parseExpression(tokens, 1);
      if (nextIdx !== tokens.length) {
        const extra = tokens[nextIdx];
        throw new PseudoSyntaxException('UNEXPECTED_TOKEN', extra.line, extra.column, extra.value);
      }
      countNode(first.line, first.column);
      currentTargetBody().push({
        kind: 'output',
        expr: node,
        line: first.line,
        column: first.column,
      });
      continue;
    }

    if (first.type === 'KEYWORD' && first.value === 'IF') {
      if (blockStack.length + 1 > maxNestingDepth) {
        throw new PseudoSyntaxException('STRUCTURE_LIMIT', first.line, first.column);
      }
      const thenIdx = tokens.findIndex((t) => t.type === 'KEYWORD' && t.value === 'THEN');
      if (thenIdx <= 1 || thenIdx !== tokens.length - 1) {
        throw new PseudoSyntaxException('SYNTAX_ERROR', first.line, first.column, 'IF ... THEN');
      }
      const { node, nextIdx } = parseExpression(tokens, 1);
      if (nextIdx !== thenIdx) {
        const extra = tokens[nextIdx];
        throw new PseudoSyntaxException('UNEXPECTED_TOKEN', extra.line, extra.column, extra.value);
      }
      countNode(first.line, first.column);
      blockStack.push({
        kind: 'if',
        cond: node,
        thenBody: [],
        elseBody: null,
        inElse: false,
        line: first.line,
        column: first.column,
      });
      continue;
    }

    if (first.type === 'KEYWORD' && first.value === 'ELSE') {
      if (tokens.length !== 1) {
        throw new PseudoSyntaxException('UNEXPECTED_TOKEN', tokens[1].line, tokens[1].column, tokens[1].value);
      }
      const top = blockStack[blockStack.length - 1];
      if (!top || top.kind !== 'if' || top.inElse) {
        throw new PseudoSyntaxException('UNEXPECTED_ELSE', first.line, first.column);
      }
      top.inElse = true;
      top.elseBody = [];
      continue;
    }

    if (first.type === 'KEYWORD' && first.value === 'ENDIF') {
      if (tokens.length !== 1) {
        throw new PseudoSyntaxException('UNEXPECTED_TOKEN', tokens[1].line, tokens[1].column, tokens[1].value);
      }
      const top = blockStack.pop();
      if (!top || top.kind !== 'if') {
        throw new PseudoSyntaxException('SYNTAX_ERROR', first.line, first.column, 'ENDIF');
      }
      currentTargetBody().push({
        kind: 'if',
        cond: top.cond,
        thenBody: top.thenBody,
        elseBody: top.elseBody,
        line: top.line,
        column: top.column,
      });
      continue;
    }

    if (first.type === 'KEYWORD' && first.value === 'WHILE') {
      if (blockStack.length + 1 > maxNestingDepth) {
        throw new PseudoSyntaxException('STRUCTURE_LIMIT', first.line, first.column);
      }
      const doIdx = tokens.findIndex((t) => t.type === 'KEYWORD' && t.value === 'DO');
      if (doIdx <= 1 || doIdx !== tokens.length - 1) {
        throw new PseudoSyntaxException('SYNTAX_ERROR', first.line, first.column, 'WHILE ... DO');
      }
      const { node, nextIdx } = parseExpression(tokens, 1);
      if (nextIdx !== doIdx) {
        const extra = tokens[nextIdx];
        throw new PseudoSyntaxException('UNEXPECTED_TOKEN', extra.line, extra.column, extra.value);
      }
      countNode(first.line, first.column);
      blockStack.push({
        kind: 'while',
        cond: node,
        body: [],
        line: first.line,
        column: first.column,
      });
      continue;
    }

    if (first.type === 'KEYWORD' && first.value === 'ENDWHILE') {
      if (tokens.length !== 1) {
        throw new PseudoSyntaxException('UNEXPECTED_TOKEN', tokens[1].line, tokens[1].column, tokens[1].value);
      }
      const top = blockStack.pop();
      if (!top || top.kind !== 'while') {
        throw new PseudoSyntaxException('SYNTAX_ERROR', first.line, first.column, 'ENDWHILE');
      }
      currentTargetBody().push({
        kind: 'while',
        cond: top.cond,
        body: top.body,
        line: top.line,
        column: top.column,
      });
      continue;
    }

    throw new PseudoSyntaxException('SYNTAX_ERROR', first.line, first.column, first.value);
  }

  if (blockStack.length > 0) {
    const unclosed = blockStack[blockStack.length - 1];
    throw new PseudoSyntaxException(
      unclosed.kind === 'if' ? 'MISSING_ENDIF' : 'MISSING_ENDWHILE',
      unclosed.line,
      unclosed.column
    );
  }

  return rootBody;
}

type RuntimeVal =
  | { kind: 'int'; value: number }
  | { kind: 'str'; value: string }
  | { kind: 'bool'; value: boolean };

function renderRuntimeValue(value: RuntimeVal): string {
  if (value.kind === 'bool') return value.value ? 'TRUE' : 'FALSE';
  return String(value.value);
}

export interface PseudocodeRunner {
  stepChunk: (budget?: number) => { done: boolean; result?: PseudoRunResult };
  cancel: () => PseudoRunResult;
}

export function createPseudocodeRunner(
  source: string,
  locale: PseudoLocale,
  options?: PseudoRunOptions
): PseudocodeRunner {
  const maxSteps = options?.maxSteps ?? PSEUDO_LIMITS.maxSteps;
  const maxWallTimeMs = options?.maxWallTimeMs ?? PSEUDO_LIMITS.maxWallTimeMs;
  const maxOutputLines = options?.maxOutputLines ?? PSEUDO_LIMITS.maxOutputLines;
  const maxOutputBytes = options?.maxOutputBytes ?? PSEUDO_LIMITS.maxOutputBytes;
  const maxAstNodes = options?.maxAstNodes ?? PSEUDO_LIMITS.maxAstNodes;
  const maxNestingDepth = options?.maxNestingDepth ?? PSEUDO_LIMITS.maxNestingDepth;
  const now = options?.now ?? (() => Date.now());
  const outputs: string[] = [];
  const trace: PseudoTraceEntry[] | undefined = options?.captureTrace ? [] : undefined;
  let traceTruncated = false;
  let steps = 0;

  function makeResult(status: PseudoStatus, diagnostic: PseudoDiagnostic | null): PseudoRunResult {
    return {
      status,
      outputs: [...outputs],
      diagnostic,
      steps,
      ...(trace ? { trace: [...trace], traceTruncated } : {}),
    };
  }

  function rejectStart(
    code: PseudoErrorCode,
    line: number | null,
    column: number | null,
    detail?: string
  ): PseudocodeRunner {
    const result = makeResult('error', formatDiagnostic(code, locale, line, column, detail));
    return {
      stepChunk: () => ({ done: true, result }),
      cancel: () => result,
    };
  }

  if (utf8ByteLength(source) > PSEUDO_LIMITS.maxSourceBytes) {
    return rejectStart('SOURCE_LIMIT', 1, 1);
  }

  const env = new Map<string, RuntimeVal>();
  const initialVariables = options?.initialVariables;
  for (const name in initialVariables) {
    if (!Object.prototype.hasOwnProperty.call(initialVariables, name)) continue;
    const value = initialVariables[name];
    if (
      env.size >= PSEUDO_LIMITS.maxInitialVariables ||
      !/^[A-Za-z][A-Za-z0-9_]*$/.test(name) || KEYWORDS.has(name) ||
      !Number.isSafeInteger(value) || value < PSEUDO_LIMITS.minInt || value > PSEUDO_LIMITS.maxInt
    ) {
      return rejectStart('INVALID_INITIAL_VARIABLE', null, null);
    }
    env.set(name, { kind: 'int', value });
  }

  let program: StmtNode[] = [];
  try {
    program = parseProgram(source, maxAstNodes, maxNestingDepth);
  } catch (err) {
    const ex = err instanceof PseudoSyntaxException
      ? err
      : new PseudoSyntaxException('SYNTAX_ERROR', 1, 1);
    return rejectStart(ex.code, ex.line, ex.column, ex.detail);
  }

  interface ExecFrame {
    stmts: StmtNode[];
    index: number;
    whileStmt?: Extract<StmtNode, { kind: 'while' }>;
    checkingCond?: boolean;
  }

  let outputBytes = 0;
  const startedAt = now();
  let finishedResult: PseudoRunResult | null = null;
  const stack: ExecFrame[] = [{ stmts: program, index: 0 }];

  function recordTrace(entry: PseudoTraceEntry): void {
    if (!trace) return;
    if (trace.length === PSEUDO_LIMITS.maxTraceEntries) {
      traceTruncated = true;
      return;
    }
    trace.push(entry);
  }

  function abortWith(
    status: PseudoStatus,
    code: PseudoErrorCode,
    line: number | null,
    col: number | null,
    detail?: string
  ): PseudoRunResult {
    finishedResult = makeResult(status, formatDiagnostic(code, locale, line, col, detail));
    return finishedResult;
  }

  function tickStep(line: number, col: number): void {
    steps += 1;
    if (steps > maxSteps) {
      throw new PseudoSyntaxException('STEP_LIMIT', line, col);
    }
    if (now() - startedAt > maxWallTimeMs) {
      throw new PseudoSyntaxException('TIME_LIMIT', line, col);
    }
  }

  function evalExpr(expr: ExprNode): RuntimeVal {
    tickStep(expr.line, expr.column);
    switch (expr.kind) {
      case 'int':
        return { kind: 'int', value: expr.value };
      case 'str':
        return { kind: 'str', value: expr.value };
      case 'var': {
        const val = env.get(expr.name);
        if (!val) {
          throw new PseudoSyntaxException('UNASSIGNED_VAR', expr.line, expr.column, expr.name);
        }
        return val;
      }
      case 'bin': {
        const l = evalExpr(expr.left);
        const r = evalExpr(expr.right);
        if (expr.op === '+' || expr.op === '-' || expr.op === '*') {
          if (l.kind !== 'int' || r.kind !== 'int') {
            throw new PseudoSyntaxException('TYPE_MISMATCH', expr.line, expr.column, expr.op);
          }
          const raw =
            expr.op === '+'
              ? l.value + r.value
              : expr.op === '-'
                ? l.value - r.value
                : l.value * r.value;
          if (
            !Number.isSafeInteger(raw) ||
            raw < PSEUDO_LIMITS.minInt ||
            raw > PSEUDO_LIMITS.maxInt
          ) {
            throw new PseudoSyntaxException('INT_OVERFLOW', expr.line, expr.column);
          }
          return { kind: 'int', value: raw };
        }
        if (expr.op === '=' || expr.op === '<>') {
          if (l.kind === 'bool' || r.kind === 'bool' || l.kind !== r.kind) {
            throw new PseudoSyntaxException('TYPE_MISMATCH', expr.line, expr.column, expr.op);
          }
          const eq = l.value === r.value;
          return { kind: 'bool', value: expr.op === '=' ? eq : !eq };
        }
        if (l.kind !== 'int' || r.kind !== 'int') {
          throw new PseudoSyntaxException('TYPE_MISMATCH', expr.line, expr.column, expr.op);
        }
        const cmp =
          expr.op === '<'
            ? l.value < r.value
            : expr.op === '<='
              ? l.value <= r.value
              : expr.op === '>'
                ? l.value > r.value
                : l.value >= r.value;
        return { kind: 'bool', value: cmp };
      }
    }
  }

  function evaluateCondition(stmt: Extract<StmtNode, { kind: 'if' | 'while' }>): boolean {
    const value = evalExpr(stmt.cond);
    if (value.kind !== 'bool') {
      throw new PseudoSyntaxException('NON_BOOLEAN_COND', stmt.line, stmt.column);
    }
    recordTrace({
      kind: 'condition',
      line: stmt.line,
      column: stmt.column,
      branch: stmt.kind === 'if' ? 'IF' : 'WHILE',
      value: value.value,
    });
    return value.value;
  }

  return {
    cancel(): PseudoRunResult {
      if (finishedResult) {
        return finishedResult;
      }
      return abortWith('cancelled', 'CANCELLED', null, null);
    },

    stepChunk(budget = 250): { done: boolean; result?: PseudoRunResult } {
      if (finishedResult) {
        return { done: true, result: finishedResult };
      }
      let localOps = 0;

      try {
        while (stack.length > 0 && localOps < budget) {
          if (now() - startedAt > maxWallTimeMs) {
            throw new PseudoSyntaxException('TIME_LIMIT', null, null);
          }
          const frame = stack[stack.length - 1];

          if (frame.whileStmt && frame.checkingCond) {
            tickStep(frame.whileStmt.line, frame.whileStmt.column);
            localOps += 1;
            if (!evaluateCondition(frame.whileStmt)) {
              stack.pop();
              continue;
            }
            frame.checkingCond = false;
            frame.index = 0;
            continue;
          }

          if (frame.index >= frame.stmts.length) {
            if (frame.whileStmt) {
              frame.checkingCond = true;
              continue;
            }
            stack.pop();
            continue;
          }

          const stmt = frame.stmts[frame.index];
          frame.index += 1;
          tickStep(stmt.line, stmt.column);
          localOps += 1;

          if (stmt.kind === 'assign') {
            const v = evalExpr(stmt.expr);
            env.set(stmt.name, v);
            recordTrace({
              kind: 'assign',
              line: stmt.line,
              column: stmt.column,
              name: stmt.name,
              value: renderRuntimeValue(v),
            });
          } else if (stmt.kind === 'output') {
            const text = renderRuntimeValue(evalExpr(stmt.expr));
            const lineBytes = utf8ByteLength(text) + (outputs.length > 0 ? 1 : 0);
            if (
              outputs.length + 1 > maxOutputLines ||
              outputBytes + lineBytes > maxOutputBytes
            ) {
              throw new PseudoSyntaxException('OUTPUT_LIMIT', stmt.line, stmt.column);
            }
            outputs.push(text);
            outputBytes += lineBytes;
            recordTrace({ kind: 'output', line: stmt.line, column: stmt.column, value: text });
          } else if (stmt.kind === 'if') {
            if (evaluateCondition(stmt)) {
              stack.push({ stmts: stmt.thenBody, index: 0 });
            } else if (stmt.elseBody) {
              stack.push({ stmts: stmt.elseBody, index: 0 });
            }
          } else if (stmt.kind === 'while') {
            stack.push({
              stmts: stmt.body,
              index: 0,
              whileStmt: stmt,
              checkingCond: true,
            });
          }
        }
      } catch (err) {
        const ex = err instanceof PseudoSyntaxException
          ? err
          : new PseudoSyntaxException('SYNTAX_ERROR', null, null);
        return {
          done: true,
          result: abortWith('error', ex.code, ex.line, ex.column, ex.detail),
        };
      }

      if (stack.length === 0) {
        finishedResult = makeResult('success', null);
        return { done: true, result: finishedResult };
      }

      return { done: false };
    },
  };
}

export function runPseudocode(
  source: string,
  locale: PseudoLocale,
  options?: PseudoRunOptions
): PseudoRunResult {
  const runner = createPseudocodeRunner(source, locale, options);
  while (true) {
    const step = runner.stepChunk(500);
    if (step.done && step.result) {
      return step.result;
    }
  }
}

export function transpilePseudocode(
  source: string,
  target: 'python' | 'javascript',
  locale: PseudoLocale = 'zh'
): { ok: true; code: string } | { ok: false; diagnostic: PseudoDiagnostic } {
  if (utf8ByteLength(source) > PSEUDO_LIMITS.maxSourceBytes) {
    return {
      ok: false,
      diagnostic: formatDiagnostic('SOURCE_LIMIT', locale, 1, 1),
    };
  }

  let program: StmtNode[] = [];
  try {
    program = parseProgram(
      source,
      PSEUDO_LIMITS.maxAstNodes,
      PSEUDO_LIMITS.maxNestingDepth
    );
  } catch (err) {
    const ex =
      err instanceof PseudoSyntaxException
        ? err
        : new PseudoSyntaxException('SYNTAX_ERROR', 1, 1);
    return {
      ok: false,
      diagnostic: formatDiagnostic(ex.code, locale, ex.line, ex.column, ex.detail),
    };
  }

  function exprPrecedence(expr: ExprNode): number {
    if (expr.kind !== 'bin') return 4;
    if (expr.op === '*') return 3;
    if (expr.op === '+' || expr.op === '-') return 2;
    return 1;
  }

  function mapOp(op: Extract<ExprNode, { kind: 'bin' }>['op']): string {
    if (op === '=') return target === 'python' ? '==' : '===';
    if (op === '<>') return target === 'python' ? '!=' : '!==';
    return op;
  }

  function emitExpr(
    expr: ExprNode,
    parentPrec = 0,
    isRightChild = false,
    parentOp?: string
  ): string {
    switch (expr.kind) {
      case 'int':
        return String(expr.value);
      case 'str':
        return JSON.stringify(expr.value);
      case 'var':
        return expr.name;
      case 'bin': {
        const prec = exprPrecedence(expr);
        const leftStr = emitExpr(expr.left, prec, false, expr.op);
        const rightStr = emitExpr(expr.right, prec, true, expr.op);
        const rendered = `${leftStr} ${mapOp(expr.op)} ${rightStr}`;
        const needsParens =
          prec < parentPrec || (isRightChild && prec === parentPrec && parentOp === '-');
        return needsParens ? `(${rendered})` : rendered;
      }
    }
  }

  if (target === 'python') {
    const out: string[] = [];
    const emitPythonStmts = (stmts: StmtNode[], depth: number): void => {
      const pad = '    '.repeat(depth);
      if (stmts.length === 0 && depth > 0) {
        out.push(`${pad}pass`);
        return;
      }
      for (const stmt of stmts) {
        if (stmt.kind === 'assign') {
          out.push(`${pad}${stmt.name} = ${emitExpr(stmt.expr)}`);
        } else if (stmt.kind === 'output') {
          out.push(`${pad}print(${emitExpr(stmt.expr)})`);
        } else if (stmt.kind === 'if') {
          out.push(`${pad}if ${emitExpr(stmt.cond)}:`);
          emitPythonStmts(stmt.thenBody, depth + 1);
          if (stmt.elseBody !== null) {
            out.push(`${pad}else:`);
            emitPythonStmts(stmt.elseBody, depth + 1);
          }
        } else if (stmt.kind === 'while') {
          out.push(`${pad}while ${emitExpr(stmt.cond)}:`);
          emitPythonStmts(stmt.body, depth + 1);
        }
      }
    };
    emitPythonStmts(program, 0);
    return { ok: true, code: out.join('\n') };
  }

  // JavaScript transpilation: hoist `let` only for vars first assigned inside nested blocks.
  const topAssigned = new Set<string>();
  const nestedFirstAssigned = new Set<string>();
  const collectNestedVars = (stmts: StmtNode[], depth: number): void => {
    for (const stmt of stmts) {
      if (stmt.kind === 'assign') {
        if (depth === 0) {
          topAssigned.add(stmt.name);
        } else if (!topAssigned.has(stmt.name)) {
          nestedFirstAssigned.add(stmt.name);
        }
      } else if (stmt.kind === 'if') {
        collectNestedVars(stmt.thenBody, depth + 1);
        if (stmt.elseBody) collectNestedVars(stmt.elseBody, depth + 1);
      } else if (stmt.kind === 'while') {
        collectNestedVars(stmt.body, depth + 1);
      }
    }
  };
  collectNestedVars(program, 0);

  const declared = new Set<string>(nestedFirstAssigned);
  const out: string[] = [];
  for (const name of nestedFirstAssigned) {
    out.push(`let ${name};`);
  }

  const emitJsStmts = (stmts: StmtNode[], depth: number): void => {
    const pad = '  '.repeat(depth);
    for (const stmt of stmts) {
      if (stmt.kind === 'assign') {
        const rhs = emitExpr(stmt.expr);
        if (depth === 0 && !declared.has(stmt.name)) {
          declared.add(stmt.name);
          out.push(`${pad}let ${stmt.name} = ${rhs};`);
        } else {
          out.push(`${pad}${stmt.name} = ${rhs};`);
        }
      } else if (stmt.kind === 'output') {
        out.push(`${pad}console.log(${emitExpr(stmt.expr)});`);
      } else if (stmt.kind === 'if') {
        out.push(`${pad}if (${emitExpr(stmt.cond)}) {`);
        emitJsStmts(stmt.thenBody, depth + 1);
        if (stmt.elseBody !== null) {
          out.push(`${pad}} else {`);
          emitJsStmts(stmt.elseBody, depth + 1);
        }
        out.push(`${pad}}`);
      } else if (stmt.kind === 'while') {
        out.push(`${pad}while (${emitExpr(stmt.cond)}) {`);
        emitJsStmts(stmt.body, depth + 1);
        out.push(`${pad}}`);
      }
    }
  };
  emitJsStmts(program, 0);
  return { ok: true, code: out.join('\n') };
}

export interface PseudoVirtualFile {
  id: string;
  name: string;
  content: string;
  dirty: boolean;
  exerciseId?: PseudoExerciseId;
}

export interface PseudoRunSnapshot {
  readonly fileId: string;
  readonly source: string;
  readonly checks?: readonly PseudoExerciseCheck[];
}

export interface PseudoFileRun {
  readonly source: string;
  readonly result: PseudoRunResult;
  readonly checks?: readonly PseudoExerciseCheck[];
}

export interface PseudoWorkspaceState {
  files: ReadonlyArray<PseudoVirtualFile>;
  activeFileId: string;
  nextFileSeq: number;
  lastRunByFileId: Record<string, string>;
  runsByFileId: Readonly<Partial<Record<string, PseudoFileRun>>>;
  lastRunUnchanged: boolean;
  locale: PseudoLocale;
  consoleLines: ReadonlyArray<string>;
  lastResult: PseudoRunResult | null;
  mastered: boolean;
  completedExerciseIds: readonly PseudoExerciseId[];
  feedback: string;
}

export type PseudoWorkspaceAction =
  | { type: 'select-file'; fileId: string }
  | { type: 'create-file'; name?: string }
  | { type: 'open-exercise'; exerciseId: PseudoExerciseId }
  | { type: 'rename-file'; fileId: string; name: string }
  | { type: 'delete-file'; fileId: string }
  | { type: 'edit-source'; content: string }
  | { type: 'insert-symbol'; token: string; cursorPos?: number }
  | { type: 'set-locale'; locale: PseudoLocale }
  | { type: 'set-run-result'; result: PseudoRunResult; run?: PseudoRunSnapshot }
  | { type: 'clear-console' }
  | { type: 'reset-workspace' };

export function createInitialPseudoWorkspace(): PseudoWorkspaceState {
  return {
    files: [
      {
        id: 'file-1',
        name: 'demo.pseudo',
        content: DEFAULT_PILOT_EXAMPLE,
        dirty: false,
      },
    ],
    activeFileId: 'file-1',
    nextFileSeq: 2,
    lastRunByFileId: {},
    runsByFileId: {},
    lastRunUnchanged: false,
    locale: 'zh',
    consoleLines: [],
    lastResult: null,
    mastered: false,
    completedExerciseIds: [],
    feedback: '已载入试点语法默认示例。修改代码或新建文件并运行成功，即可达成通关！',
  };
}

export function getActivePseudoFile(state: PseudoWorkspaceState): PseudoVirtualFile {
  return state.files.find((f) => f.id === state.activeFileId) ?? state.files[0];
}

export function isSafeVirtualFileName(name: string): boolean {
  if (!name || name.length > 64) return false;
  if (name.includes('..') || name.includes('/') || name.includes('\\')) return false;
  if (/[\u0000-\u001f]/.test(name)) return false;
  return true;
}

function isFileNameTaken(state: PseudoWorkspaceState, name: string, exceptId?: string): boolean {
  const normalized = name.toLowerCase();
  return state.files.some((file) => file.id !== exceptId && file.name.toLowerCase() === normalized);
}

function availableFileName(state: PseudoWorkspaceState, preferredName: string): string {
  const extensionStart = preferredName.lastIndexOf('.');
  const stem = preferredName.slice(0, extensionStart);
  const extension = preferredName.slice(extensionStart);
  let candidate = preferredName;
  let suffix = 2;
  while (isFileNameTaken(state, candidate)) {
    candidate = `${stem}_${suffix}${extension}`;
    suffix += 1;
  }
  return candidate;
}

function visibleRunState(runs: PseudoWorkspaceState['runsByFileId'], fileId: string) {
  const lastResult = runs[fileId]?.result ?? null;
  return { lastResult, consoleLines: lastResult?.outputs ?? [] };
}

function equalOutput(actual: readonly string[], expected: readonly string[]): boolean {
  return actual.length === expected.length && expected.every((line, index) => line === actual[index]);
}

function exerciseChecksPassed(exercise: PseudoExercise, checks?: readonly PseudoExerciseCheck[]): boolean {
  if (!checks || checks.length !== exercise.cases.length) return false;
  return exercise.cases.every((testCase, index) => {
    const check = checks[index];
    return check?.passed && check.label === testCase.label &&
      equalOutput(check.actual, testCase.expected) && equalOutput(check.expected, testCase.expected);
  });
}

export function applyPseudoWorkspaceAction(
  state: PseudoWorkspaceState,
  action: PseudoWorkspaceAction
): PseudoWorkspaceState {
  if (!action || typeof action !== 'object') {
    return state;
  }

  switch (action.type) {
    case 'select-file': {
      const target = state.files.find((f) => f.id === action.fileId);
      if (!target) {
        return { ...state, lastRunUnchanged: false, feedback: '未找到指定虚拟文件。' };
      }
      return {
        ...state,
        activeFileId: target.id,
        ...visibleRunState(state.runsByFileId, target.id),
        lastRunUnchanged: false,
        feedback: `已切换到虚拟文件「${target.name}」。`,
      };
    }

    case 'create-file':
    case 'open-exercise': {
      const exercise = action.type === 'open-exercise'
        ? PSEUDO_EXERCISES.find((item) => item.id === action.exerciseId)
        : undefined;
      if (action.type === 'open-exercise' && !exercise) return state;
      if (exercise) {
        const existing = state.files.find((file) => file.exerciseId === exercise.id);
        if (existing) {
          return {
            ...state,
            activeFileId: existing.id,
            ...visibleRunState(state.runsByFileId, existing.id),
            lastRunUnchanged: false,
            feedback: `已打开练习「${exercise.title}」。`,
          };
        }
      }
      if (state.files.length >= PSEUDO_LIMITS.maxVirtualFiles) {
        return {
          ...state,
          lastRunUnchanged: false,
          feedback: `虚拟文件已达上限（最多 ${PSEUDO_LIMITS.maxVirtualFiles} 个），请复用或重置工作区。`,
        };
      }
      const seq = state.nextFileSeq;
      const requestedName = action.type === 'create-file' ? action.name?.trim() : undefined;
      const newName = requestedName || availableFileName(state, exercise?.fileName ?? `practice_${seq}.pseudo`);
      if (!isSafeVirtualFileName(newName)) {
        return {
          ...state,
          lastRunUnchanged: false,
          feedback: '文件名不合法（不能为空，且不可包含路径分隔符）。',
        };
      }
      if (requestedName && isFileNameTaken(state, requestedName)) {
        return { ...state, lastRunUnchanged: false, feedback: `创建失败：已存在同名虚拟文件「${newName}」。` };
      }
      const newId = `file-${seq}`;
      const newFile: PseudoVirtualFile = {
        id: newId,
        name: newName,
        content: exercise?.starter ?? NEW_FILE_STARTER,
        dirty: true,
        ...(exercise ? { exerciseId: exercise.id } : {}),
      };
      return {
        ...state,
        files: [...state.files, newFile],
        activeFileId: newId,
        nextFileSeq: seq + 1,
        ...visibleRunState(state.runsByFileId, newId),
        lastRunUnchanged: false,
        feedback: exercise
          ? `已打开练习「${exercise.title}」。${exercise.goal}`
          : `已新建文件「${newName}」，编辑后点击运行即可验证。`,
      };
    }

    case 'rename-file': {
      const target = state.files.find((f) => f.id === action.fileId);
      if (!target) {
        return {
          ...state,
          lastRunUnchanged: false,
          feedback: '未找到需要重命名的虚拟文件。',
        };
      }
      const trimmed = typeof action.name === 'string' ? action.name.trim() : '';
      if (!isSafeVirtualFileName(trimmed)) {
        return {
          ...state,
          lastRunUnchanged: false,
          feedback: '重命名失败：文件名不能为空，超过 64 字符或包含 / \\ .. 等非法字符。',
        };
      }
      if (isFileNameTaken(state, trimmed, target.id)) {
        return {
          ...state,
          lastRunUnchanged: false,
          feedback: `重命名失败：已存在同名虚拟文件「${trimmed}」。`,
        };
      }
      return {
        ...state,
        files: state.files.map((f) =>
          f.id === target.id ? { ...f, name: trimmed } : f
        ),
        lastRunUnchanged: false,
        feedback: `已将虚拟文件「${target.name}」重命名为「${trimmed}」。`,
      };
    }

    case 'delete-file': {
      if (state.files.length <= 1) {
        return {
          ...state,
          lastRunUnchanged: false,
          feedback: '至少需保留 1 个虚拟文件，无法删除最后一个文件。',
        };
      }
      const idx = state.files.findIndex((f) => f.id === action.fileId);
      if (idx < 0) {
        return {
          ...state,
          lastRunUnchanged: false,
          feedback: '未找到需要删除的虚拟文件。',
        };
      }
      const removed = state.files[idx];
      const nextFiles = state.files.filter((f) => f.id !== action.fileId);
      const nextLastRun = { ...state.lastRunByFileId };
      delete nextLastRun[action.fileId];
      const nextRuns = { ...state.runsByFileId };
      delete nextRuns[action.fileId];
      const nextActiveId =
        state.activeFileId === action.fileId
          ? nextFiles[Math.min(idx, nextFiles.length - 1)].id
          : state.activeFileId;
      return {
        ...state,
        files: nextFiles,
        activeFileId: nextActiveId,
        lastRunByFileId: nextLastRun,
        runsByFileId: nextRuns,
        ...visibleRunState(nextRuns, nextActiveId),
        lastRunUnchanged: false,
        feedback: `已删除虚拟文件「${removed.name}」（仅内存删除，不影响真实磁盘）。`,
      };
    }

    case 'edit-source': {
      if (utf8ByteLength(action.content) > PSEUDO_LIMITS.maxSourceBytes) {
        return {
          ...state,
          lastRunUnchanged: false,
          feedback: '单文件超出 64 KiB 限制，已拒绝超出部分的保存。',
        };
      }
      return {
        ...state,
        files: state.files.map((f) =>
          f.id === state.activeFileId
            ? { ...f, content: action.content, dirty: true }
            : f
        ),
        lastRunUnchanged: false,
      };
    }

    case 'insert-symbol': {
      if (!SYMBOL_BAR_TOKENS.includes(action.token)) {
        return state;
      }
      const active = getActivePseudoFile(state);
      const pos =
        typeof action.cursorPos === 'number' &&
        action.cursorPos >= 0 &&
        action.cursorPos <= active.content.length
          ? action.cursorPos
          : active.content.length;
      const nextContent =
        active.content.slice(0, pos) + action.token + active.content.slice(pos);
      if (utf8ByteLength(nextContent) > PSEUDO_LIMITS.maxSourceBytes) {
        return {
          ...state,
          lastRunUnchanged: false,
          feedback: '插入符号后将超过 64 KiB 限制，已拒绝。',
        };
      }
      return {
        ...state,
        files: state.files.map((f) =>
          f.id === active.id ? { ...f, content: nextContent, dirty: true } : f
        ),
        lastRunUnchanged: false,
        feedback: `已插入符号 ${action.token}（仅插入符号，不生成整行代码）。`,
      };
    }

    case 'set-locale': {
      return {
        ...state,
        locale: action.locale,
        feedback:
          action.locale === 'zh'
            ? '界面与错误提示已切为中文（程序自身输出保持原样）。'
            : 'Switched UI and diagnostics to English (program output stays unchanged).',
      };
    }

    case 'set-run-result': {
      const run: PseudoRunSnapshot = action.run ?? {
        fileId: state.activeFileId,
        source: getActivePseudoFile(state).content,
      };
      const file = state.files.find((item) => item.id === run.fileId);
      if (!file) return state;

      const { result } = action;
      const exercise = PSEUDO_EXERCISES.find((item) => item.id === file.exerciseId);
      const isCurrentSource = file.content === run.source;
      const isUnchangedRun = isCurrentSource && state.lastRunByFileId[file.id] === run.source;
      const isCurrentSuccess = isCurrentSource && result.status === 'success';
      const source = run.source.trim();
      const isCustomCode = source !== '' && (exercise
        ? source !== exercise.starter.trim()
        : source !== DEFAULT_PILOT_EXAMPLE.trim() && source !== NEW_FILE_STARTER.trim());
      const completedExerciseId = exercise && isCurrentSuccess && isCustomCode && exerciseChecksPassed(exercise, run.checks)
        ? exercise.id
        : undefined;
      const earnedMastery = isCurrentSuccess && isCustomCode && (exercise
        ? completedExerciseId !== undefined
        : result.outputs.length > 0);

      let feedback: string;
      if (!isCurrentSource) {
        feedback = '源码有后续改动；当前结果对应上次运行，请重新运行。';
      } else if (result.status === 'cancelled') {
        feedback = result.diagnostic?.message ?? '已停止运行。';
      } else if (result.status === 'error') {
        feedback = result.diagnostic?.message ?? '运行出错，请根据行列号修正代码。';
      } else if (!isCustomCode) {
        feedback = '模板运行成功。修改代码并验证，才能完成练习。';
      } else if (completedExerciseId) {
        feedback = '所有案例均已通过，练习完成。';
      } else if (exercise) {
        feedback = '程序已运行，请核对各案例的预期和实际输出。';
      } else if (earnedMastery) {
        feedback = '已成功运行你编写的程序。';
      } else {
        feedback = '运行成功。添加 OUTPUT 查看程序结果。';
      }

      const runsByFileId = {
        ...state.runsByFileId,
        [file.id]: { source: run.source, result, checks: run.checks },
      };
      const activeResult = state.activeFileId === file.id
        ? {
            ...visibleRunState(runsByFileId, file.id),
            lastRunUnchanged: isUnchangedRun,
            feedback: isUnchangedRun ? `代码未变化（与上次运行源码相同）。${feedback}` : feedback,
          }
        : {};
      return {
        ...state,
        ...activeResult,
        files: state.files.map((f) =>
          f.id === file.id && isCurrentSuccess ? { ...f, dirty: false } : f
        ),
        lastRunByFileId: {
          ...state.lastRunByFileId,
          [file.id]: run.source,
        },
        runsByFileId,
        mastered: state.mastered || earnedMastery,
        completedExerciseIds: completedExerciseId && !state.completedExerciseIds.includes(completedExerciseId)
          ? [...state.completedExerciseIds, completedExerciseId]
          : state.completedExerciseIds,
      };
    }

    case 'clear-console': {
      const runsByFileId = { ...state.runsByFileId };
      delete runsByFileId[state.activeFileId];
      return {
        ...state,
        runsByFileId,
        consoleLines: [],
        lastResult: null,
        lastRunUnchanged: false,
        feedback: '已清空当前文件的运行结果。',
      };
    }

    case 'reset-workspace': {
      const initial = createInitialPseudoWorkspace();
      // Keep file identities unique even if an earlier run finishes after reset.
      const activeFileId = `file-${state.nextFileSeq}`;
      return {
        ...initial,
        files: [{ ...initial.files[0], id: activeFileId }],
        activeFileId,
        nextFileSeq: state.nextFileSeq + 1,
      };
    }

    default:
      return state;
  }
}
