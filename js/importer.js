(function (global) {
  'use strict';

  const Jingyue = (global.Jingyue = global.Jingyue || {});

  function extractTitleFromChunk(chunk, autoTag) {
    const lines = chunk
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) return { tag: '', text: '' };
    if (!autoTag) return { tag: '', text: lines.join('\n') };

    const first = lines[0];
    // 识别 【标题】正文 或 # 标题
    const bracketMatch = first.match(/^【([^】]{1,20})】(.*)$/);
    if (bracketMatch) {
      const restFirst = bracketMatch[2].trim();
      const bodyLines = restFirst ? [restFirst, ...lines.slice(1)] : lines.slice(1);
      return { tag: bracketMatch[1].trim(), text: bodyLines.join('\n') };
    }

    const mdMatch = first.match(/^#{1,3}\s+(.{1,24})$/);
    if (mdMatch && lines.length >= 2) {
      return { tag: mdMatch[1].trim(), text: lines.slice(1).join('\n') };
    }

    // 短首行（无句末标点且 <= 14 字，且后续有正文）
    if (lines.length >= 2 && first.length <= 14 && !/[。！？!?；;，,]$/.test(first)) {
      return { tag: first, text: lines.slice(1).join('\n') };
    }

    return { tag: '', text: lines.join('\n') };
  }

  function splitByTargetLength(raw, targetLen) {
    const clean = raw.replace(/\r\n/g, '\n').trim();
    if (!clean) return [];
    const maxLen = Math.max(60, Number(targetLen) || 160);
    const sentences = clean.split(/(?<=[。！？!?\n])/).map((s) => s.trim()).filter(Boolean);
    const chunks = [];
    let buf = '';
    for (let i = 0; i < sentences.length; i++) {
      const seg = sentences[i];
      if (buf && (buf.length + seg.length > maxLen)) {
        chunks.push(buf.trim());
        buf = seg;
      } else {
        buf = buf ? `${buf}${seg}` : seg;
      }
    }
    if (buf.trim()) chunks.push(buf.trim());
    return chunks;
  }

  function splitLongTextToCards(rawText, options = {}) {
    const mode = options.mode || 'blank'; // 'blank' | 'divider' | 'length'
    const autoTag = options.autoTag !== false;
    const makeFirstCover = Boolean(options.makeFirstCover);
    const targetLen = Number(options.targetLen) || 160;

    const normalized = String(rawText || '').replace(/\r\n/g, '\n').trim();
    if (!normalized) return [];

    let rawChunks = [];
    if (mode === 'divider') {
      rawChunks = normalized.split(/\n\s*---+\s*\n/).map((s) => s.trim()).filter(Boolean);
    } else if (mode === 'length') {
      rawChunks = splitByTargetLength(normalized, targetLen);
    } else {
      rawChunks = normalized.split(/\n\s*\n+/).map((s) => s.trim()).filter(Boolean);
    }

    const baseTs = Date.now();
    return rawChunks.map((chunk, idx) => {
      const { tag, text } = extractTitleFromChunk(chunk, autoTag);
      const isCover = makeFirstCover && idx === 0;
      const finalTag = isCover ? (tag || text.slice(0, 18)) : tag;
      const finalText = isCover ? (tag ? text : '') : (text || tag);
      return {
        id: `imp_${baseTs}_${idx}`,
        type: isCover ? 'cover' : 'body',
        tag: finalTag,
        text: finalText,
        richHtml: '',
        footerOverrideEnabled: false,
        footerOverride: '',
        bgImageId: null
      };
    });
  }

  // 标准 RFC4180 CSV 解析器（支持引号内逗号、换行与 "" 转义）
  function parseCsvRows(csvText) {
    const text = String(csvText || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }

    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
  }

  function parseCsvToCards(csvText) {
    const rows = parseCsvRows(csvText);
    if (rows.length === 0) return { cards: [], skipped: 0 };

    const header = rows[0].map((c) => c.trim().toLowerCase());
    const looksLikeHeader = header.some((h) =>
      ['类型', '眉题', '标题', '正文', '内容', '脚注', '单卡脚注', 'type', 'tag', 'title', 'text', 'content', 'footer'].includes(h)
    );

    let colType = -1;
    let colTag = -1;
    let colText = -1;
    let colFooter = -1;
    let startRow = 0;

    if (looksLikeHeader) {
      startRow = 1;
      header.forEach((h, i) => {
        if (['类型', 'type'].includes(h)) colType = i;
        else if (['眉题', '标题', 'tag', 'title'].includes(h)) colTag = i;
        else if (['正文', '内容', 'text', 'content'].includes(h)) colText = i;
        else if (['单卡脚注', '脚注', '落款', 'footer'].includes(h)) colFooter = i;
      });
    } else if (rows[0].length >= 2) {
      colTag = 0;
      colText = 1;
      if (rows[0].length >= 3) colFooter = 2;
    } else {
      colText = 0;
    }

    const cards = [];
    let skipped = 0;
    const baseTs = Date.now();

    for (let r = startRow; r < rows.length; r++) {
      const cells = rows[r];
      const rawType = colType >= 0 ? (cells[colType] || '').trim().toLowerCase() : '';
      const isCover = rawType === '封面' || rawType === 'cover' || rawType === '封面卡';
      const tag = colTag >= 0 ? (cells[colTag] || '').trim() : '';
      const text = colText >= 0 ? (cells[colText] || '').trim() : '';
      const footer = colFooter >= 0 ? (cells[colFooter] || '').trim() : '';

      if (!tag && !text) {
        skipped++;
        continue;
      }

      cards.push({
        id: `csv_${baseTs}_${r}`,
        type: isCover ? 'cover' : 'body',
        tag,
        text,
        richHtml: '',
        footerOverrideEnabled: Boolean(footer),
        footerOverride: footer,
        bgImageId: null
      });
    }

    return { cards, skipped };
  }

  function generateCsvTemplate() {
    const rows = [
      ['类型', '眉题', '正文', '单卡脚注'],
      ['封面', '读《小窗幽记》笔记', '在喧嚣之外，留一段慢下来的时间', ''],
      ['正文', '静心', '宠辱不惊，看庭前花开花落；去留无意，望天上云卷云舒。', ''],
      ['正文', '惜福', '一念清净，烈焰成池；一念警觉，船登彼岸。', '— 摘录自卷一']
    ];
    const csvBody = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    return `\uFEFF${csvBody}\r\n`;
  }

  // 生成整套卡片纯正文配文（不包含脚注与话题标签）
  function generateSocialCopy(deck, richtext) {
    if (!deck || !Array.isArray(deck.cards)) return '';
    const blocks = [];

    deck.cards.forEach((card) => {
      const parsed = richtext.getCardParagraphTokens(card);
      const body = parsed.plainText.trim();
      const tag = (card.tag || '').trim();

      if (card.type === 'cover') {
        const parts = [];
        if (tag) parts.push(tag);
        if (body) parts.push(body);
        if (parts.length > 0) blocks.push(parts.join('\n'));
        return;
      }

      if (tag && body) {
        blocks.push(`${tag}\n${body}`);
      } else if (body) {
        blocks.push(body);
      } else if (tag) {
        blocks.push(tag);
      }
    });

    return blocks.join('\n\n').trim();
  }

  // 导出整套合集为标准 Markdown 笔记（保留加粗与下划线）
  function tokensToMarkdown(paragraphs) {
    return paragraphs
      .map((tokens) => {
        let out = '';
        let openU = false;
        let openB = false;
        for (let i = 0; i < tokens.length; i++) {
          const t = tokens[i];
          if (t.underline !== openU) {
            if (openB) { out += '**'; openB = false; }
            if (openU) { out += '</u>'; openU = false; }
            if (t.underline) { out += '<u>'; openU = true; }
          }
          if (t.bold !== openB) {
            if (openB) { out += '**'; openB = false; }
            if (t.bold) { out += '**'; openB = true; }
          }
          out += t.ch;
        }
        if (openB) out += '**';
        if (openU) out += '</u>';
        return out;
      })
      .join('\n\n');
  }

  function generateDeckMarkdown(deck, richtext) {
    if (!deck) return '';
    const out = [];
    out.push(`# ${deck.name || '未命名合集'}`);
    const metaParts = [];
    if (deck.category) metaParts.push(`分类：${deck.category}`);
    if (deck.config && deck.config.globalFooter) metaParts.push(`落款：${deck.config.globalFooter}`);
    if (metaParts.length > 0) out.push(`> ${metaParts.join(' · ')}`);
    out.push('');

    deck.cards.forEach((card, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      const kind = card.type === 'cover' ? '（封面）' : '';
      const heading = card.tag ? `${num} · ${card.tag}${kind}` : `${num}${kind}`;
      out.push(`## ${heading}`);
      const parsed = richtext.getCardParagraphTokens(card);
      const mdBody = tokensToMarkdown(parsed.paragraphs);
      if (mdBody) out.push(mdBody);
      if (card.footerOverrideEnabled && card.footerOverride) {
        out.push(`\n*${card.footerOverride}*`);
      }
      out.push('');
    });

    return out.join('\n').trim() + '\n';
  }

  Jingyue.importer = {
    splitLongTextToCards,
    parseCsvRows,
    parseCsvToCards,
    generateCsvTemplate,
    generateSocialCopy,
    generateDeckMarkdown
  };
})(window);
