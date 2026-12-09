import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Platform, StyleSheet, TextInput } from 'react-native';
import type { ThemeMode } from '../theme/cartoonTokens.ts';

const LINE_HEIGHT = 24;
const PAD_Y = 14;
const PAD_X = 12;
const WEB_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const HIGHLIGHT = /"[^"\n]*(?:"|$)|#[^\n]*|\b(?:OUTPUT|IF|THEN|ELSE|ENDIF|WHILE|DO|ENDWHILE)\b|\b\d+\b|<-|<>|<=|>=|[=+*<>-]/g;

const light = {
  ink: '#172941', muted: '#586b82', border: '#dce4ee', focus: '#2354ba',
  paper: '#fcfdff', gutter: '#f1f5fa', keyword: '#2354ba', string: '#146650',
  number: '#87401d', operator: '#6343a0', problem: '#ffe5e4',
};
const dark: typeof light = {
  ink: '#e7edf6', muted: '#a4b3c8', border: '#344153', focus: '#93b9ff',
  paper: '#111822', gutter: '#17202c', keyword: '#a0bcff', string: '#8cd9b7',
  number: '#f8bb9c', operator: '#ccb6ff', problem: '#4a272f',
};

interface SourceEditorProps {
  source: string;
  height: number;
  themeMode: ThemeMode;
  focusRequest: { offset: number } | null;
  problemLine?: number;
  onChange: (source: string) => void;
  onSelect: (start: number, end: number) => void;
  onRun: () => void;
  onEscape?: () => void;
  readOnly?: boolean;
  keyboardEnabled: boolean;
}

function highlightLine(line: string, palette: typeof light) {
  if (line.length > 4096) return line;
  const pieces = [];
  let position = 0;
  for (const match of line.matchAll(HIGHLIGHT)) {
    const start = match.index ?? 0;
    const token = match[0];
    const first = token[0];
    const color = first === '#' ? palette.muted
      : first === '"' ? palette.string
      : /^[0-9]/.test(first) ? palette.number
      : /^[A-Z]/.test(first) ? palette.keyword
      : palette.operator;
    pieces.push(line.slice(position, start), <span key={start} style={{ color }}>{token}</span>);
    position = start + token.length;
  }
  return [...pieces, line.slice(position)];
}

const webText: CSSProperties = {
  fontFamily: WEB_MONO, fontSize: 14, lineHeight: `${LINE_HEIGHT}px`,
  fontVariantLigatures: 'none', tabSize: 2, whiteSpace: 'pre', textAlign: 'left',
  margin: 0, letterSpacing: 0, fontWeight: 400,
};

function WebSourceEditor({
  source, height, themeMode, focusRequest, problemLine,
  onChange, onSelect, onRun, onEscape, keyboardEnabled, readOnly,
}: SourceEditorProps) {
  const palette = themeMode === 'dark' ? dark : light;
  const input = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);
  const [scroll, setScroll] = useState({ top: 0, left: 0 });
  const lines = useMemo(() => source.split('\n'), [source]);
  const rowCount = Math.ceil(height / LINE_HEIGHT) + 2;
  const firstRow = Math.max(0, Math.min(lines.length - 1, Math.floor(scroll.top / LINE_HEIGHT) - 1));
  const visibleLines = lines.slice(firstRow, firstRow + rowCount);

  useEffect(() => {
    const field = input.current;
    if (!field || !focusRequest) return;
    const offset = Math.min(field.value.length, Math.max(0, focusRequest.offset));
    field.focus();
    field.setSelectionRange(offset, offset);
    const row = field.value.slice(0, offset).split('\n').length - 1;
    const lineTop = row * LINE_HEIGHT + PAD_Y;
    if (lineTop < field.scrollTop || lineTop + LINE_HEIGHT > field.scrollTop + field.clientHeight) {
      field.scrollTop = Math.max(0, lineTop - field.clientHeight / 3);
    }
    // A hidden caret to the right can occur after jumping inside a long, unwrapped line.
    const beforeCaret = field.value.slice(field.value.lastIndexOf('\n', offset - 1) + 1, offset);
    if (beforeCaret.length * 8.5 >= field.scrollLeft + field.clientWidth - PAD_X || field.scrollLeft > 0) {
      const caretX = beforeCaret.length * 8.5 + PAD_X;
      if (caretX < field.scrollLeft || caretX > field.scrollLeft + field.clientWidth - PAD_X) {
        field.scrollLeft = Math.max(0, caretX - field.clientWidth / 2);
      }
    }
    onSelect(offset, offset);
  }, [focusRequest, onSelect]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!keyboardEnabled || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      onRun();
    } else if (event.key === 'Escape' && onEscape) {
      event.preventDefault();
      event.stopPropagation();
      onEscape();
    }
  }

  return (
    <div style={{
      display: 'flex', height, minWidth: 0, boxSizing: 'border-box', overflow: 'hidden',
      background: palette.paper, border: `1px solid ${focused ? palette.focus : palette.border}`, borderRadius: 10,
    }}>
      <div aria-hidden style={{
        position: 'relative', width: 42, flexShrink: 0, background: palette.gutter,
        borderRight: `1px solid ${palette.border}`, overflow: 'hidden',
      }}>
        {visibleLines.map((_, index) => {
          const row = firstRow + index;
          return <span key={row} style={{
            ...webText, position: 'absolute', top: row * LINE_HEIGHT + PAD_Y - scroll.top,
            left: 0, right: 0, paddingRight: 8, fontSize: 11, textAlign: 'right',
            color: palette.muted, background: row + 1 === problemLine ? palette.problem : undefined,
          }}>{row + 1}</span>;
        })}
      </div>
      <div style={{ position: 'relative', flex: 1, minWidth: 0, overflow: 'hidden' }}>
        <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
          {visibleLines.map((line, index) => {
            const row = firstRow + index;
            const top = row * LINE_HEIGHT + PAD_Y - scroll.top;
            return <div key={row} style={{
              ...webText, color: palette.ink, position: 'absolute', top, left: 0, width: '100%',
              height: LINE_HEIGHT, background: row + 1 === problemLine ? palette.problem : undefined,
            }}><span style={{ position: 'relative', left: PAD_X - scroll.left }}>{highlightLine(line, palette)}</span></div>;
          })}
        </div>
        <textarea
          ref={input}
          aria-label="伪代码源码输入区"
          value={source}
          onChange={(event) => onChange(event.currentTarget.value)}
          onSelect={(event) => onSelect(event.currentTarget.selectionStart, event.currentTarget.selectionEnd)}
          onScroll={(event) => setScroll({ top: event.currentTarget.scrollTop, left: event.currentTarget.scrollLeft })}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={handleKeyDown}
          readOnly={readOnly}
          wrap="off"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          style={{
            ...webText, position: 'absolute', inset: 0, boxSizing: 'border-box',
            width: '100%', height: '100%', padding: `${PAD_Y}px ${PAD_X}px`,
            resize: 'none', border: 0, outline: 'none', overflow: 'auto',
            background: 'transparent', color: 'transparent', caretColor: palette.ink,
            colorScheme: themeMode,
          }}
        />
      </div>
    </div>
  );
}

function NativeSourceEditor({ source, height, themeMode, focusRequest, onChange, onSelect, readOnly }: SourceEditorProps) {
  const palette = themeMode === 'dark' ? dark : light;
  const input = useRef<TextInput>(null);

  useEffect(() => {
    if (!focusRequest) return;
    input.current?.focus();
    input.current?.setSelection(focusRequest.offset, focusRequest.offset);
  }, [focusRequest]);

  return <TextInput
    ref={input}
    accessibilityLabel="伪代码源码输入区"
    style={[styles.native, { height, color: palette.ink, backgroundColor: palette.paper, borderColor: palette.border }]}
    multiline
    editable={!readOnly}
    value={source}
    onChangeText={onChange}
    onSelectionChange={(event) => onSelect(event.nativeEvent.selection.start, event.nativeEvent.selection.end)}
    autoCorrect={false}
    spellCheck={false}
    autoCapitalize="none"
  />;
}

export function PseudocodeSourceEditor(props: SourceEditorProps) {
  return Platform.OS === 'web' ? <WebSourceEditor {...props} /> : <NativeSourceEditor {...props} />;
}

const styles = StyleSheet.create({
  native: {
    paddingHorizontal: PAD_X, paddingVertical: PAD_Y, textAlignVertical: 'top',
    borderRadius: 10, borderWidth: 1, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 14, lineHeight: LINE_HEIGHT,
  },
});
