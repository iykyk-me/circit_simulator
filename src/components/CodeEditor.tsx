import React, { useMemo, useRef, useState } from 'react';

interface CodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  minHeight?: number;
}

const KEYWORDS = new Set([
  'void', 'int', 'long', 'short', 'byte', 'char', 'float', 'double', 'bool', 'boolean',
  'unsigned', 'signed', 'const', 'static', 'String', 'auto',
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return',
  'true', 'false', 'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP',
  'def', 'import', 'from', 'as', 'pass', 'elif', 'True', 'False', 'None',
]);

const BUILTIN_FUNCS = new Set([
  'setup', 'loop', 'pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite',
  'delay', 'delayMicroseconds', 'millis', 'micros', 'map', 'constrain', 'tone', 'noTone',
  'Serial', 'begin', 'print', 'println', 'available', 'read',
]);

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightCode(source: string): string {
  // Single-pass tokenizer so comments/strings never get double-highlighted
  const tokenRegex =
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#\s*[a-zA-Z_]\w*|\b(?:A[0-5]|0x[0-9a-fA-F]+|\d+(?:\.\d+)?)\b|\b[a-zA-Z_]\w*\b)/g;

  let result = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      result += escapeHtml(source.slice(lastIndex, match.index));
    }
    const tok = match[0];
    const escaped = escapeHtml(tok);

    if (tok.startsWith('//') || tok.startsWith('/*')) {
      result += `<span style="color:#64748B;font-style:italic;">${escaped}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      result += `<span style="color:#C2410C;">${escaped}</span>`;
    } else if (tok.startsWith('#')) {
      result += `<span style="color:#7C3AED;font-weight:600;">${escaped}</span>`;
    } else if (/^(?:A[0-5]|0x[0-9a-fA-F]+|\d)/.test(tok)) {
      result += `<span style="color:#D97706;font-weight:600;">${escaped}</span>`;
    } else if (KEYWORDS.has(tok)) {
      result += `<span style="color:#0284C7;font-weight:600;">${escaped}</span>`;
    } else if (BUILTIN_FUNCS.has(tok)) {
      result += `<span style="color:#0F766E;font-weight:600;">${escaped}</span>`;
    } else {
      result += escaped;
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < source.length) {
    result += escapeHtml(source.slice(lastIndex));
  }

  // Ensure trailing newline renders cleanly so scroll heights match
  return result + '\n';
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  value,
  onChange,
  minHeight = 240,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<{ line: number; col: number }>({ line: 1, col: 1 });

  const lineCount = useMemo(() => Math.max(1, value.split('\n').length), [value]);
  const highlightedHtml = useMemo(() => highlightCode(value), [value]);

  const updateCursor = (ta: HTMLTextAreaElement | null) => {
    if (!ta) return;
    const pos = ta.selectionStart ?? 0;
    const before = ta.value.slice(0, pos);
    const lines = before.split('\n');
    setCursor({
      line: lines.length,
      col: lines[lines.length - 1].length + 1,
    });
  };

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;

    // Tab / Shift+Tab indentation (2 spaces)
    if (e.key === 'Tab') {
      e.preventDefault();
      const indent = '  ';

      if (start === end && !e.shiftKey) {
        const next = value.slice(0, start) + indent + value.slice(end);
        onChange(next);
        requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = start + indent.length;
        });
        return;
      }

      // Multi-line or Shift+Tab
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const lineEndIdx = value.indexOf('\n', end);
      const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
      const selectedBlock = value.slice(lineStart, lineEnd);
      const lines = selectedBlock.split('\n');

      let deltaStart = 0;
      let deltaTotal = 0;

      const updatedLines = lines.map((line, idx) => {
        if (e.shiftKey) {
          if (line.startsWith('  ')) {
            if (idx === 0) deltaStart = -2;
            deltaTotal -= 2;
            return line.slice(2);
          }
          if (line.startsWith('\t') || line.startsWith(' ')) {
            if (idx === 0) deltaStart = -1;
            deltaTotal -= 1;
            return line.slice(1);
          }
          return line;
        } else {
          if (idx === 0) deltaStart = 2;
          deltaTotal += 2;
          return indent + line;
        }
      });

      const next = value.slice(0, lineStart) + updatedLines.join('\n') + value.slice(lineEnd);
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = Math.max(lineStart, start + deltaStart);
        ta.selectionEnd = Math.max(lineStart, end + deltaTotal);
      });
      return;
    }

    // Auto-outdent closing brace '}' on an indented empty line
    if (e.key === '}' && start === end) {
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const beforeCursor = value.slice(lineStart, start);
      if (/^[ ]{2,}$/.test(beforeCursor)) {
        e.preventDefault();
        const next = value.slice(0, start - 2) + '}' + value.slice(end);
        onChange(next);
        requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = start - 1;
          updateCursor(ta);
        });
        return;
      }
    }

    // Auto-indent on Enter
    if (e.key === 'Enter') {
      e.preventDefault();
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const currentLine = value.slice(lineStart, start);
      const leadingSpaces = currentLine.match(/^(\s*)/)?.[1] || '';
      const extra = currentLine.trimEnd().endsWith('{') ? '  ' : '';
      const insert = '\n' + leadingSpaces + extra;
      const next = value.slice(0, start) + insert + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + insert.length;
        updateCursor(ta);
      });
    }
  };

  return (
    <div
      className="relative flex flex-col flex-1 w-full rounded-xl bg-white border border-[#BAE6FD] focus-within:border-[#02A2EC] focus-within:ring-2 focus-within:ring-[#02A2EC]/15 overflow-hidden shadow-sm"
      style={{ minHeight }}
    >
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Line Numbers Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-10 shrink-0 bg-slate-50 border-r border-slate-200/80 py-3 text-right font-mono text-[11px] leading-[1.65] text-slate-400 select-none overflow-hidden"
        >
          {Array.from({ length: lineCount }, (_, i) => {
            const isCurrent = i + 1 === cursor.line;
            return (
              <div
                key={i}
                className={`pr-2 ${
                  isCurrent ? 'bg-[#E0F5FE] text-[#0284C7] font-bold' : ''
                }`}
              >
                {i + 1}
              </div>
            );
          })}
        </div>

        {/* Synchronized Highlight + Editable Textarea */}
        <div className="relative flex-1 overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            className="absolute inset-0 m-0 p-3 font-mono text-xs leading-[1.65] text-[#0F172A] whitespace-pre overflow-hidden pointer-events-none"
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
          />
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              updateCursor(e.currentTarget);
            }}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            onKeyUp={(e) => updateCursor(e.currentTarget)}
            onClick={(e) => updateCursor(e.currentTarget)}
            onSelect={(e) => updateCursor(e.currentTarget)}
            spellCheck={false}
            wrap="off"
            className="relative z-10 w-full h-full m-0 p-3 bg-transparent text-transparent caret-[#0F172A] font-mono text-xs leading-[1.65] whitespace-pre overflow-auto resize-none focus:outline-none selection:bg-[#02A2EC]/25"
          />
        </div>
      </div>

      {/* Compact IDE Status Bar */}
      <div className="px-3 py-1 bg-slate-50/90 border-t border-slate-200/80 flex items-center justify-between text-[10px] font-mono text-slate-500 shrink-0 select-none">
        <span>
          Ln {cursor.line}, Col {cursor.col}
        </span>
        <span>총 {lineCount}줄 · Tab 들여쓰기</span>
      </div>
    </div>
  );
};
