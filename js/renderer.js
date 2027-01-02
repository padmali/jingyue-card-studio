(function (global) {
  'use strict';

  const Jingyue = (global.Jingyue = global.Jingyue || {});
  const { THEMES, getFontMeta, getCanvasDimensions, getEffectiveCardConfig, DEFAULT_BG_IMAGE } = Jingyue;

  const NO_START = new Set('，。、；：？！）》」』”’—…·,.!?;:)]}%‰°'.split(''));
  const NO_END = new Set('（《「『“‘([{￥$'.split(''));

  const noiseCache = {};

  function getNoiseCanvas(type) {
    if (noiseCache[type]) return noiseCache[type];
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const nctx = c.getContext('2d');
    const img = nctx.createImageData(size, size);
    const data = img.data;
    const isDark = type === 'dark';

    for (let i = 0; i < data.length; i += 4) {
      const r = Math.random();
      if (isDark) {
        const v = Math.floor(200 + r * 55);
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v + 5;
        data[i + 3] = Math.floor(r < 0.55 ? 0 : (r - 0.55) * 48);
      } else {
        const darkSpeck = r < 0.5;
        const v = darkSpeck ? Math.floor(45 + r * 60) : 255;
        data[i] = v;
        data[i + 1] = v - (darkSpeck ? 2 : 0);
        data[i + 2] = v - (darkSpeck ? 5 : 0);
        data[i + 3] = Math.floor(darkSpeck ? (0.5 - r) * 34 : (r - 0.5) * 28);
      }
    }
    nctx.putImageData(img, 0, 0);
    noiseCache[type] = c;
    return c;
  }

  // 纯函数：计算背景图自适应绘制矩形
  function computeImageDrawRect(imgW, imgH, canvasW, canvasH, bgCfg) {
    const safeImgW = Math.max(1, imgW);
    const safeImgH = Math.max(1, imgH);
    const fit = bgCfg.fit || 'cover';
    const userScale = Math.max(1, Math.min(2.4, Number(bgCfg.scale) || 1));
    const posX = Math.max(0, Math.min(100, Number.isFinite(bgCfg.posX) ? bgCfg.posX : 50));
    const posY = Math.max(0, Math.min(100, Number.isFinite(bgCfg.posY) ? bgCfg.posY : 50));

    if (fit === 'fill') {
      return { dx: 0, dy: 0, dw: canvasW, dh: canvasH };
    }

    const baseScale = fit === 'contain'
      ? Math.min(canvasW / safeImgW, canvasH / safeImgH)
      : Math.max(canvasW / safeImgW, canvasH / safeImgH);

    const totalScale = baseScale * userScale;
    const dw = safeImgW * totalScale;
    const dh = safeImgH * totalScale;
    const dx = (canvasW - dw) * (posX / 100);
    const dy = (canvasH - dh) * (posY / 100);

    return { dx, dy, dw, dh };
  }

  // 纯函数：把一行带 underline 标记的绘制单元合并为连续线段
  function mergeUnderlineRuns(placedTokens) {
    const runs = [];
    let current = null;
    for (let i = 0; i < placedTokens.length; i++) {
      const p = placedTokens[i];
      if (p.underline) {
        if (!current) {
          current = { startX: p.x, endX: p.x + p.w };
        } else {
          current.endX = p.x + p.w;
        }
      } else if (current) {
        runs.push(current);
        current = null;
      }
    }
    if (current) runs.push(current);
    return runs;
  }

  function getActiveColors(cfg) {
    const theme = THEMES[cfg.themeId] || THEMES.stone;
    if (cfg.customColors) {
      return {
        bg: cfg.customColors.bg || theme.bg,
        text: cfg.customColors.text || theme.text,
        accent: cfg.customColors.accent || theme.accent
      };
    }
    return { bg: theme.bg, text: theme.text, accent: theme.accent };
  }

  function getEffectiveFooter(card, cfg) {
    if (card && card.footerOverrideEnabled) {
      return (card.footerOverride || '').trim();
    }
    return (cfg.globalFooter || '').trim();
  }

  function getEffectiveBgImageId(card, cfg) {
    const bgCfg = cfg.bgImage || DEFAULT_BG_IMAGE;
    if (card && card.bgImageId) return card.bgImageId;
    return bgCfg.id || null;
  }

  function resolveTokenWeight(isTokenBold, cfg) {
    if (cfg.weight >= 700 || isTokenBold) return 700;
    return cfg.weight;
  }

  function setTokenFont(ctx, isTokenBold, cfg, fontSize, fontMeta) {
    const weight = resolveTokenWeight(isTokenBold, cfg);
    ctx.font = `${weight} ${fontSize}px ${fontMeta.family}`;
    return weight >= 700 && Boolean(fontMeta.needsBoldStroke);
  }

  function measureTokenWidth(ctx, tok, cfg, fontSize, fontMeta) {
    setTokenFont(ctx, tok.bold, cfg, fontSize, fontMeta);
    return ctx.measureText(tok.ch).width + cfg.letterSpacing;
  }

  function layoutParagraphTokens(ctx, tokens, maxWidth, cfg, fontSize, indentPx, fontMeta) {
    if (!tokens || tokens.length === 0) return [];

    const lines = [];
    let lineTokens = [];
    let lineWidth = indentPx;
    let isFirstLine = true;

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      const cw = measureTokenWidth(ctx, tok, cfg, fontSize, fontMeta);

      if (lineTokens.length > 0 && lineWidth + cw > maxWidth) {
        // 禁则 1：避头（当前字符不能放行首）
        if (NO_START.has(tok.ch) && lineTokens.length >= 2) {
          const lastTok = lineTokens[lineTokens.length - 1];
          const lastW = measureTokenWidth(ctx, lastTok, cfg, fontSize, fontMeta);
          if (lineWidth + cw - maxWidth <= cw * 0.45) {
            lineTokens.push(tok);
            lines.push({ tokens: lineTokens, isLast: false, indent: isFirstLine ? indentPx : 0 });
            lineTokens = [];
            lineWidth = 0;
            isFirstLine = false;
            continue;
          }
          lineTokens.pop();
          lines.push({ tokens: lineTokens, isLast: false, indent: isFirstLine ? indentPx : 0 });
          lineTokens = [lastTok, tok];
          lineWidth = lastW + cw;
          isFirstLine = false;
          continue;
        }

        // 禁则 2：避尾（上一行末尾不能留前置开括号/开引号）
        const prevTok = lineTokens[lineTokens.length - 1];
        if (NO_END.has(prevTok.ch) && lineTokens.length >= 2) {
          const popped = lineTokens.pop();
          const popW = measureTokenWidth(ctx, popped, cfg, fontSize, fontMeta);
          lines.push({ tokens: lineTokens, isLast: false, indent: isFirstLine ? indentPx : 0 });
          lineTokens = [popped, tok];
          lineWidth = popW + cw;
          isFirstLine = false;
          continue;
        }

        lines.push({ tokens: lineTokens, isLast: false, indent: isFirstLine ? indentPx : 0 });
        lineTokens = [tok];
        lineWidth = cw;
        isFirstLine = false;
      } else {
        lineTokens.push(tok);
        lineWidth += cw;
      }
    }

    if (lineTokens.length > 0) {
      lines.push({ tokens: lineTokens, isLast: true, indent: isFirstLine ? indentPx : 0 });
    }
    return lines;
  }

  function computeLayout(ctx, paragraphs, cfg, contentWidth, fontSize) {
    const fontMeta = getFontMeta(cfg.font, cfg);
    const lineAdvance = fontSize * cfg.lineHeight;
    const indentPx = cfg.indent ? (fontSize * 2 + cfg.letterSpacing * 2) : 0;
    const blocks = [];
    let totalHeight = 0;

    for (let idx = 0; idx < paragraphs.length; idx++) {
      const lines = layoutParagraphTokens(ctx, paragraphs[idx], contentWidth, cfg, fontSize, indentPx, fontMeta);
      blocks.push(lines);
      totalHeight += lines.length * lineAdvance;
      if (idx < paragraphs.length - 1) {
        totalHeight += cfg.paraSpacing;
      }
    }

    if (totalHeight > 0) {
      totalHeight -= (lineAdvance - fontSize);
    }

    return { blocks, totalHeight, lineAdvance, fontMeta };
  }

  function getSafeArea(w, h, cfg, card) {
    const padX = cfg.padding;
    const hasTopMeta = (cfg.showTag && card && card.tag && card.tag.trim()) || cfg.showIndex;
    const hasFooter = Boolean(getEffectiveFooter(card, cfg));
    const headerReserve = hasTopMeta ? Math.max(76, cfg.padding * 0.68) : 0;
    // 修复原 Demo 将页码误算进 footerReserve 的问题
    const footerReserve = hasFooter ? Math.max(68, cfg.padding * 0.62) : 0;
    const top = Math.max(cfg.padding * 0.82, padX * 0.52 + headerReserve);
    const bottom = h - Math.max(cfg.padding * 0.82, padX * 0.52 + footerReserve);
    return {
      x: padX,
      y: top,
      w: Math.max(200, w - padX * 2),
      h: Math.max(200, bottom - top)
    };
  }

  function measureTrackedText(ctx, str, spacing) {
    const chars = Array.from(str);
    let w = 0;
    for (let i = 0; i < chars.length; i++) {
      w += ctx.measureText(chars[i]).width;
      if (i < chars.length - 1) w += spacing;
    }
    return w;
  }

  function drawTrackedText(ctx, str, x, y, spacing, align) {
    const chars = Array.from(str);
    const total = measureTrackedText(ctx, str, spacing);
    let cx = x;
    if (align === 'right') cx = x - total;
    else if (align === 'center') cx = x - total * 0.5;
    ctx.textAlign = 'left';
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cx, y);
      cx += ctx.measureText(chars[i]).width + spacing;
    }
  }

  function renderBackgroundImage(ctx, imgEntry, baseW, baseH, bgCfg) {
    const img = imgEntry.img;
    const imgW = imgEntry.w || img.naturalWidth;
    const imgH = imgEntry.h || img.naturalHeight;
    const blurPx = Math.max(0, Number(bgCfg.blur) || 0);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, baseW, baseH);
    ctx.clip();

    // 完整适应模式下，可选模糊放大底图垫底消除硬白边
    if (bgCfg.fit === 'contain' && bgCfg.containBlurBackdrop) {
      const coverRect = computeImageDrawRect(imgW, imgH, baseW, baseH, {
        fit: 'cover',
        scale: 1.08,
        posX: 50,
        posY: 50
      });
      ctx.save();
      if ('filter' in ctx) ctx.filter = 'blur(26px)';
      ctx.drawImage(img, coverRect.dx, coverRect.dy, coverRect.dw, coverRect.dh);
      ctx.restore();
      // 柔和压暗/柔化衬底
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(0, 0, baseW, baseH);
    }

    const rect = computeImageDrawRect(imgW, imgH, baseW, baseH, bgCfg);
    ctx.save();
    if (blurPx > 0 && 'filter' in ctx) {
      // 轻微扩展边缘防止模糊出现透明边框
      ctx.filter = `blur(${blurPx}px)`;
      const pad = bgCfg.fit === 'cover' ? blurPx * 2.2 : 0;
      ctx.drawImage(img, rect.dx - pad, rect.dy - pad, rect.dw + pad * 2, rect.dh + pad * 2);
    } else {
      ctx.drawImage(img, rect.dx, rect.dy, rect.dw, rect.dh);
    }
    ctx.restore();

    // 可读性遮罩层
    const opacity = Math.max(0, Math.min(0.85, (Number(bgCfg.overlayOpacity) || 0) / 100));
    if (opacity > 0) {
      ctx.fillStyle = bgCfg.overlayColor || '#000000';
      ctx.globalAlpha = opacity;
      ctx.fillRect(0, 0, baseW, baseH);
    }

    ctx.restore();
  }

  function drawTokenBlocks(ctx, layout, contentX, contentW, startY, cfg, fontSize, textColor, alpha = 1) {
    ctx.save();
    ctx.fillStyle = textColor;
    ctx.strokeStyle = textColor;
    ctx.globalAlpha = alpha;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    const underlineOffsetY = fontSize * 1.07;
    const underlineThickness = Math.max(1.6, fontSize * 0.046);
    const strokeBoldWidth = Math.max(0.65, fontSize * 0.022);

    let cursorY = startY;
    layout.blocks.forEach((lines, pIdx) => {
      lines.forEach((lineObj) => {
        const tokens = lineObj.tokens;
        const indent = lineObj.indent;
        const availW = contentW - indent;

        const widths = [];
        let rawW = 0;
        for (let i = 0; i < tokens.length; i++) {
          setTokenFont(ctx, tokens[i].bold, cfg, fontSize, layout.fontMeta);
          const cw = ctx.measureText(tokens[i].ch).width;
          widths.push(cw);
          rawW += cw;
          if (i < tokens.length - 1) rawW += cfg.letterSpacing;
        }

        let extraSpace = 0;
        let startX = contentX + indent;
        if (cfg.align === 'justify' && !lineObj.isLast && tokens.length > 1) {
          extraSpace = (availW - rawW) / (tokens.length - 1);
        } else if (cfg.align === 'center') {
          startX = contentX + (contentW - rawW) * 0.5;
        }

        const placedTokens = [];
        let cx = startX;
        for (let i = 0; i < tokens.length; i++) {
          const tok = tokens[i];
          const needStroke = setTokenFont(ctx, tok.bold, cfg, fontSize, layout.fontMeta);
          if (needStroke) {
            ctx.save();
            ctx.lineWidth = strokeBoldWidth;
            ctx.lineJoin = 'round';
            ctx.strokeText(tok.ch, cx, cursorY);
            ctx.restore();
          }
          ctx.fillText(tok.ch, cx, cursorY);
          placedTokens.push({ x: cx, w: widths[i], underline: tok.underline });
          cx += widths[i] + cfg.letterSpacing + extraSpace;
        }

        const runs = mergeUnderlineRuns(placedTokens);
        if (runs.length > 0) {
          ctx.save();
          ctx.strokeStyle = textColor;
          ctx.globalAlpha = Math.min(1, alpha * 0.86);
          ctx.lineWidth = underlineThickness;
          ctx.lineCap = 'round';
          const uy = cursorY + underlineOffsetY;
          for (let r = 0; r < runs.length; r++) {
            ctx.beginPath();
            ctx.moveTo(runs[r].startX, uy);
            ctx.lineTo(runs[r].endX, uy);
            ctx.stroke();
          }
          ctx.restore();
        }

        cursorY += layout.lineAdvance;
      });

      if (pIdx < layout.blocks.length - 1) {
        cursorY += cfg.paraSpacing;
      }
    });

    ctx.restore();
  }

  // 纯函数：把数值限制在闭区间内
  function clamp(num, min, max) {
    return Math.max(min, Math.min(max, num));
  }

  // 杂志扉页级「封面卡」排版渲染（字号/行距/字距/段距/边距均实时联动，标题与正文按视觉比例协调缩放）
  function renderCoverContent(ctx, card, cfg, safe, colors, baseW, state, updateOverflowState) {
    const titleText = (card.tag || '').trim() || '未命名封面';
    const titleLen = Array.from(titleText).length;
    const baseSize = Number(cfg.fontSize) || 40;
    let titleRatio = 1.92;
    if (titleLen > 20) titleRatio = 1.18;
    else if (titleLen > 12) titleRatio = 1.42;
    else if (titleLen > 6) titleRatio = 1.68;
    const titleSize = clamp(Math.round(baseSize * titleRatio), 28, 138);

    const coverAlign = cfg.align || 'center';
    const coverTitleCfg = {
      ...cfg,
      weight: Math.max(500, cfg.weight),
      lineHeight: Math.max(1.12, Number((cfg.lineHeight * 0.72).toFixed(2))),
      letterSpacing: Math.max(0, Number(cfg.letterSpacing) + 1),
      paraSpacing: Math.round(cfg.paraSpacing * 0.55),
      align: coverAlign,
      indent: false
    };

    const titleTokens = titleText
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => Array.from(line.trim()).map((ch) => ({ ch, underline: false, bold: false })))
      .filter((arr) => arr.length > 0);

    const titleMaxW = Math.max(200, safe.w);
    const titleLayout = computeLayout(ctx, titleTokens, coverTitleCfg, titleMaxW, titleSize);

    const subParsed = Jingyue.richtext.getCardParagraphTokens(card);
    const hasSub = subParsed.paragraphs.length > 0;
    const subSize = Math.max(18, Math.round(baseSize * 0.85));
    const subCfg = {
      ...cfg,
      lineHeight: cfg.lineHeight,
      letterSpacing: cfg.letterSpacing,
      paraSpacing: cfg.paraSpacing,
      align: coverAlign,
      indent: false
    };
    const subMaxW = coverAlign === 'center' ? Math.max(200, safe.w * 0.92) : titleMaxW;
    const subLayout = hasSub ? computeLayout(ctx, subParsed.paragraphs, subCfg, subMaxW, subSize) : null;

    const ruleGapTop = hasSub ? Math.max(18, Math.round(28 + cfg.paraSpacing * 0.45)) : 0;
    const ruleGapBottom = hasSub ? Math.max(16, Math.round(24 + cfg.paraSpacing * 0.42)) : 0;
    const totalH = titleLayout.totalHeight + (hasSub ? ruleGapTop + ruleGapBottom + subLayout.totalHeight : 0);

    if (updateOverflowState) {
      state.isOverflowing = totalH > safe.h + 4;
    }

    let startY = safe.y + (safe.h - totalH) * 0.45;
    if (cfg.valign === 'center') startY = safe.y + (safe.h - totalH) * 0.5;
    else if (cfg.valign === 'top') startY = safe.y + 12;
    if (startY < safe.y) startY = safe.y;

    const titleX = coverAlign === 'center' ? safe.x + (safe.w - titleMaxW) * 0.5 : safe.x;
    drawTokenBlocks(ctx, titleLayout, titleX, titleMaxW, startY, coverTitleCfg, titleSize, colors.text, 0.98);

    if (hasSub) {
      const ruleY = startY + titleLayout.totalHeight + ruleGapTop;
      const ruleW = 56;
      ctx.save();
      ctx.strokeStyle = colors.accent;
      ctx.globalAlpha = 0.48;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (coverAlign === 'center') {
        const centerX = baseW * 0.5;
        ctx.moveTo(centerX - ruleW * 0.5, ruleY);
        ctx.lineTo(centerX + ruleW * 0.5, ruleY);
      } else {
        ctx.moveTo(safe.x, ruleY);
        ctx.lineTo(safe.x + ruleW, ruleY);
      }
      ctx.stroke();
      ctx.restore();

      const subX = coverAlign === 'center' ? safe.x + (safe.w - subMaxW) * 0.5 : safe.x;
      drawTokenBlocks(ctx, subLayout, subX, subMaxW, ruleY + ruleGapBottom, subCfg, subSize, colors.text, 0.78);
    }
  }

  function renderCardToCanvas(canvas, state, cardIndex, scale = 1, updateOverflowState = false) {
    const card = state.cards[cardIndex];
    if (!card) return;
    const cfg = getEffectiveCardConfig(card, state.config);

    const dims = getCanvasDimensions(cfg);
    const baseW = dims.w;
    const baseH = dims.h;

    canvas.width = Math.round(baseW * scale);
    canvas.height = Math.round(baseH * scale);

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(scale, scale);

    const theme = THEMES[cfg.themeId] || THEMES.stone;
    const colors = getActiveColors(cfg);
    const bgCfg = cfg.bgImage || DEFAULT_BG_IMAGE;

    // 1) 背景：主题底色 +（如有）自定义背景图自适应绘制
    theme.renderBg(ctx, baseW, baseH, colors.bg);
    const bgId = getEffectiveBgImageId(card, cfg);
    const imgEntry = bgId && Jingyue.storage ? Jingyue.storage.getCachedImage(bgId) : null;
    if (imgEntry && imgEntry.img) {
      renderBackgroundImage(ctx, imgEntry, baseW, baseH, bgCfg);
    }

    // 2) 纸张/矿物微肌理叠加
    if (cfg.textureOn && cfg.textureStrength > 0) {
      const noise = getNoiseCanvas(theme.grainType);
      ctx.save();
      ctx.globalAlpha = (cfg.textureStrength / 100) * (theme.grainType === 'dark' ? 0.55 : 0.72);
      const pattern = ctx.createPattern(noise, 'repeat');
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, baseW, baseH);
      ctx.restore();
    }

    // 3) 装饰元素：巨型水印序号（底层）
    const numStr = String(cardIndex + 1).padStart(2, '0');
    const totalStr = String(state.cards.length).padStart(2, '0');
    if (cfg.decor === 'watermark') {
      ctx.save();
      ctx.font = `300 ${Math.round(baseW * 0.34)}px "Noto Serif SC", "Songti SC", serif`;
      ctx.fillStyle = colors.accent;
      ctx.globalAlpha = theme.grainType === 'dark' ? 0.08 : 0.075;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(numStr, baseW - cfg.padding * 0.42, baseH - cfg.padding * 0.25);
      ctx.restore();
    }

    // 4) 装饰元素：画册衬框
    if (cfg.decor === 'frame') {
      const inset = Math.max(36, Math.round(cfg.padding * 0.42));
      ctx.save();
      ctx.strokeStyle = colors.accent;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(inset, inset, baseW - inset * 2, baseH - inset * 2);
      ctx.restore();
    }

    // 5) 顶部眉题与序号
    const isCover = card.type === 'cover';
    const metaY = Math.max(58, Math.round(cfg.padding * 0.62));
    const metaFont = '"Inter", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.save();
    ctx.textBaseline = 'middle';

    const topTagText = isCover
      ? (state.deckCategory || '').trim()
      : (card.tag || '').trim();

    const baseSize = Number(cfg.fontSize) || 40;
    const tagFontSize = isCover
      ? clamp(Math.round(baseSize * 0.48), 15, 30)
      : clamp(Math.round(baseSize * 0.55), 16, 36);
    const indexFontSize = clamp(Math.round(baseSize * 0.5), 15, 28);

    if (cfg.showTag && topTagText) {
      ctx.font = `500 ${tagFontSize}px ${metaFont}`;
      ctx.fillStyle = colors.accent;
      ctx.globalAlpha = isCover ? 0.8 : 0.92;
      ctx.textAlign = 'left';

      let startX = cfg.padding;
      if (cfg.decor === 'hairline') {
        ctx.beginPath();
        ctx.arc(startX + 4, metaY, 3.2, 0, Math.PI * 2);
        ctx.fill();
        startX += 18;
        drawTrackedText(ctx, topTagText, startX, metaY, isCover ? 6 : 4.5, 'left');
        const tagW = measureTrackedText(ctx, topTagText, isCover ? 6 : 4.5);
        const lineEnd = Math.min(baseW - cfg.padding - (cfg.showIndex ? 124 : 0), startX + tagW + 108);
        if (lineEnd > startX + tagW + 26) {
          ctx.beginPath();
          ctx.moveTo(startX + tagW + 22, metaY);
          ctx.lineTo(lineEnd, metaY);
          ctx.strokeStyle = colors.accent;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      } else {
        drawTrackedText(ctx, topTagText, startX, metaY, isCover ? 6 : 5, 'left');
      }
    }

    if (cfg.showIndex) {
      ctx.font = `400 ${indexFontSize}px ${metaFont}`;
      ctx.fillStyle = colors.accent;
      ctx.globalAlpha = 0.74;
      ctx.textAlign = 'right';
      drawTrackedText(ctx, `${numStr} / ${totalStr}`, baseW - cfg.padding, metaY, 2.2, 'right');
    }
    ctx.restore();

    // 6) 内容区绘制：区分「封面卡」杂志扉页排版 vs 「正文卡」精排
    const safe = getSafeArea(baseW, baseH, cfg, card);

    if (isCover) {
      renderCoverContent(ctx, card, cfg, safe, colors, baseW, state, updateOverflowState);
    } else {
      const sideOffset = cfg.decor === 'sidebar' ? 28 : 0;
      const contentX = safe.x + sideOffset;
      const contentW = safe.w - sideOffset;

      const parsed = Jingyue.richtext.getCardParagraphTokens(card);
      const layout = computeLayout(ctx, parsed.paragraphs, cfg, contentW, cfg.fontSize);

      if (updateOverflowState) {
        state.isOverflowing = layout.totalHeight > safe.h + 4;
      }

      let startY = safe.y;
      if (cfg.valign === 'center') {
        startY = safe.y + (safe.h - layout.totalHeight) * 0.5;
      } else if (cfg.valign === 'golden') {
        startY = safe.y + (safe.h - layout.totalHeight) * 0.46;
      }
      if (startY < safe.y) startY = safe.y;

      // 装饰元素：侧边引线
      if (cfg.decor === 'sidebar' && layout.totalHeight > 0) {
        ctx.save();
        ctx.strokeStyle = colors.accent;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(safe.x + 2, startY + 6);
        ctx.lineTo(safe.x + 2, startY + layout.totalHeight - 6);
        ctx.stroke();
        ctx.restore();
      }

      drawTokenBlocks(ctx, layout, contentX, contentW, startY, cfg, cfg.fontSize, colors.text, 1);
    }

    // 7) 底部脚注（整套统一对齐 + 可选单卡文字覆盖）
    const footerText = getEffectiveFooter(card, cfg);
    if (footerText) {
      const footerY = baseH - Math.max(58, Math.round(cfg.padding * 0.56));
      const fAlign = cfg.footerAlign || 'right';
      const maxFooterW = Math.max(200, baseW - cfg.padding * 2);

      ctx.save();
      let footerSize = clamp(Math.round(baseSize * 0.475), 14, 26);
      ctx.font = `400 ${footerSize}px ${metaFont}`;
      let fw = measureTrackedText(ctx, footerText, 2.8);
      if (fw > maxFooterW) {
        footerSize = Math.max(14, Math.floor(footerSize * (maxFooterW / fw)));
        ctx.font = `400 ${footerSize}px ${metaFont}`;
        fw = measureTrackedText(ctx, footerText, 2);
      }
      const fSpacing = fw > maxFooterW * 0.9 ? 2 : 2.8;
      ctx.fillStyle = colors.accent;
      ctx.globalAlpha = 0.78;
      ctx.textBaseline = 'middle';

      let fx = baseW - cfg.padding;
      if (fAlign === 'left') fx = cfg.padding;
      else if (fAlign === 'center') fx = baseW * 0.5;

      drawTrackedText(ctx, footerText, fx, footerY, fSpacing, fAlign);

      if (cfg.decor === 'hairline') {
        ctx.strokeStyle = colors.accent;
        ctx.globalAlpha = 0.32;
        ctx.lineWidth = 1;
        if (fAlign === 'right') {
          ctx.beginPath();
          ctx.moveTo(baseW - cfg.padding - fw - 18, footerY);
          ctx.lineTo(Math.max(cfg.padding, baseW - cfg.padding - fw - 66), footerY);
          ctx.stroke();
        } else if (fAlign === 'left') {
          ctx.beginPath();
          ctx.moveTo(cfg.padding + fw + 18, footerY);
          ctx.lineTo(Math.min(baseW - cfg.padding, cfg.padding + fw + 66), footerY);
          ctx.stroke();
        } else {
          const half = fw * 0.5;
          ctx.beginPath();
          ctx.moveTo(fx - half - 16, footerY);
          ctx.lineTo(Math.max(cfg.padding, fx - half - 46), footerY);
          ctx.moveTo(fx + half + 16, footerY);
          ctx.lineTo(Math.min(baseW - cfg.padding, fx + half + 46), footerY);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function computeBestFontSize(state, cardIndex) {
    const card = state.cards[cardIndex];
    if (!card) return state.config.fontSize;
    const cfg = getEffectiveCardConfig(card, state.config);

    const dims = getCanvasDimensions(cfg);
    const safe = getSafeArea(dims.w, dims.h, cfg, card);
    const sideOffset = cfg.decor === 'sidebar' ? 28 : 0;
    const contentW = safe.w - sideOffset;
    const targetH = safe.h * 0.86;

    const parsed = Jingyue.richtext.getCardParagraphTokens(card);
    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');

    if (card.type === 'cover') {
      const titleText = (card.tag || '').trim() || '未命名封面';
      const titleLen = Array.from(titleText).length;
      let titleRatio = 1.92;
      if (titleLen > 20) titleRatio = 1.18;
      else if (titleLen > 12) titleRatio = 1.42;
      else if (titleLen > 6) titleRatio = 1.68;
      const coverAlign = cfg.align || 'center';
      const titleTokens = titleText
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((line) => Array.from(line.trim()).map((ch) => ({ ch, underline: false, bold: false })))
        .filter((arr) => arr.length > 0);
      const hasSub = parsed.paragraphs.length > 0;
      const ruleGapTop = hasSub ? Math.max(18, Math.round(28 + cfg.paraSpacing * 0.45)) : 0;
      const ruleGapBottom = hasSub ? Math.max(16, Math.round(24 + cfg.paraSpacing * 0.42)) : 0;
      const targetCoverH = safe.h * 0.88;
      let lo = 24;
      let hi = 72;
      let best = 24;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const tSize = clamp(Math.round(mid * titleRatio), 28, 138);
        const tCfg = {
          ...cfg,
          weight: Math.max(500, cfg.weight),
          lineHeight: Math.max(1.12, Number((cfg.lineHeight * 0.72).toFixed(2))),
          letterSpacing: Math.max(0, Number(cfg.letterSpacing) + 1),
          paraSpacing: Math.round(cfg.paraSpacing * 0.55),
          align: coverAlign,
          indent: false
        };
        const tLayout = computeLayout(mctx, titleTokens, tCfg, Math.max(200, safe.w), tSize);
        let totalH = tLayout.totalHeight;
        if (hasSub) {
          const sSize = Math.max(18, Math.round(mid * 0.85));
          const sCfg = { ...cfg, align: coverAlign, indent: false };
          const sMaxW = coverAlign === 'center' ? Math.max(200, safe.w * 0.92) : Math.max(200, safe.w);
          const sLayout = computeLayout(mctx, parsed.paragraphs, sCfg, sMaxW, sSize);
          totalH += ruleGapTop + ruleGapBottom + sLayout.totalHeight;
        }
        if (totalH <= targetCoverH) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      return Math.min(best, 48);
    }

    let lo = 24;
    let hi = 72;
    let best = 24;

    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const res = computeLayout(mctx, parsed.paragraphs, cfg, contentW, mid);
      if (res.totalHeight <= targetH) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    const charLen = parsed.charCount;
    if (charLen < 65 && best > 52) best = 52;
    else if (charLen < 120 && best > 46) best = 46;
    return best;
  }

  Jingyue.renderer = {
    computeImageDrawRect,
    mergeUnderlineRuns,
    getActiveColors,
    getEffectiveFooter,
    getEffectiveBgImageId,
    renderCardToCanvas,
    computeBestFontSize
  };
})(window);
