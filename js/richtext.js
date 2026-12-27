(function (global) {
  'use strict';

  const Jingyue = (global.Jingyue = global.Jingyue || {});

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function plainTextToHtml(text) {
    const normalized = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    if (!normalized) return '';
    return normalized
      .split('\n')
      .map((line) => escapeHtml(line))
      .join('<br>');
  }

  // 把任意 HTML 清洗并解析为严格受控的语义结构与字符 token 流（Single Source of Truth）
  function parseRichToParagraphTokens(html) {
    const paragraphs = [];
    let current = [];

    function pushParagraph() {
      // 去除首尾空白字符（保持内部空格与样式）
      while (current.length > 0 && (current[0].ch === ' ' || current[0].ch === '\u3000' || current[0].ch === '\t')) {
        current.shift();
      }
      while (current.length > 0 && (current[current.length - 1].ch === ' ' || current[current.length - 1].ch === '\t')) {
        current.pop();
      }
      if (current.length > 0) {
        paragraphs.push(current);
      }
      current = [];
    }

    function hasBoldStyle(el) {
      const tag = el.tagName;
      if (tag === 'B' || tag === 'STRONG') return true;
      const fw = (el.style && el.style.fontWeight) || '';
      if (!fw) return false;
      if (fw === 'bold' || fw === 'bolder') return true;
      const num = parseInt(fw, 10);
      return Number.isFinite(num) && num >= 600;
    }

    function hasUnderlineStyle(el) {
      const tag = el.tagName;
      if (tag === 'U') return true;
      const td = (el.style && (el.style.textDecorationLine || el.style.textDecoration)) || '';
      return /underline/i.test(td);
    }

    const BLOCK_TAGS = new Set(['DIV', 'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE']);

    function walk(node, styles) {
      if (node.nodeType === 3) {
        const val = (node.nodeValue || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        const chars = Array.from(val);
        for (let i = 0; i < chars.length; i++) {
          const ch = chars[i];
          if (ch === '\n') {
            pushParagraph();
          } else {
            current.push({ ch, underline: styles.underline, bold: styles.bold });
          }
        }
        return;
      }

      if (node.nodeType !== 1) return;
      const tag = node.tagName;

      if (tag === 'BR') {
        pushParagraph();
        return;
      }

      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'META' || tag === 'LINK') {
        return;
      }

      const isBlock = BLOCK_TAGS.has(tag);
      if (isBlock && current.length > 0) {
        pushParagraph();
      }

      const nextStyles = {
        underline: styles.underline || hasUnderlineStyle(node),
        bold: styles.bold || hasBoldStyle(node)
      };

      const children = node.childNodes;
      for (let i = 0; i < children.length; i++) {
        walk(children[i], nextStyles);
      }

      if (isBlock) {
        pushParagraph();
      }
    }

    if (typeof document !== 'undefined') {
      const tpl = document.createElement('div');
      tpl.innerHTML = String(html || '');
      walk(tpl, { underline: false, bold: false });
      pushParagraph();
    } else {
      // 供 Node 纯逻辑自检脚本无 DOM 环境使用
      const raw = String(html || '').replace(/\r\n/g, '\n');
      const stripped = raw
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(div|p)>/gi, '\n')
        .replace(/<(div|p)[^>]*>/gi, '');
      const tagRegex = /(<\/?(?:u|b|strong)[^>]*>)/gi;
      const parts = stripped.split(tagRegex);
      let uDepth = 0;
      let bDepth = 0;
      for (const part of parts) {
        if (!part) continue;
        const lower = part.toLowerCase();
        if (lower.startsWith('<u')) { uDepth++; continue; }
        if (lower === '</u>') { uDepth = Math.max(0, uDepth - 1); continue; }
        if (lower.startsWith('<strong') || lower.startsWith('<b')) { bDepth++; continue; }
        if (lower === '</strong>' || lower === '</b>') { bDepth = Math.max(0, bDepth - 1); continue; }
        const decoded = part
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&');
        for (const ch of Array.from(decoded)) {
          if (ch === '\n') pushParagraph();
          else current.push({ ch, underline: uDepth > 0, bold: bDepth > 0 });
        }
      }
      pushParagraph();
    }

    const plainText = paragraphs.map((p) => p.map((t) => t.ch).join('')).join('\n\n');
    const charCount = paragraphs.reduce((sum, p) => sum + p.length, 0);

    return {
      paragraphs,
      plainText,
      charCount,
      paragraphCount: paragraphs.length
    };
  }

  // 把已解析的 token 流重新序列化成绝对干净的受控 HTML
  function serializeTokensToHtml(paragraphs) {
    if (!paragraphs || paragraphs.length === 0) return '';
    return paragraphs
      .map((tokens) => {
        let out = '';
        let openU = false;
        let openB = false;

        for (let i = 0; i < tokens.length; i++) {
          const t = tokens[i];
          if (t.underline !== openU) {
            if (openB) { out += '</strong>'; openB = false; }
            if (openU) { out += '</u>'; openU = false; }
            if (t.underline) { out += '<u>'; openU = true; }
          }
          if (t.bold !== openB) {
            if (openB) { out += '</strong>'; openB = false; }
            if (t.bold) { out += '<strong>'; openB = true; }
          }
          out += escapeHtml(t.ch);
        }
        if (openB) out += '</strong>';
        if (openU) out += '</u>';
        return out;
      })
      .join('<br><br>');
  }

  function getCardRichHtml(card) {
    if (!card) return '';
    if (card.richHtml && card.richHtml.trim() !== '') return card.richHtml;
    return plainTextToHtml(card.text || '');
  }

  function getCardParagraphTokens(card) {
    return parseRichToParagraphTokens(getCardRichHtml(card));
  }

  // 绑定所见即所得微编辑器交互
  function createRichEditorController(editorEl, opts) {
    let isComposing = false;
    let isSettingContent = false;

    function notifyChange() {
      if (isSettingContent || isComposing) return;
      const html = editorEl.innerHTML;
      const parsed = parseRichToParagraphTokens(html);
      if (opts && opts.onChange) {
        opts.onChange({
          richHtml: html,
          text: parsed.plainText,
          charCount: parsed.charCount,
          paragraphCount: parsed.paragraphCount
        });
      }
      if (opts && opts.onSelectionChange) {
        opts.onSelectionChange(getSelectionFormatState());
      }
    }

    function isSelectionInsideEditor() {
      const sel = global.getSelection();
      if (!sel || sel.rangeCount === 0) return false;
      const range = sel.getRangeAt(0);
      return editorEl.contains(range.commonAncestorContainer);
    }

    function hasNonEmptySelection() {
      const sel = global.getSelection();
      return Boolean(sel && sel.rangeCount > 0 && !sel.isCollapsed && isSelectionInsideEditor());
    }

    function getSelectionFormatState() {
      if (!isSelectionInsideEditor()) return { underline: false, bold: false };
      let underline = false;
      let bold = false;
      try {
        underline = document.queryCommandState('underline');
        bold = document.queryCommandState('bold');
      } catch (_err) {
        // 忽略旧环境异常
      }
      return { underline, bold };
    }

    function applyFormat(cmd) {
      editorEl.focus();
      if (!hasNonEmptySelection()) {
        if (opts && opts.onNeedSelection) opts.onNeedSelection();
        return;
      }
      try {
        document.execCommand(cmd, false, null);
      } catch (_err) {
        // noop
      }
      notifyChange();
    }

    function clearFormat() {
      editorEl.focus();
      if (!hasNonEmptySelection()) {
        if (opts && opts.onNeedSelection) opts.onNeedSelection();
        return;
      }
      try {
        document.execCommand('removeFormat', false, null);
      } catch (_err) {
        // noop
      }
      notifyChange();
    }

    function setCardContent(card) {
      isSettingContent = true;
      const html = getCardRichHtml(card);
      editorEl.innerHTML = html;
      isSettingContent = false;
    }

    editorEl.addEventListener('compositionstart', () => {
      isComposing = true;
    });
    editorEl.addEventListener('compositionend', () => {
      isComposing = false;
      notifyChange();
    });
    editorEl.addEventListener('input', () => {
      if (editorEl.innerHTML === '<br>' || editorEl.innerHTML === '<div><br></div>') {
        editorEl.innerHTML = '';
      }
      notifyChange();
    });

    // 粘贴拦截：仅保留纯文本与换行，彻底屏蔽 Word/网页脏样式
    editorEl.addEventListener('paste', (e) => {
      e.preventDefault();
      const plain = (e.clipboardData || global.clipboardData).getData('text/plain') || '';
      const cleanHtml = plainTextToHtml(plain);
      if (document.queryCommandSupported && document.queryCommandSupported('insertHTML')) {
        document.execCommand('insertHTML', false, cleanHtml);
      } else {
        document.execCommand('insertText', false, plain);
      }
      notifyChange();
    });

    // 快捷键 Ctrl+U / Ctrl+B（macOS 兼容 Cmd）
    editorEl.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey) {
        const key = e.key.toLowerCase();
        if (key === 'u') {
          e.preventDefault();
          applyFormat('underline');
        } else if (key === 'b') {
          e.preventDefault();
          applyFormat('bold');
        }
      }
    });

    document.addEventListener('selectionchange', () => {
      if (opts && opts.onSelectionChange && isSelectionInsideEditor()) {
        opts.onSelectionChange(getSelectionFormatState());
      }
    });

    return {
      setCardContent,
      toggleUnderline: () => applyFormat('underline'),
      toggleBold: () => applyFormat('bold'),
      clearFormat,
      getSelectionFormatState
    };
  }

  Jingyue.richtext = {
    escapeHtml,
    plainTextToHtml,
    parseRichToParagraphTokens,
    serializeTokensToHtml,
    getCardRichHtml,
    getCardParagraphTokens,
    createRichEditorController
  };
})(window);
