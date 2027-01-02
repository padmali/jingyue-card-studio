(function (global) {
  'use strict';

  const Jingyue = global.Jingyue;
  const {
    DEFAULT_CATEGORIES,
    THEMES,
    CARD_SIZE_LIMITS,
    FONT_LIST,
    DEFAULT_BG_IMAGE,
    createBlankCard,
    createDeck,
    getFontMeta,
    getCanvasDimensions,
    getEffectiveCardConfig,
    formatCustomRatioLabel,
    getCardSizeLabel,
    isSameCardSize,
    isCardSizeDifferent,
    isCardFontDifferent,
    hasCardCustomOverrides,
    matchPresetRatio,
    computeMatchedDimensions,
    storage,
    richtext,
    zip,
    importer,
    renderer
  } = Jingyue;

  const library = {
    decks: [],
    activeDeckId: null,
    presets: []
  };

  const ui = {
    isOverflowing: false,
    bgScopeUI: 'global',
    librarySearch: '',
    libraryCategory: '全部',
    editingDeckId: null,
    importMode: 'text', // 'text' | 'csv'
    splitRule: 'blank', // 'blank' | 'divider' | 'length'
    splitLen: 160,
    autoTag: true,
    firstCover: false,
    importPreviewCards: []
  };

  let previewCanvas = null;
  let richEditorCtrl = null;
  let rafId = null;
  let confirmCallback = null;
  let confirmAltCallback = null;
  let confirmCancelCallback = null;
  let activeResizeCancel = null;
  let sizeBadgeHideTimer = null;
  let appliedPresetId = '';

  function getActiveDeck() {
    return library.decks.find((d) => d.id === library.activeDeckId) || library.decks[0];
  }

  function getCurrentCard() {
    const deck = getActiveDeck();
    return deck.cards[deck.currentIndex] || deck.cards[0];
  }

  function getRenderState() {
    const deck = getActiveDeck();
    return {
      deckCategory: deck.category || '',
      cards: deck.cards,
      currentIndex: deck.currentIndex,
      config: deck.config,
      get isOverflowing() { return ui.isOverflowing; },
      set isOverflowing(v) { ui.isOverflowing = v; }
    };
  }

  function touchActiveDeck() {
    const deck = getActiveDeck();
    if (deck) deck.updatedAt = Date.now();
  }

  function saveAll(immediate = false) {
    touchActiveDeck();
    storage.saveLibrary(library, immediate);
  }

  function showToast(msg, options = {}) {
    const duration = options.duration || 2400;
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast-item';

    const span = document.createElement('span');
    span.textContent = msg;
    el.appendChild(span);

    if (options.actionLabel && typeof options.onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action';
      btn.textContent = options.actionLabel;
      btn.addEventListener('click', () => {
        options.onAction();
        el.remove();
      });
      el.appendChild(btn);
    }

    container.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 220ms ease, transform 220ms ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      setTimeout(() => el.remove(), 240);
    }, duration);
  }

  function openConfirm(title, message, okLabel, onConfirm, options = {}) {
    const overlay = document.getElementById('confirmOverlay');
    const dialog = overlay.querySelector('.confirm-dialog');
    const okBtn = document.getElementById('btnConfirmOk');
    const altBtn = document.getElementById('btnConfirmAlt');

    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    okBtn.textContent = okLabel || '确认';
    okBtn.className = options.okVariant === 'primary' ? 'btn btn-primary' : 'btn btn-danger-solid';

    if (options.altLabel && typeof options.onAlt === 'function') {
      altBtn.textContent = options.altLabel;
      altBtn.classList.remove('is-hidden');
      dialog.classList.add('has-alt');
      confirmAltCallback = options.onAlt;
    } else {
      altBtn.classList.add('is-hidden');
      dialog.classList.remove('has-alt');
      confirmAltCallback = null;
    }

    confirmCallback = onConfirm;
    confirmCancelCallback = typeof options.onCancel === 'function' ? options.onCancel : null;
    overlay.classList.remove('is-hidden');
  }

  function closeConfirm(wasCancel = false) {
    const overlay = document.getElementById('confirmOverlay');
    const cancelFn = wasCancel ? confirmCancelCallback : null;
    overlay.classList.add('is-hidden');
    overlay.querySelector('.confirm-dialog').classList.remove('has-alt');
    document.getElementById('btnConfirmAlt').classList.add('is-hidden');
    confirmCallback = null;
    confirmAltCallback = null;
    confirmCancelCallback = null;
    if (typeof cancelFn === 'function') cancelFn();
  }

  function setSwitch(id, isOn) {
    const el = document.getElementById(id);
    if (!el) return;
    el.setAttribute('data-on', isOn ? 'true' : 'false');
    el.setAttribute('aria-checked', isOn ? 'true' : 'false');
  }

  function updateOverflowBanner() {
    document.getElementById('overflowAlert').classList.toggle('is-hidden', !ui.isOverflowing);
  }

  function updateTextStats() {
    const card = getCurrentCard();
    const parsed = richtext.getCardParagraphTokens(card);
    document.getElementById('textStats').textContent = `${parsed.charCount} 字 · ${parsed.paragraphCount} 段`;
  }

  function updateFormatToolbarState(fmt) {
    const uBtn = document.getElementById('btnFmtUnderline');
    const bBtn = document.getElementById('btnFmtBold');
    uBtn.classList.toggle('is-active', Boolean(fmt && fmt.underline));
    uBtn.setAttribute('aria-pressed', fmt && fmt.underline ? 'true' : 'false');
    bBtn.classList.toggle('is-active', Boolean(fmt && fmt.bold));
    bBtn.setAttribute('aria-pressed', fmt && fmt.bold ? 'true' : 'false');
  }

  function scheduleRender() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = null;
      const deck = getActiveDeck();
      renderer.renderCardToCanvas(previewCanvas, getRenderState(), deck.currentIndex, 1, true);
      updateOverflowBanner();
    });
  }

  async function ensureImageLoaded(id) {
    if (!id) return null;
    return storage.getImageAsset(id);
  }

  async function preloadDeckImages(deck) {
    const ids = new Set();
    if (deck.config && deck.config.bgImage && deck.config.bgImage.id) ids.add(deck.config.bgImage.id);
    deck.cards.forEach((c) => {
      if (c.bgImageId) ids.add(c.bgImageId);
    });
    for (const id of ids) {
      await ensureImageLoaded(id);
    }
  }

  function cleanupUnreferencedImage(id) {
    if (!id) return;
    const refs = storage.collectAllReferencedImageIds(library);
    if (!refs.has(id)) {
      storage.deleteImageAsset(id);
    }
  }

  function getBgSlotTargetId() {
    const deck = getActiveDeck();
    const card = getCurrentCard();
    if (ui.bgScopeUI === 'card') return card ? card.bgImageId : null;
    return deck.config.bgImage.id || null;
  }

  function buildFontControls() {
    const deck = getActiveDeck();
    const cfg = deck.config;
    const select = document.getElementById('fontSelect');
    select.innerHTML = '';

    const items = [...FONT_LIST];
    if (cfg.customFontFamily) {
      items.push({
        id: 'custom',
        label: cfg.customFontName || '自定义字体'
      });
    }

    items.forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f.id;
      opt.textContent = f.label;
      select.appendChild(opt);
    });
    select.value = cfg.font || 'serif';

    document.getElementById('btnRemoveCustomFont').classList.toggle('is-hidden', !cfg.customFontFamily);
  }

  function buildThemeControls() {
    const dots = document.getElementById('pillThemeDots');
    dots.innerHTML = '';

    Object.values(THEMES).forEach((t) => {
      const bgPreview = t.id === 'aura'
        ? 'radial-gradient(circle at 25% 25%, #EAE6F3, #F6F7FA 55%, #E1EEF0)'
        : t.bg;

      const dot = document.createElement('button');
      dot.type = 'button';
      dot.dataset.theme = t.id;
      dot.title = t.name;
      dot.setAttribute('aria-label', `切换主题：${t.name}`);
      dot.className = 'pill-dot';
      dot.style.background = bgPreview;
      dot.addEventListener('click', () => {
        const cfg = getActiveDeck().config;
        cfg.themeId = t.id;
        cfg.customColors = null;
        saveAll();
        syncControlsUI({ syncEditor: false });
        scheduleRender();
      });
      dots.appendChild(dot);
    });
  }

  function renderPresetsList() {
    const select = document.getElementById('presetSelect');
    const delBtn = document.getElementById('btnDeleteSelectedPreset');
    const countEl = document.getElementById('sidebarPresetCount');
    const presets = library.presets || [];
    const prevVal = select.value;

    if (countEl) countEl.textContent = `已存 ${presets.length}`;
    select.innerHTML = '';

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = presets.length > 0 ? '选择已保存模板…' : '暂无已存模板';
    select.appendChild(placeholder);

    presets.forEach((preset) => {
      const opt = document.createElement('option');
      opt.value = preset.id;
      const ratioLabel = preset.config.ratio === 'custom' ? '原图' : preset.config.ratio;
      opt.textContent = `${preset.name}（${ratioLabel}）`;
      select.appendChild(opt);
    });

    const stillExists = presets.some((p) => p.id === prevVal);
    select.value = stillExists ? prevVal : '';
    if (delBtn) delBtn.classList.toggle('is-hidden', !select.value);
  }

  function syncBgControlsUI() {
    const deck = getActiveDeck();
    const bgCfg = deck.config.bgImage || DEFAULT_BG_IMAGE;
    const card = getCurrentCard();
    const effectiveId = renderer.getEffectiveBgImageId(card, deck.config);
    const slotId = getBgSlotTargetId();
    const cached = slotId ? storage.getCachedImage(slotId) : null;
    const effectiveCached = effectiveId ? storage.getCachedImage(effectiveId) : null;

    document.querySelectorAll('.bgscope-opt').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.scope === ui.bgScopeUI);
    });

    const emptyEl = document.getElementById('bgEmptyState');
    const previewEl = document.getElementById('bgPreviewState');
    const controlsEl = document.getElementById('bgControlsPanel');
    const thumbEl = document.getElementById('bgThumbImg');
    const metaEl = document.getElementById('bgMetaSize');

    const shown = cached || (ui.bgScopeUI === 'card' ? null : effectiveCached);
    if (shown && shown.url) {
      emptyEl.classList.add('is-hidden');
      previewEl.classList.remove('is-hidden');
      thumbEl.src = shown.url;
      metaEl.textContent = `${shown.name || '背景图'} · ${shown.w}×${shown.h}`;
    } else {
      emptyEl.classList.remove('is-hidden');
      previewEl.classList.add('is-hidden');
      const titleEl = emptyEl.querySelector('.upload-bar-title') || emptyEl.querySelector('.dropzone-title');
      if (titleEl) {
        if (ui.bgScopeUI === 'card' && deck.config.bgImage.id) {
          titleEl.textContent = '沿用整套，点此单独换图';
        } else {
          titleEl.textContent = '点击或拖入图片';
        }
      }
    }

    // 同步底部圆形背景图按钮（空白圆圈 + 号 vs 已传缩略图）
    const circleBtn = document.getElementById('btnBgCircle');
    const circlePlus = document.getElementById('bgCirclePlusIcon');
    const circleThumb = document.getElementById('bgCircleThumb');
    if (circleBtn && circlePlus && circleThumb) {
      if (effectiveCached && effectiveCached.url) {
        circleBtn.classList.add('has-image');
        circleBtn.title = '调整背景图';
        circleBtn.setAttribute('aria-label', '调整背景图');
        circlePlus.classList.add('is-hidden');
        circleThumb.src = effectiveCached.url;
        circleThumb.classList.remove('is-hidden');
      } else {
        circleBtn.classList.remove('has-image', 'is-open');
        circleBtn.title = '上传背景图';
        circleBtn.setAttribute('aria-label', '上传背景图');
        circlePlus.classList.remove('is-hidden');
        circleThumb.removeAttribute('src');
        circleThumb.classList.add('is-hidden');
      }
    }

    controlsEl.classList.toggle('is-hidden', !effectiveId);

    document.querySelectorAll('.bgfit-opt').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.fit === bgCfg.fit);
    });

    document.getElementById('bgContainBackdropRow').classList.toggle('is-hidden', bgCfg.fit !== 'contain');
    document.getElementById('bgScaleWrap').classList.toggle('is-hidden', bgCfg.fit === 'fill');
    document.getElementById('bgPosWrap').classList.toggle('is-hidden', bgCfg.fit === 'fill');

    setSwitch('toggleBgContainBlur', bgCfg.containBlurBackdrop !== false);
    const scalePct = Math.round((bgCfg.scale || 1) * 100);
    document.getElementById('sliderBgScale').value = scalePct;
    document.getElementById('valBgScale').textContent = `${scalePct}%`;
    document.getElementById('sliderBgPosX').value = bgCfg.posX;
    document.getElementById('valBgPosX').textContent = `${bgCfg.posX}%`;
    document.getElementById('sliderBgPosY').value = bgCfg.posY;
    document.getElementById('valBgPosY').textContent = `${bgCfg.posY}%`;
    document.getElementById('sliderBgOverlay').value = bgCfg.overlayOpacity;
    document.getElementById('valBgOverlay').textContent = `${bgCfg.overlayOpacity}%`;
    document.getElementById('colorBgOverlay').value = bgCfg.overlayColor || '#000000';
    document.getElementById('sliderBgBlur').value = bgCfg.blur;
    document.getElementById('valBgBlur').textContent = `${bgCfg.blur}px`;
  }

  function renderCardOverridePills(card, cfg) {
    const pills = [];
    if (isCardSizeDifferent(card, cfg)) {
      const sizeLabel = getCardSizeLabel(card, cfg);
      pills.push(`<span class="card-override-pill tabular-nums" title="独立画幅">${richtext.escapeHtml(sizeLabel)}</span>`);
    }
    if (isCardFontDifferent(card, cfg)) {
      const eff = getEffectiveCardConfig(card, cfg);
      pills.push(`<span class="card-override-pill tabular-nums" title="独立字号">${Math.round(eff.fontSize)}px</span>`);
    }
    return pills.join('');
  }

  function syncStageScrollMode() {
    const wrap = document.getElementById('stageWrap');
    if (!wrap || !previewCanvas) return;
    const deck = getActiveDeck();
    const card = getCurrentCard();
    if (!deck || !card) return;

    const effCfg = getEffectiveCardConfig(card, deck.config);
    const dims = getCanvasDimensions(effCfg);
    const aspectHOverW = dims.h / Math.max(1, dims.w);

    const wrapStyle = getComputedStyle(wrap);
    const padX = (parseFloat(wrapStyle.paddingLeft) || 0) + (parseFloat(wrapStyle.paddingRight) || 0);
    const padY = (parseFloat(wrapStyle.paddingTop) || 0) + (parseFloat(wrapStyle.paddingBottom) || 0);
    const availW = Math.max(240, wrap.clientWidth - padX);
    const availH = Math.max(240, wrap.clientHeight - padY);
    const fitWidthAtFullHeight = availH / Math.max(0.01, aspectHOverW);

    const shouldScroll = aspectHOverW > 1.85 || (aspectHOverW > 1.25 && fitWidthAtFullHeight < 340);
    wrap.classList.toggle('is-tall-scroll', shouldScroll);
    if (shouldScroll) {
      const comfortableW = Math.min(availW, Math.max(300, Math.min(500, Math.round(availW * 0.78))));
      wrap.style.setProperty('--tall-preview-w', `${comfortableW}px`);
    } else {
      wrap.style.removeProperty('--tall-preview-w');
    }
  }

  function updateSizeBadge(w, h, label, snapped) {
    const badge = document.getElementById('canvasSizeBadge');
    if (!badge) return;
    clearTimeout(sizeBadgeHideTimer);
    badge.textContent = snapped
      ? `${w} × ${h} · ${label} 已吸附`
      : `${w} × ${h} · ${label}`;
    badge.classList.remove('is-hidden');
  }

  function hideSizeBadge(delay = 0) {
    const badge = document.getElementById('canvasSizeBadge');
    if (!badge) return;
    clearTimeout(sizeBadgeHideTimer);
    if (delay > 0) {
      sizeBadgeHideTimer = setTimeout(() => badge.classList.add('is-hidden'), delay);
    } else {
      badge.classList.add('is-hidden');
    }
  }

  function syncControlsUI(options = {}) {
    const deck = getActiveDeck();
    const cfg = deck.config;
    const card = getCurrentCard();
    const effCfg = getEffectiveCardConfig(card, cfg);
    const total = deck.cards.length;
    const isCover = card.type === 'cover';

    // 顶栏与页码跳转
    document.getElementById('headerDeckName').textContent = deck.name || '未命名合集';
    document.getElementById('headerCount').textContent = `${total} 张`;
    document.getElementById('drawerBtnBadge').textContent = `${deck.currentIndex + 1}/${total}`;
    const pageInput = document.getElementById('pageJumpInput');
    if (pageInput && document.activeElement !== pageInput) {
      pageInput.value = String(deck.currentIndex + 1);
      pageInput.max = String(total);
    }
    const pageTotal = document.getElementById('pageJumpTotal');
    if (pageTotal) pageTotal.textContent = `/ ${total}`;
    if (previewCanvas) {
      previewCanvas.classList.toggle('is-swipeable', total > 1);
    }
    const jumpPop = document.getElementById('pageJumpPopover');
    if (jumpPop && !jumpPop.classList.contains('is-hidden')) {
      renderPageJumpList();
    }

    // 卡片类型与动态文案（封面卡不把左上角分类标签开关挂在主标题旁）
    document.querySelectorAll('.ctype-opt').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.ctype === (card.type || 'body'));
    });
    document.getElementById('cardTagLabel').textContent = isCover ? '封面主标题' : '顶部眉题 / 标签';
    document.getElementById('cardTagInput').placeholder = isCover ? '输入醒目简短的封面标题' : '例如：调心、读书札记';
    document.getElementById('cardEditorLabel').textContent = isCover ? '副标题 / 引言（可选）' : '正文内容';
    document.getElementById('toggleTag').classList.toggle('is-hidden', isCover);
    document.getElementById('coverCategoryTagRow').classList.toggle('is-hidden', !isCover);

    if (options.syncEditor !== false && richEditorCtrl) {
      richEditorCtrl.setCardContent(card);
    }
    document.getElementById('cardTagInput').value = card.tag || '';

    const overrideOn = Boolean(card.footerOverrideEnabled);
    const footerInput = document.getElementById('footerTextInput');
    if (footerInput) {
      footerInput.value = overrideOn ? (card.footerOverride || '') : (cfg.globalFooter || '');
      footerInput.placeholder = overrideOn ? '仅当前卡显示的脚注' : '例如：— 静阅摘录';
    }

    setSwitch('toggleTag', cfg.showTag);
    setSwitch('toggleCoverCategoryTag', cfg.showTag);
    setSwitch('toggleIndex', cfg.showIndex);
    setSwitch('toggleFooterOverride', overrideOn);
    updateTextStats();

    document.querySelectorAll('.falign-opt').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.falign === (cfg.footerAlign || 'right'));
    });

    // 画布两侧轻量翻页暗示按钮状态
    const prevHint = document.getElementById('stagePrevHint');
    const nextHint = document.getElementById('stageNextHint');
    if (prevHint) {
      prevHint.classList.toggle('is-hidden', total <= 1);
      prevHint.disabled = deck.currentIndex <= 0;
    }
    if (nextHint) {
      nextHint.classList.toggle('is-hidden', total <= 1);
      nextHint.disabled = deck.currentIndex >= total - 1;
    }

    // 排版滑块（字号显示当前卡生效值）
    const effFontSize = Math.round(effCfg.fontSize);
    document.getElementById('sliderFontSize').value = effFontSize;
    document.getElementById('valFontSize').textContent = `${effFontSize}`;
    document.getElementById('sliderLineHeight').value = cfg.lineHeight;
    document.getElementById('valLineHeight').textContent = Number(cfg.lineHeight).toFixed(2);
    document.getElementById('sliderLetterSpacing').value = cfg.letterSpacing;
    document.getElementById('valLetterSpacing').textContent = `${cfg.letterSpacing}`;
    document.getElementById('sliderParaSpacing').value = cfg.paraSpacing;
    document.getElementById('valParaSpacing').textContent = `${cfg.paraSpacing}`;
    document.getElementById('sliderPadding').value = cfg.padding;
    document.getElementById('valPadding').textContent = `${cfg.padding}`;
    setSwitch('toggleIndent', cfg.indent);

    // 肌理
    setSwitch('toggleTexture', cfg.textureOn);
    document.getElementById('sliderTextureStrength').value = cfg.textureStrength;
    document.getElementById('valTextureStrength').textContent = `${cfg.textureStrength}%`;

    // 字体 / 字重 / 对齐 / 垂直重心 / 导出清晰度
    const fontSel = document.getElementById('fontSelect');
    if (fontSel) fontSel.value = cfg.font || 'serif';
    document.querySelectorAll('.weight-opt').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.weight === String(cfg.weight));
    });
    document.querySelectorAll('.align-opt').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.align === cfg.align);
    });
    document.querySelectorAll('.valign-opt').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.valign === cfg.valign);
    });
    document.querySelectorAll('.scale-opt').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.scale === String(cfg.exportScale));
    });

    // 画幅比例（显示当前卡生效值）
    const effDims = getCanvasDimensions(effCfg);
    const hasCustomRatio = Boolean(effCfg.ratio === 'custom' || (effCfg.customRatio && effCfg.customRatio.w && effCfg.customRatio.h));
    const customBtn = document.getElementById('pillRatioCustomBtn');
    customBtn.classList.toggle('is-hidden', !hasCustomRatio);
    if (hasCustomRatio) {
      const shownCustom = effCfg.customRatio || effDims;
      const shortLabel = formatCustomRatioLabel(shownCustom.w, shownCustom.h);
      customBtn.textContent = shortLabel;
      customBtn.title = `自定义尺寸 ${Math.round(shownCustom.w)}×${Math.round(shownCustom.h)}（仅当前卡）`;
    }
    document.querySelectorAll('.pill-ratio').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.ratio === effCfg.ratio);
    });

    // 「应用整套」按钮启用态（仅在多卡且存在差异时启用）
    const hasOtherSizeDiff = total > 1 && deck.cards.some((c) => !isSameCardSize(card, c, cfg));
    const hasOtherFontDiff = total > 1 && deck.cards.some((c) => Math.round(getEffectiveCardConfig(c, cfg).fontSize) !== effFontSize);
    const applyRatioBtn = document.getElementById('btnApplyRatioAll');
    const applyFontBtn = document.getElementById('btnApplyFontSizeAll');
    if (applyRatioBtn) applyRatioBtn.disabled = !hasOtherSizeDiff;
    if (applyFontBtn) applyFontBtn.disabled = !hasOtherFontDiff;

    syncStageScrollMode();

    // 主题与装饰
    document.querySelectorAll('.pill-dot').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.theme === cfg.themeId);
    });
    document.querySelectorAll('.decor-opt').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.decor === cfg.decor);
    });

    // 文字与配色（常驻可见）
    const colors = renderer.getActiveColors(cfg);
    document.getElementById('colorBg').value = colors.bg;
    document.getElementById('colorText').value = colors.text;
    document.getElementById('colorAccent').value = colors.accent;
    const normText = String(colors.text || '').toUpperCase();
    document.querySelectorAll('.ink-preset-btn').forEach((btn) => {
      btn.classList.toggle('is-active', String(btn.dataset.text || '').toUpperCase() === normText);
    });

    syncBgControlsUI();
  }

  /* ===== 合集库抽屉 ===== */
  function formatShortDate(ts) {
    const d = new Date(ts || Date.now());
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${m}-${day}`;
  }

  function renderLibraryDrawer() {
    document.getElementById('libraryCount').textContent = `${library.decks.length} 套`;

    // 分类胶囊
    const cats = new Set(['全部', ...DEFAULT_CATEGORIES]);
    library.decks.forEach((d) => {
      if (d.category && d.category.trim()) cats.add(d.category.trim());
    });
    const pillsEl = document.getElementById('libraryCatPills');
    pillsEl.innerHTML = '';
    cats.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cat-pill${ui.libraryCategory === cat ? ' is-active' : ''}`;
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        ui.libraryCategory = cat;
        renderLibraryDrawer();
      });
      pillsEl.appendChild(btn);
    });

    // 过滤合集与全文检索
    const kw = ui.librarySearch.trim().toLowerCase();
    const listEl = document.getElementById('libraryDeckList');
    listEl.innerHTML = '';

    const matched = [];
    library.decks.forEach((deck) => {
      if (ui.libraryCategory !== '全部' && (deck.category || '') !== ui.libraryCategory) return;
      let hitCardIdx = -1;
      if (kw) {
        const inDeckMeta = (deck.name || '').toLowerCase().includes(kw) ||
          (deck.category || '').toLowerCase().includes(kw) ||
          (deck.hashtags || '').toLowerCase().includes(kw);
        hitCardIdx = deck.cards.findIndex((c) => {
          const parsed = richtext.getCardParagraphTokens(c);
          return (c.tag || '').toLowerCase().includes(kw) || parsed.plainText.toLowerCase().includes(kw);
        });
        if (!inDeckMeta && hitCardIdx < 0) return;
      }
      matched.push({ deck, hitCardIdx });
    });

    if (matched.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'preset-empty';
      empty.textContent = kw ? `未找到包含「${ui.librarySearch.trim()}」的合集或卡片` : '该分类下暂无合集';
      listEl.appendChild(empty);
      return;
    }

    matched.forEach(({ deck, hitCardIdx }) => {
      const isCurrent = deck.id === library.activeDeckId;
      const isEditing = deck.id === ui.editingDeckId;
      const item = document.createElement('div');
      item.className = `deck-item${isCurrent ? ' is-current' : ''}`;

      if (isEditing) {
        item.innerHTML = `
          <div class="deck-item-edit-row">
            <input type="text" class="studio-input js-edit-name" maxlength="32" placeholder="合集名称" />
            <input type="text" class="studio-input js-edit-cat" maxlength="10" placeholder="分类" />
          </div>
          <div class="deck-item-edit-actions">
            <button type="button" class="btn btn-outline btn-xs js-edit-cancel">取消</button>
            <button type="button" class="btn btn-primary btn-xs js-edit-save">保存</button>
          </div>
        `;
        const nameInput = item.querySelector('.js-edit-name');
        const catInput = item.querySelector('.js-edit-cat');
        nameInput.value = deck.name || '';
        catInput.value = deck.category || '';
        const commitEdit = () => {
          deck.name = nameInput.value.trim() || '未命名合集';
          deck.category = catInput.value.trim() || '未分类';
          ui.editingDeckId = null;
          saveAll(true);
          if (deck.id === library.activeDeckId) {
            document.getElementById('headerDeckName').textContent = deck.name;
            scheduleRender();
          }
          renderLibraryDrawer();
          showToast('已更新合集信息');
        };
        item.querySelector('.js-edit-cancel').addEventListener('click', (e) => {
          e.stopPropagation();
          ui.editingDeckId = null;
          renderLibraryDrawer();
        });
        item.querySelector('.js-edit-save').addEventListener('click', (e) => {
          e.stopPropagation();
          commitEdit();
        });
        [nameInput, catInput].forEach((inp) => {
          inp.addEventListener('click', (e) => e.stopPropagation());
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') commitEdit();
            if (e.key === 'Escape') {
              e.stopPropagation();
              ui.editingDeckId = null;
              renderLibraryDrawer();
            }
          });
        });
        listEl.appendChild(item);
        setTimeout(() => nameInput.focus(), 0);
        return;
      }

      const hitHint = hitCardIdx >= 0 ? ` · 命中第 ${hitCardIdx + 1} 张` : '';

      item.innerHTML = `
        <div class="deck-item-top">
          <span class="deck-item-title">${richtext.escapeHtml(deck.name || '未命名合集')}</span>
          <span class="deck-item-badge">${richtext.escapeHtml(deck.category || '未分类')}</span>
        </div>
        <div class="deck-item-bottom">
          <span class="deck-item-meta tabular-nums">${deck.cards.length} 张 · ${formatShortDate(deck.updatedAt)}${hitHint}</span>
          <div class="deck-item-actions">
            <button type="button" class="icon-btn" data-dact="edit" title="重命名 / 改分类" aria-label="编辑合集">
              <svg class="icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
            </button>
            <button type="button" class="icon-btn" data-dact="md" title="导出 Markdown 笔记" aria-label="导出 Markdown">
              <svg class="icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
            </button>
            <button type="button" class="icon-btn" data-dact="dup" title="复制合集" aria-label="复制合集">
              <svg class="icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
            </button>
            <button type="button" class="icon-btn is-danger" data-dact="del" title="删除合集" aria-label="删除合集">
              <svg class="icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path></svg>
            </button>
          </div>
        </div>
      `;

      item.addEventListener('click', async (e) => {
        const actBtn = e.target.closest('button[data-dact]');
        if (actBtn) {
          e.stopPropagation();
          const act = actBtn.dataset.dact;
          if (act === 'edit') {
            ui.editingDeckId = deck.id;
            renderLibraryDrawer();
          } else if (act === 'md') {
            exportDeckMarkdownFile(deck);
          } else if (act === 'dup') {
            const copy = storage.normalizeDeck({
              ...JSON.parse(JSON.stringify(deck)),
              id: `deck_${Date.now()}`,
              name: `${deck.name} 副本`,
              createdAt: Date.now(),
              updatedAt: Date.now()
            }, library.decks.length);
            library.decks.unshift(copy);
            library.activeDeckId = copy.id;
            saveAll(true);
            await activateDeck(copy);
            renderLibraryDrawer();
            showToast(`已复制合集「${copy.name}」`);
          } else if (act === 'del') {
            if (library.decks.length <= 1) {
              showToast('至少保留 1 个合集');
              return;
            }
            openConfirm(
              `删除合集「${deck.name}」？`,
              `该合集内的 ${deck.cards.length} 张卡片将被移除，删除后无法恢复。`,
              '确认删除',
              async () => {
                const candidateBgIds = [
                  deck.config && deck.config.bgImage && deck.config.bgImage.id,
                  ...deck.cards.map((c) => c.bgImageId)
                ].filter(Boolean);
                library.decks = library.decks.filter((d) => d.id !== deck.id);
                candidateBgIds.forEach(cleanupUnreferencedImage);
                if (library.activeDeckId === deck.id) {
                  library.activeDeckId = library.decks[0].id;
                  await activateDeck(library.decks[0]);
                }
                saveAll(true);
                renderLibraryDrawer();
                showToast('已删除合集');
              }
            );
          }
          return;
        }

        library.activeDeckId = deck.id;
        if (hitCardIdx >= 0) deck.currentIndex = hitCardIdx;
        saveAll(true);
        await activateDeck(deck);
        closeLibraryDrawer();
      });

      listEl.appendChild(item);
    });
  }

  async function activateDeck(deck) {
    await preloadDeckImages(deck);
    buildFontControls();
    syncControlsUI();
    scheduleRender();
  }

  function openLibraryDrawer() {
    renderLibraryDrawer();
    document.getElementById('libraryOverlay').classList.remove('is-hidden');
  }

  function closeLibraryDrawer() {
    ui.editingDeckId = null;
    document.getElementById('libraryOverlay').classList.add('is-hidden');
  }

  /* ===== 套卡抽屉 ===== */
  function renderDrawerList() {
    const deck = getActiveDeck();
    const list = document.getElementById('drawerCardList');
    document.getElementById('drawerCount').textContent = `${deck.cards.length} 张`;
    list.innerHTML = '';

    deck.cards.forEach((card, idx) => {
      const isCurrent = idx === deck.currentIndex;
      const item = document.createElement('div');
      item.className = `drawer-card${isCurrent ? ' is-current' : ''}`;
      const num = String(idx + 1).padStart(2, '0');
      const parsed = richtext.getCardParagraphTokens(card);
      const rawSnippet = parsed.plainText.replace(/\s+/g, ' ');
      const snippet = rawSnippet.slice(0, 42) || (card.type === 'cover' ? '封面副标题（可选）' : '空白卡片');
      const suffix = rawSnippet.length > 42 ? '…' : '';
      const typePill = card.type === 'cover' ? '<span class="card-type-pill">封面</span>' : '';
      const overridePills = renderCardOverridePills(card, deck.config);

      item.innerHTML = `
        <div class="drawer-card-main">
          <div class="drawer-card-top">
            <span class="drawer-card-num tabular-nums">${num}</span>
            ${typePill}
            <span class="drawer-card-tag">${richtext.escapeHtml(card.tag || '无眉题')}</span>
            ${overridePills}
          </div>
          <p class="drawer-card-snippet">${richtext.escapeHtml(snippet)}${suffix}</p>
        </div>
        <div class="drawer-card-moves">
          <button type="button" class="icon-btn" data-move="up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="上移">
            <svg class="icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"></polyline></svg>
          </button>
          <button type="button" class="icon-btn" data-move="down" data-idx="${idx}" ${idx === deck.cards.length - 1 ? 'disabled' : ''} aria-label="下移">
            <svg class="icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </button>
        </div>
      `;

      item.addEventListener('click', (e) => {
        const moveBtn = e.target.closest('button[data-move]');
        if (moveBtn) {
          e.stopPropagation();
          const dir = moveBtn.dataset.move;
          const from = Number(moveBtn.dataset.idx);
          const to = dir === 'up' ? from - 1 : from + 1;
          if (to >= 0 && to < deck.cards.length) {
            const moved = deck.cards.splice(from, 1)[0];
            deck.cards.splice(to, 0, moved);
            if (deck.currentIndex === from) deck.currentIndex = to;
            else if (deck.currentIndex === to) deck.currentIndex = from;
            saveAll();
            syncControlsUI();
            renderDrawerList();
            scheduleRender();
          }
          return;
        }
        deck.currentIndex = idx;
        const wrap = document.getElementById('stageWrap');
        if (wrap) wrap.scrollTop = 0;
        saveAll();
        syncControlsUI();
        renderDrawerList();
        ensureImageLoaded(renderer.getEffectiveBgImageId(getCurrentCard(), deck.config)).then(() => {
          syncBgControlsUI();
          scheduleRender();
        });
        closeDrawer();
      });

      list.appendChild(item);
    });
  }

  function openDrawer() {
    renderDrawerList();
    const ov = document.getElementById('drawerOverlay');
    ov.classList.add('is-open');
    ov.setAttribute('aria-hidden', 'false');
  }

  function closeDrawer() {
    const ov = document.getElementById('drawerOverlay');
    ov.classList.remove('is-open');
    ov.setAttribute('aria-hidden', 'true');
  }

  /* ===== 批量拆卡与 CSV 导入弹窗 ===== */
  function refreshImportPreview() {
    if (ui.importMode === 'text') {
      const raw = document.getElementById('importLongText').value;
      ui.importPreviewCards = importer.splitLongTextToCards(raw, {
        mode: ui.splitRule,
        targetLen: ui.splitLen,
        autoTag: ui.autoTag,
        makeFirstCover: ui.firstCover
      });
    }

    const cards = ui.importPreviewCards;
    document.getElementById('importPreviewCount').textContent = `${cards.length} 张`;
    document.getElementById('btnImportAppend').disabled = cards.length === 0;
    document.getElementById('btnImportNewDeck').disabled = cards.length === 0;

    const listEl = document.getElementById('importPreviewList');
    listEl.innerHTML = '';

    if (cards.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'preset-empty';
      empty.textContent = ui.importMode === 'text'
        ? '在左侧粘贴文字，右侧将实时预览拆分结果'
        : '上传标准 CSV 文件后，右侧将显示预检清单';
      listEl.appendChild(empty);
      return;
    }

    cards.forEach((c, idx) => {
      const row = document.createElement('div');
      row.className = 'preview-row-card';
      const num = String(idx + 1).padStart(2, '0');
      const badge = c.type === 'cover' ? '<span class="card-type-pill">封面</span>' : '';
      const charCount = (c.text || '').replace(/\s/g, '').length;
      row.innerHTML = `
        <div class="preview-row-top">
          <div class="preview-row-title">
            <span class="drawer-card-num tabular-nums">${num}</span>
            ${badge}
            <span class="drawer-card-tag">${richtext.escapeHtml(c.tag || '无眉题')}</span>
          </div>
          <span class="field-meta tabular-nums">${charCount} 字</span>
        </div>
        <p class="preview-row-text">${richtext.escapeHtml(c.text || '（无正文）')}</p>
      `;
      listEl.appendChild(row);
    });
  }

  function openImportModal() {
    document.getElementById('importModalOverlay').classList.remove('is-hidden');
    refreshImportPreview();
  }

  function closeImportModal() {
    document.getElementById('importModalOverlay').classList.add('is-hidden');
  }

  async function commitImport(asNewDeck) {
    const cards = ui.importPreviewCards;
    if (!cards || cards.length === 0) return;

    const clonedCards = cards.map((c, idx) => storage.normalizeCard({ ...c, id: `imp_${Date.now()}_${idx}` }, idx));
    if (asNewDeck) {
      const curDeck = getActiveDeck();
      const suggestedName = (clonedCards[0].tag && clonedCards[0].tag.trim()) || `批量导入合集 ${library.decks.length + 1}`;
      const newDeck = createDeck({
        name: suggestedName.slice(0, 24),
        category: curDeck.category || '读书',
        hashtags: curDeck.hashtags || '#静阅摘录 #每日笔记',
        cards: clonedCards,
        config: storage.normalizeConfig(JSON.parse(JSON.stringify(curDeck.config)))
      });
      library.decks.unshift(newDeck);
      library.activeDeckId = newDeck.id;
      saveAll(true);
      await activateDeck(newDeck);
      showToast(`已新建合集「${newDeck.name}」（共 ${clonedCards.length} 张）`);
    } else {
      const deck = getActiveDeck();
      const firstAddedIdx = deck.cards.length;
      deck.cards.push(...clonedCards);
      deck.currentIndex = firstAddedIdx;
      saveAll(true);
      syncControlsUI();
      scheduleRender();
      showToast(`已追加 ${clonedCards.length} 张卡片到当前合集`);
    }

    document.getElementById('importLongText').value = '';
    ui.importPreviewCards = [];
    document.getElementById('csvFileStatus').textContent = '点击或拖拽上传 CSV 文件';
    closeImportModal();
  }

  /* ===== 配文弹窗 ===== */
  function openCopyModal() {
    const deck = getActiveDeck();
    const copy = importer.generateSocialCopy(deck, richtext);
    const textarea = document.getElementById('socialCopyTextarea');
    textarea.value = copy;
    document.getElementById('copyModalOverlay').classList.remove('is-hidden');
  }

  function closeCopyModal() {
    document.getElementById('copyModalOverlay').classList.add('is-hidden');
  }

  /* ===== 导出 PNG / ZIP / Markdown / 备份 ===== */
  function sanitizeFileName(str) {
    return (str || '卡片').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 24);
  }

  function canvasToPngBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('生成 PNG 失败'));
      }, 'image/png');
    });
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function exportCurrentCard() {
    try {
      const deck = getActiveDeck();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await ensureImageLoaded(renderer.getEffectiveBgImageId(getCurrentCard(), deck.config));
      const off = document.createElement('canvas');
      renderer.renderCardToCanvas(off, getRenderState(), deck.currentIndex, deck.config.exportScale, false);
      const blob = await canvasToPngBlob(off);
      const card = getCurrentCard();
      const num = String(deck.currentIndex + 1).padStart(2, '0');
      const prefix = sanitizeFileName(deck.name);
      const suffix = card.tag ? `_${sanitizeFileName(card.tag)}` : '';
      const fname = `${prefix}_${num}${suffix}.png`;
      triggerDownload(blob, fname);
      showToast(`已导出 ${fname}`);
    } catch (err) {
      console.error(err);
      showToast('导出失败，请重试');
    }
  }

  async function copyCurrentCardImage() {
    try {
      const deck = getActiveDeck();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await ensureImageLoaded(renderer.getEffectiveBgImageId(getCurrentCard(), deck.config));
      const off = document.createElement('canvas');
      renderer.renderCardToCanvas(off, getRenderState(), deck.currentIndex, deck.config.exportScale, false);
      const blob = await canvasToPngBlob(off);
      if (navigator.clipboard && global.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('已复制高清图片，可直接粘贴');
      } else {
        showToast('当前离线环境不支持复制图片，请点击导出 PNG');
      }
    } catch (err) {
      console.error(err);
      showToast('当前环境剪贴板受限，请直接导出 PNG');
    }
  }

  async function exportAllCardsAsZip() {
    try {
      const deck = getActiveDeck();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await preloadDeckImages(deck);
      const total = deck.cards.length;
      const off = document.createElement('canvas');
      const renderState = getRenderState();
      const files = [];
      const prefix = sanitizeFileName(deck.name);

      showToast(`正在渲染并打包 ${total} 张卡片…`, { duration: 1800 });
      for (let i = 0; i < total; i++) {
        renderer.renderCardToCanvas(off, renderState, i, deck.config.exportScale, false);
        const blob = await canvasToPngBlob(off);
        const buf = await blob.arrayBuffer();
        const num = String(i + 1).padStart(2, '0');
        const tagPart = deck.cards[i].tag ? `_${sanitizeFileName(deck.cards[i].tag)}` : '';
        const typePart = deck.cards[i].type === 'cover' ? '_封面' : '';
        files.push({
          name: `${num}${typePart}${tagPart}.png`,
          data: new Uint8Array(buf)
        });
      }

      const zipBlob = zip.createZipBlob(files);
      const zipName = `${prefix}_${total}张.zip`;
      triggerDownload(zipBlob, zipName);
      showToast(`已打包下载 ${zipName}`);
    } catch (err) {
      console.error(err);
      showToast('打包导出失败，请重试');
    }
  }

  function exportDeckMarkdownFile(deck) {
    const target = deck || getActiveDeck();
    const md = importer.generateDeckMarkdown(target, richtext);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const fname = `${sanitizeFileName(target.name)}.md`;
    triggerDownload(blob, fname);
    showToast(`已导出笔记 ${fname}`);
  }

  async function handleExportBackup() {
    try {
      const ids = storage.collectAllReferencedImageIds(library);
      const images = [];
      for (const id of ids) {
        const item = await storage.exportImageAsDataUrl(id);
        if (item) images.push(item);
      }

      const payload = {
        app: 'jingyue_studio',
        version: 3,
        exportedAt: new Date().toISOString(),
        decks: library.decks,
        activeDeckId: library.activeDeckId,
        presets: library.presets,
        images
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const dateTag = new Date().toISOString().slice(0, 10);
      triggerDownload(blob, `静阅卡片工坊备份_${dateTag}.json`);
      showToast('已导出整库备份');
    } catch (err) {
      console.error(err);
      showToast('导出备份失败');
    }
  }

  async function handleImportBackup(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed.images)) {
        for (const item of parsed.images) {
          await storage.restoreImageFromDataUrl(item);
        }
      }

      if (parsed.version === 3 && Array.isArray(parsed.decks) && parsed.decks.length > 0) {
        library.decks = parsed.decks.map(storage.normalizeDeck);
        library.activeDeckId = library.decks.some((d) => d.id === parsed.activeDeckId)
          ? parsed.activeDeckId
          : library.decks[0].id;
        library.presets = Array.isArray(parsed.presets) ? parsed.presets.map(storage.normalizePreset) : [];
      } else if (Array.isArray(parsed.cards) && parsed.cards.length > 0) {
        // 兼容 v2 单合集备份导入为新合集
        const importedDeck = createDeck({
          name: `导入合集 ${library.decks.length + 1}`,
          category: '读书',
          cards: parsed.cards.map(storage.normalizeCard),
          config: storage.normalizeConfig(parsed.config)
        });
        library.decks.unshift(importedDeck);
        library.activeDeckId = importedDeck.id;
      } else {
        showToast('备份文件格式无效');
        return;
      }

      saveAll(true);
      renderPresetsList();
      await activateDeck(getActiveDeck());
      renderLibraryDrawer();
      showToast(`已导入备份（共 ${library.decks.length} 套合集）`);
    } catch (err) {
      console.error(err);
      showToast('导入失败，请检查 JSON 文件');
    }
  }

  async function handleBgImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('请选择 JPG、PNG 或 WebP 格式图片');
      return;
    }
    try {
      const deck = getActiveDeck();
      const { id, persisted } = await storage.saveImageAsset(file);
      const oldId = getBgSlotTargetId();

      if (ui.bgScopeUI === 'card') getCurrentCard().bgImageId = id;
      else deck.config.bgImage.id = id;

      if (oldId && oldId !== id) cleanupUnreferencedImage(oldId);

      saveAll();
      syncBgControlsUI();
      scheduleRender();
      openBgPopover();
      if (persisted) {
        showToast(ui.bgScopeUI === 'card' ? '已为当前卡片设置背景图' : '已为当前合集设置背景图');
      } else {
        showToast('背景图已应用（建议导出备份保留）', { duration: 3200 });
      }
    } catch (err) {
      console.error(err);
      showToast('图片读取失败，请更换其他图片');
    }
  }

  function handleRemoveBgImage() {
    const deck = getActiveDeck();
    const oldId = getBgSlotTargetId();
    if (!oldId) return;

    if (ui.bgScopeUI === 'card') getCurrentCard().bgImageId = null;
    else deck.config.bgImage.id = null;

    cleanupUnreferencedImage(oldId);
    saveAll();
    syncBgControlsUI();
    scheduleRender();
    const stillHasEff = Boolean(renderer.getEffectiveBgImageId(getCurrentCard(), deck.config));
    if (!stillHasEff) closeBgPopover();
    showToast(ui.bgScopeUI === 'card' ? '已清除当前卡独立背景' : '已清除合集背景图');
  }

  /* ===== 底部浮层（卡片跳转菜单 & 背景图面板） ===== */
  function renderPageJumpList() {
    const deck = getActiveDeck();
    const listEl = document.getElementById('pageJumpList');
    const metaEl = document.getElementById('pageJumpPopoverMeta');
    if (!listEl) return;
    if (metaEl) metaEl.textContent = `共 ${deck.cards.length} 张`;
    listEl.innerHTML = '';

    deck.cards.forEach((card, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isCurrent = idx === deck.currentIndex;
      btn.className = `jump-row${isCurrent ? ' is-current' : ''}`;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');

      const num = String(idx + 1).padStart(2, '0');
      const parsed = richtext.getCardParagraphTokens(card);
      const rawText = (card.tag && card.tag.trim()) || parsed.plainText.replace(/\s+/g, ' ') || '空白卡片';
      const label = rawText.slice(0, 26) + (rawText.length > 26 ? '…' : '');
      const coverPill = card.type === 'cover' ? '<span class="card-type-pill">封面</span>' : '';
      const overridePills = renderCardOverridePills(card, deck.config);

      btn.innerHTML = `
        <span class="jump-row-num tabular-nums">${num}</span>
        ${coverPill}
        <span class="jump-row-text">${richtext.escapeHtml(label)}</span>
        ${overridePills}
      `;
      btn.addEventListener('click', () => {
        switchCard(idx);
        closePageJumpPopover();
      });
      listEl.appendChild(btn);
      if (isCurrent) {
        requestAnimationFrame(() => btn.scrollIntoView({ block: 'nearest' }));
      }
    });
  }

  function openPageJumpPopover() {
    closeBgPopover();
    const pop = document.getElementById('pageJumpPopover');
    const caret = document.getElementById('btnTogglePageMenu');
    renderPageJumpList();
    pop.classList.remove('is-hidden');
    if (caret) caret.setAttribute('aria-expanded', 'true');
  }

  function closePageJumpPopover() {
    const pop = document.getElementById('pageJumpPopover');
    const caret = document.getElementById('btnTogglePageMenu');
    if (pop) pop.classList.add('is-hidden');
    if (caret) caret.setAttribute('aria-expanded', 'false');
  }

  function openBgPopover() {
    closePageJumpPopover();
    syncBgControlsUI();
    document.getElementById('bgPopover').classList.remove('is-hidden');
    const btn = document.getElementById('btnBgCircle');
    if (btn) btn.classList.add('is-open');
  }

  function closeBgPopover() {
    const pop = document.getElementById('bgPopover');
    if (pop) pop.classList.add('is-hidden');
    const btn = document.getElementById('btnBgCircle');
    if (btn) btn.classList.remove('is-open');
  }

  function closeDockPopovers() {
    closePageJumpPopover();
    closeBgPopover();
  }

  /* ===== 左侧编辑栏宽度拖拽 ===== */
  const SIDEBAR_WIDTH_KEY = 'jingyue_sidebar_width';
  const DEFAULT_SIDEBAR_WIDTH = 310;

  function applySidebarWidth(width) {
    const maxW = Math.min(560, Math.max(280, window.innerWidth - 520));
    const clamped = Math.max(240, Math.min(maxW, Math.round(width)));
    document.documentElement.style.setProperty('--sidebar-width', `${clamped}px`);
    return clamped;
  }

  function initSidebarResizer() {
    const resizer = document.getElementById('sidebarResizer');
    const sidebar = document.querySelector('.studio-sidebar');
    if (!resizer || !sidebar) return;

    try {
      const saved = parseInt(global.localStorage.getItem(SIDEBAR_WIDTH_KEY), 10);
      if (Number.isFinite(saved) && saved >= 240) {
        applySidebarWidth(saved);
      }
    } catch (_err) {}

    let dragging = false;
    let startX = 0;
    let startW = 0;

    resizer.addEventListener('pointerdown', (e) => {
      if (window.innerWidth < 1024) return;
      dragging = true;
      startX = e.clientX;
      startW = sidebar.getBoundingClientRect().width;
      resizer.classList.add('is-dragging');
      document.body.classList.add('is-resizing-sidebar');
      resizer.setPointerCapture(e.pointerId);
      e.preventDefault();
    });

    resizer.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const next = startW + (e.clientX - startX);
      applySidebarWidth(next);
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      resizer.classList.remove('is-dragging');
      document.body.classList.remove('is-resizing-sidebar');
      if (e && resizer.hasPointerCapture(e.pointerId)) {
        resizer.releasePointerCapture(e.pointerId);
      }
      const finalW = Math.round(sidebar.getBoundingClientRect().width);
      try {
        global.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(finalW));
      } catch (_err) {}
      syncStageScrollMode();
    };

    resizer.addEventListener('pointerup', endDrag);
    resizer.addEventListener('pointercancel', endDrag);

    resizer.addEventListener('dblclick', () => {
      const w = applySidebarWidth(DEFAULT_SIDEBAR_WIDTH);
      try {
        global.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(w));
      } catch (_err) {}
      syncStageScrollMode();
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth >= 1024) {
        const cur = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width'), 10);
        if (Number.isFinite(cur) && cur > 0) {
          applySidebarWidth(cur);
        }
      }
      syncStageScrollMode();
    });
  }

  /* ===== 画布 8 向自由拖拽调整尺寸（默认仅改当前卡） ===== */
  function initCanvasResizeHandles() {
    const frame = document.getElementById('canvasResizeFrame');
    const wrap = document.getElementById('stageWrap');
    if (!frame || !wrap || !previewCanvas) return;

    const roundEven = (v) => Math.round(v / 2) * 2;
    const clampDim = (v, min, max) => Math.max(min, Math.min(max, roundEven(v)));

    frame.querySelectorAll('.resize-handle').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        e.stopPropagation();

        const edge = handle.dataset.edge || '';
        const card = getCurrentCard();
        const deck = getActiveDeck();
        if (!card || !deck) return;

        const effCfg = getEffectiveCardConfig(card, deck.config);
        const startDims = getCanvasDimensions(effCfg);
        const startRatio = card.ratio;
        const startCustomRatio = card.customRatio ? { ...card.customRatio } : null;
        const rect = previewCanvas.getBoundingClientRect();
        const displayScale = Math.max(0.05, rect.width / Math.max(1, startDims.w));
        const isTallAtStart = wrap.classList.contains('is-tall-scroll');
        const hMult = 2;
        const vMult = isTallAtStart ? 1 : 2;
        const startX = e.clientX;
        const startY = e.clientY;
        const pointerId = e.pointerId;
        let finished = false;

        frame.classList.add('is-resizing');
        handle.classList.add('is-active');
        try {
          handle.setPointerCapture(pointerId);
        } catch (_err) {}

        updateSizeBadge(startDims.w, startDims.h, getCardSizeLabel(card, deck.config), false);

        const cleanup = () => {
          frame.classList.remove('is-resizing');
          handle.classList.remove('is-active');
          activeResizeCancel = null;
          handle.removeEventListener('pointermove', onMove);
          handle.removeEventListener('pointerup', onUp);
          handle.removeEventListener('pointercancel', onCancel);
          try {
            if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
          } catch (_err) {}
        };

        const cancelResize = () => {
          if (finished) return;
          finished = true;
          card.ratio = startRatio;
          card.customRatio = startCustomRatio;
          cleanup();
          hideSizeBadge(0);
          syncControlsUI({ syncEditor: false });
          scheduleRender();
          showToast('已取消调整尺寸');
        };
        activeResizeCancel = cancelResize;

        const onMove = (ev) => {
          if (ev.pointerId !== pointerId || finished) return;
          const dx = (ev.clientX - startX) / displayScale;
          const dy = (ev.clientY - startY) / displayScale;

          let nextW = startDims.w;
          let nextH = startDims.h;
          if (edge.includes('e')) nextW = startDims.w + dx * hMult;
          else if (edge.includes('w')) nextW = startDims.w - dx * hMult;

          if (edge.includes('s')) nextH = startDims.h + dy * vMult;
          else if (edge.includes('n')) nextH = startDims.h - dy * vMult;

          nextW = clampDim(nextW, CARD_SIZE_LIMITS.minW, CARD_SIZE_LIMITS.maxW);
          nextH = clampDim(nextH, CARD_SIZE_LIMITS.minH, CARD_SIZE_LIMITS.maxH);

          const snapped = matchPresetRatio(nextW, nextH, 0.02);
          if (snapped) {
            if (edge.includes('e') || edge.includes('w')) {
              const sH = clampDim(nextW / snapped.targetRatio, CARD_SIZE_LIMITS.minH, CARD_SIZE_LIMITS.maxH);
              nextH = sH;
              if (Math.abs(sH - nextW / snapped.targetRatio) > 4) {
                nextW = clampDim(sH * snapped.targetRatio, CARD_SIZE_LIMITS.minW, CARD_SIZE_LIMITS.maxW);
              }
            } else {
              const sW = clampDim(nextH * snapped.targetRatio, CARD_SIZE_LIMITS.minW, CARD_SIZE_LIMITS.maxW);
              nextW = sW;
              if (Math.abs(sW - nextH * snapped.targetRatio) > 4) {
                nextH = clampDim(sW / snapped.targetRatio, CARD_SIZE_LIMITS.minH, CARD_SIZE_LIMITS.maxH);
              }
            }

            if (Math.abs(nextW - snapped.w) <= 24 && Math.abs(nextH - snapped.h) <= 24) {
              card.ratio = snapped.key;
              card.customRatio = null;
              nextW = snapped.w;
              nextH = snapped.h;
            } else {
              card.ratio = 'custom';
              card.customRatio = { w: nextW, h: nextH };
            }
            updateSizeBadge(nextW, nextH, snapped.key, true);
          } else {
            card.ratio = 'custom';
            card.customRatio = { w: nextW, h: nextH };
            updateSizeBadge(nextW, nextH, formatCustomRatioLabel(nextW, nextH), false);
          }

          scheduleRender();
        };

        const onUp = (ev) => {
          if (ev.pointerId !== pointerId || finished) return;
          finished = true;
          cleanup();
          hideSizeBadge(550);
          saveAll(true);
          syncControlsUI({ syncEditor: false });
          scheduleRender();
        };

        const onCancel = (ev) => {
          if (ev.pointerId !== pointerId || finished) return;
          cancelResize();
        };

        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onUp);
        handle.addEventListener('pointercancel', onCancel);
      });
    });
  }

  /* ===== 画布左右手势拖动翻页 ===== */
  function initCanvasSwipeGesture() {
    const wrap = document.getElementById('stageWrap');
    if (!wrap || !previewCanvas) return;

    let activeId = null;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let locked = null; // 'x' | 'y' | null
    let lastDx = 0;

    wrap.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const deck = getActiveDeck();
      if (!deck || deck.cards.length <= 1) return;
      if (e.target.closest('.floating-dock') || e.target.closest('.resize-handle')) return;

      activeId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      startTime = Date.now();
      locked = null;
      lastDx = 0;
      previewCanvas.classList.add('is-dragging');
      try {
        wrap.setPointerCapture(e.pointerId);
      } catch (_err) {}
    });

    wrap.addEventListener('pointermove', (e) => {
      if (activeId !== e.pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!locked && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        locked = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
      if (locked === 'y') return;

      if (locked === 'x') {
        lastDx = dx;
        const deck = getActiveDeck();
        const atStart = deck.currentIndex === 0 && dx > 0;
        const atEnd = deck.currentIndex === deck.cards.length - 1 && dx < 0;
        const resistance = (atStart || atEnd) ? 0.08 : 0.18;
        const tx = Math.max(-28, Math.min(28, dx * resistance));
        const op = 1 - Math.min(0.08, Math.abs(dx) / 900);
        previewCanvas.style.transform = `translateX(${tx}px)`;
        previewCanvas.style.opacity = String(op);
      }
    });

    const finishSwipe = (e) => {
      if (activeId !== e.pointerId) return;
      const dx = lastDx;
      const dt = Math.max(1, Date.now() - startTime);
      const isQuickFlick = dt < 260 && Math.abs(dx) > 40;
      const deck = getActiveDeck();

      previewCanvas.classList.remove('is-dragging');
      previewCanvas.style.transform = '';
      previewCanvas.style.opacity = '';
      activeId = null;
      locked = null;
      lastDx = 0;

      try {
        if (wrap.hasPointerCapture(e.pointerId)) wrap.releasePointerCapture(e.pointerId);
      } catch (_err) {}

      if (Math.abs(dx) >= 64 || isQuickFlick) {
        const dir = dx > 0 ? -1 : 1;
        const target = deck.currentIndex + dir;
        if (target >= 0 && target < deck.cards.length) {
          switchCard(target);
          // 轻微克制的切页入场反馈
          previewCanvas.style.transition = 'none';
          previewCanvas.style.transform = `translateX(${dir > 0 ? 10 : -10}px)`;
          previewCanvas.style.opacity = '0.92';
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              previewCanvas.style.transition = '';
              previewCanvas.style.transform = '';
              previewCanvas.style.opacity = '';
            });
          });
        }
      }
    };

    wrap.addEventListener('pointerup', finishSwipe);
    wrap.addEventListener('pointercancel', finishSwipe);
  }

  async function handleCustomFontFile(file) {
    if (!file) return;
    if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) {
      showToast('请选择 .ttf / .otf / .woff / .woff2 字体文件');
      return;
    }
    try {
      const res = await storage.saveCustomFontFile(file);
      const cfg = getActiveDeck().config;
      cfg.customFontName = res.name;
      cfg.customFontFamily = res.family;
      cfg.font = 'custom';
      saveAll();
      buildFontControls();
      syncControlsUI({ syncEditor: false });
      scheduleRender();
      showToast(`已导入本地字体「${res.name}」`);
    } catch (err) {
      console.error(err);
      showToast('字体解析失败，请确认文件未损坏');
    }
  }

  function smartFitFontSize() {
    const deck = getActiveDeck();
    const card = getCurrentCard();
    const best = renderer.computeBestFontSize(getRenderState(), deck.currentIndex);
    card.fontSize = best;
    saveAll();
    syncControlsUI({ syncEditor: false });
    scheduleRender();
    showToast(`已调整当前卡字号至 ${best}px`);
  }

  function applyCurrentRatioToDeck() {
    const deck = getActiveDeck();
    const card = getCurrentCard();
    const eff = getEffectiveCardConfig(card, deck.config);
    const dims = getCanvasDimensions(eff);
    deck.config.ratio = eff.ratio;
    deck.config.customRatio = eff.ratio === 'custom' ? { w: dims.w, h: dims.h } : null;
    deck.cards.forEach((c) => {
      c.ratio = null;
      c.customRatio = null;
    });
    saveAll(true);
    syncControlsUI({ syncEditor: false });
    scheduleRender();
    showToast(`已将当前画幅（${getCardSizeLabel(card, deck.config)}）应用到整套卡片`);
  }

  function applyCurrentFontSizeToDeck() {
    const deck = getActiveDeck();
    const card = getCurrentCard();
    const eff = getEffectiveCardConfig(card, deck.config);
    const size = Math.round(eff.fontSize);
    deck.config.fontSize = size;
    deck.cards.forEach((c) => {
      c.fontSize = null;
    });
    saveAll(true);
    syncControlsUI({ syncEditor: false });
    scheduleRender();
    showToast(`已将当前字号（${size}px）应用到整套卡片`);
  }

  function switchCard(nextIndex) {
    const deck = getActiveDeck();
    if (nextIndex < 0 || nextIndex >= deck.cards.length || nextIndex === deck.currentIndex) return;
    deck.currentIndex = nextIndex;
    const wrap = document.getElementById('stageWrap');
    if (wrap) wrap.scrollTop = 0;
    saveAll();
    syncControlsUI();
    ensureImageLoaded(renderer.getEffectiveBgImageId(getCurrentCard(), deck.config)).then(() => {
      syncBgControlsUI();
      scheduleRender();
    });
  }

  function bindEvents() {
    // 字体下拉选择 & 字/线/底自定义色板开关
    document.getElementById('fontSelect').addEventListener('change', (e) => {
      getActiveDeck().config.font = e.target.value;
      saveAll();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => scheduleRender());
      } else {
        scheduleRender();
      }
    });
    document.getElementById('btnToggleColors').addEventListener('click', (e) => {
      const box = document.getElementById('customColorBox');
      const hidden = box.classList.toggle('is-hidden');
      e.currentTarget.setAttribute('aria-expanded', hidden ? 'false' : 'true');
    });

    // 卡片类型切换（正文卡 / 封面卡）
    document.querySelectorAll('.ctype-opt').forEach((el) => {
      el.addEventListener('click', () => {
        const card = getCurrentCard();
        card.type = el.dataset.ctype === 'cover' ? 'cover' : 'body';
        saveAll();
        syncControlsUI({ syncEditor: false });
        scheduleRender();
      });
    });

    // 富文本格式按钮（preventDefault 保选区）
    ['btnFmtUnderline', 'btnFmtBold', 'btnFmtClear'].forEach((id) => {
      document.getElementById(id).addEventListener('mousedown', (e) => e.preventDefault());
    });
    document.getElementById('btnFmtUnderline').addEventListener('click', () => richEditorCtrl.toggleUnderline());
    document.getElementById('btnFmtBold').addEventListener('click', () => richEditorCtrl.toggleBold());
    document.getElementById('btnFmtClear').addEventListener('click', () => richEditorCtrl.clearFormat());

    // 眉题 & 脚注
    document.getElementById('cardTagInput').addEventListener('input', (e) => {
      getCurrentCard().tag = e.target.value;
      saveAll();
      scheduleRender();
    });
    document.getElementById('footerTextInput').addEventListener('input', (e) => {
      const deck = getActiveDeck();
      const card = getCurrentCard();
      if (card.footerOverrideEnabled) {
        card.footerOverride = e.target.value;
      } else {
        deck.config.globalFooter = e.target.value;
      }
      saveAll();
      scheduleRender();
    });
    document.querySelectorAll('.falign-opt').forEach((el) => {
      el.addEventListener('click', () => {
        getActiveDeck().config.footerAlign = el.dataset.falign;
        saveAll();
        syncControlsUI({ syncEditor: false });
        scheduleRender();
      });
    });

    // 开关
    const bindToggle = (id, fn) => document.getElementById(id).addEventListener('click', fn);
    const toggleTagVisibility = () => {
      getActiveDeck().config.showTag = !getActiveDeck().config.showTag;
      saveAll();
      syncControlsUI({ syncEditor: false });
      scheduleRender();
    };
    bindToggle('toggleTag', toggleTagVisibility);
    bindToggle('toggleCoverCategoryTag', toggleTagVisibility);
    bindToggle('toggleIndex', () => {
      getActiveDeck().config.showIndex = !getActiveDeck().config.showIndex;
      saveAll();
      syncControlsUI({ syncEditor: false });
      scheduleRender();
    });
    bindToggle('toggleFooterOverride', () => {
      const deck = getActiveDeck();
      const card = getCurrentCard();
      card.footerOverrideEnabled = !card.footerOverrideEnabled;
      if (card.footerOverrideEnabled && !card.footerOverride) {
        card.footerOverride = deck.config.globalFooter || '';
      }
      saveAll();
      syncControlsUI({ syncEditor: false });
      scheduleRender();
    });
    bindToggle('toggleIndent', () => {
      getActiveDeck().config.indent = !getActiveDeck().config.indent;
      saveAll();
      syncControlsUI({ syncEditor: false });
      scheduleRender();
    });
    bindToggle('toggleTexture', () => {
      getActiveDeck().config.textureOn = !getActiveDeck().config.textureOn;
      saveAll();
      syncControlsUI({ syncEditor: false });
      scheduleRender();
    });
    bindToggle('toggleBgContainBlur', () => {
      getActiveDeck().config.bgImage.containBlurBackdrop = !getActiveDeck().config.bgImage.containBlurBackdrop;
      saveAll();
      syncBgControlsUI();
      scheduleRender();
    });

    // 排版滑块
    const bindSlider = (id, key, isFloat = false) => {
      document.getElementById(id).addEventListener('input', (e) => {
        getActiveDeck().config[key] = isFloat ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
        syncControlsUI({ syncEditor: false });
        saveAll();
        scheduleRender();
      });
    };
    document.getElementById('sliderFontSize').addEventListener('input', (e) => {
      getCurrentCard().fontSize = parseInt(e.target.value, 10);
      syncControlsUI({ syncEditor: false });
      saveAll();
      scheduleRender();
    });
    document.getElementById('btnApplyFontSizeAll').addEventListener('click', applyCurrentFontSizeToDeck);
    bindSlider('sliderLineHeight', 'lineHeight', true);
    bindSlider('sliderLetterSpacing', 'letterSpacing', true);
    bindSlider('sliderParaSpacing', 'paraSpacing');
    bindSlider('sliderPadding', 'padding');
    bindSlider('sliderTextureStrength', 'textureStrength');

    document.querySelectorAll('.weight-opt').forEach((el) => {
      el.addEventListener('click', () => {
        getActiveDeck().config.weight = Number(el.dataset.weight);
        saveAll();
        syncControlsUI({ syncEditor: false });
        scheduleRender();
      });
    });
    document.querySelectorAll('.align-opt').forEach((el) => {
      el.addEventListener('click', () => {
        getActiveDeck().config.align = el.dataset.align;
        saveAll();
        syncControlsUI({ syncEditor: false });
        scheduleRender();
      });
    });
    document.querySelectorAll('.valign-opt').forEach((el) => {
      el.addEventListener('click', () => {
        getActiveDeck().config.valign = el.dataset.valign;
        saveAll();
        syncControlsUI({ syncEditor: false });
        scheduleRender();
      });
    });
    document.querySelectorAll('.decor-opt').forEach((el) => {
      el.addEventListener('click', () => {
        getActiveDeck().config.decor = el.dataset.decor;
        saveAll();
        syncControlsUI({ syncEditor: false });
        scheduleRender();
      });
    });
    document.querySelectorAll('.scale-opt').forEach((el) => {
      el.addEventListener('click', () => {
        getActiveDeck().config.exportScale = parseFloat(el.dataset.scale);
        saveAll();
        syncControlsUI({ syncEditor: false });
      });
    });
    document.querySelectorAll('.pill-ratio').forEach((el) => {
      el.addEventListener('click', () => {
        const deck = getActiveDeck();
        const card = getCurrentCard();
        const target = el.dataset.ratio;
        if (target === 'custom') {
          const fallback = card.customRatio || deck.config.customRatio;
          if (!fallback) return;
          card.ratio = 'custom';
          card.customRatio = { w: fallback.w, h: fallback.h };
        } else {
          card.ratio = target;
          card.customRatio = null;
        }
        saveAll();
        syncControlsUI({ syncEditor: false });
        scheduleRender();
      });
    });
    document.getElementById('btnApplyRatioAll').addEventListener('click', applyCurrentRatioToDeck);

    // 我的风格模板（紧凑下拉 + 存/删；若存在单卡覆盖则弹窗询问）
    const applyPresetToDeck = async (preset, overwriteCardOverrides) => {
      const deck = getActiveDeck();
      const prevBgId = deck.config.bgImage && deck.config.bgImage.id;
      deck.config = storage.normalizeConfig(JSON.parse(JSON.stringify(preset.config)));
      if (overwriteCardOverrides) {
        deck.cards.forEach((c) => {
          c.ratio = null;
          c.customRatio = null;
          c.fontSize = null;
        });
      }
      cleanupUnreferencedImage(prevBgId);
      if (deck.config.bgImage && deck.config.bgImage.id) {
        await ensureImageLoaded(deck.config.bgImage.id);
      }
      appliedPresetId = preset.id;
      saveAll(true);
      buildFontControls();
      syncControlsUI({ syncEditor: false });
      scheduleRender();
      showToast(overwriteCardOverrides
        ? `已套用模板「${preset.name}」并覆盖全部卡片`
        : `已套用模板「${preset.name}」（保留单独调整）`);
    };

    document.getElementById('presetSelect').addEventListener('change', async (e) => {
      const select = e.target;
      const id = select.value;
      document.getElementById('btnDeleteSelectedPreset').classList.toggle('is-hidden', !id);
      if (!id) {
        appliedPresetId = '';
        return;
      }
      const preset = (library.presets || []).find((p) => p.id === id);
      if (!preset) return;
      const deck = getActiveDeck();
      const overrideCount = deck.cards.filter(hasCardCustomOverrides).length;
      if (overrideCount > 0) {
        openConfirm(
          '套用风格模板',
          `当前合集中有 ${overrideCount} 张卡片单独调整过画幅或字号，是否用模板「${preset.name}」覆盖它们？`,
          '覆盖全部',
          () => { applyPresetToDeck(preset, true); },
          {
            okVariant: 'primary',
            altLabel: '保留单独调整',
            onAlt: () => { applyPresetToDeck(preset, false); },
            onCancel: () => {
              select.value = appliedPresetId;
              document.getElementById('btnDeleteSelectedPreset').classList.toggle('is-hidden', !select.value);
            }
          }
        );
        return;
      }
      await applyPresetToDeck(preset, false);
    });

    document.getElementById('btnDeleteSelectedPreset').addEventListener('click', () => {
      const select = document.getElementById('presetSelect');
      const id = select.value;
      const preset = (library.presets || []).find((p) => p.id === id);
      if (!preset) return;
      const oldBgId = preset.config.bgImage && preset.config.bgImage.id;
      library.presets = library.presets.filter((p) => p.id !== id);
      if (appliedPresetId === id) appliedPresetId = '';
      cleanupUnreferencedImage(oldBgId);
      saveAll(true);
      renderPresetsList();
      showToast(`已删除模板「${preset.name}」`);
    });

    document.getElementById('btnToggleSavePreset').addEventListener('click', () => {
      const form = document.getElementById('savePresetForm');
      form.classList.toggle('is-hidden');
      if (!form.classList.contains('is-hidden')) {
        const input = document.getElementById('presetNameInput');
        input.value = '';
        input.focus();
      }
    });
    const saveCurrentAsPreset = () => {
      const input = document.getElementById('presetNameInput');
      const name = input.value.trim() || `我的模板 ${library.presets.length + 1}`;
      const preset = storage.normalizePreset({
        id: `preset_${Date.now()}`,
        name,
        createdAt: Date.now(),
        config: JSON.parse(JSON.stringify(getActiveDeck().config))
      }, library.presets.length);
      library.presets.unshift(preset);
      saveAll(true);
      renderPresetsList();
      document.getElementById('presetSelect').value = preset.id;
      appliedPresetId = preset.id;
      document.getElementById('btnDeleteSelectedPreset').classList.remove('is-hidden');
      document.getElementById('savePresetForm').classList.add('is-hidden');
      showToast(`已保存模板「${name}」`);
    };
    document.getElementById('btnConfirmSavePreset').addEventListener('click', saveCurrentAsPreset);
    document.getElementById('presetNameInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveCurrentAsPreset();
    });

    // 自定义字体
    document.getElementById('btnImportFont').addEventListener('click', () => {
      document.getElementById('customFontInput').click();
    });
    document.getElementById('customFontInput').addEventListener('change', (e) => {
      handleCustomFontFile(e.target.files && e.target.files[0]);
      e.target.value = '';
    });
    document.getElementById('btnRemoveCustomFont').addEventListener('click', async () => {
      await storage.deleteCustomFont();
      library.decks.forEach((d) => {
        d.config.customFontName = '';
        d.config.customFontFamily = '';
        if (d.config.font === 'custom') d.config.font = 'serif';
      });
      saveAll(true);
      buildFontControls();
      syncControlsUI({ syncEditor: false });
      scheduleRender();
      showToast('已移除自定义字体');
    });

    // 背景图圆形 + 按钮、拖拽上传与浮层面板
    const bgCircle = document.getElementById('btnBgCircle');
    const bgPopDrop = document.getElementById('bgPopoverDrop');
    const bgInput = document.getElementById('bgImageInput');

    const bindBgDropTarget = (el) => {
      if (!el) return;
      el.addEventListener('dragover', (e) => {
        e.preventDefault();
        el.classList.add('is-dragover');
      });
      el.addEventListener('dragleave', () => el.classList.remove('is-dragover'));
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        el.classList.remove('is-dragover');
        handleBgImageFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
      });
    };

    bindBgDropTarget(bgCircle);
    bindBgDropTarget(bgPopDrop);

    bgCircle.addEventListener('click', () => {
      const deck = getActiveDeck();
      const effId = renderer.getEffectiveBgImageId(getCurrentCard(), deck.config);
      if (!effId) {
        // 无背景图时：点加号直接弹出系统选文件窗口
        bgInput.click();
        return;
      }
      const pop = document.getElementById('bgPopover');
      if (pop.classList.contains('is-hidden')) openBgPopover();
      else closeBgPopover();
    });

    bgPopDrop.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      bgInput.click();
    });
    bgPopDrop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        bgInput.click();
      }
    });
    bgInput.addEventListener('change', (e) => {
      handleBgImageFile(e.target.files && e.target.files[0]);
      e.target.value = '';
    });
    document.getElementById('btnReplaceBg').addEventListener('click', (e) => {
      e.stopPropagation();
      bgInput.click();
    });
    document.getElementById('btnRemoveBg').addEventListener('click', (e) => {
      e.stopPropagation();
      handleRemoveBgImage();
    });

    document.querySelectorAll('.bgscope-opt').forEach((el) => {
      el.addEventListener('click', () => {
        ui.bgScopeUI = el.dataset.scope;
        syncBgControlsUI();
      });
    });
    document.querySelectorAll('.bgfit-opt').forEach((el) => {
      el.addEventListener('click', () => {
        getActiveDeck().config.bgImage.fit = el.dataset.fit;
        saveAll();
        syncBgControlsUI();
        scheduleRender();
      });
    });
    document.getElementById('btnMatchImageRatio').addEventListener('click', () => {
      const deck = getActiveDeck();
      const card = getCurrentCard();
      const effId = renderer.getEffectiveBgImageId(card, deck.config);
      const entry = effId ? storage.getCachedImage(effId) : null;
      if (!entry) {
        showToast('请先上传背景图');
        return;
      }
      const matched = computeMatchedDimensions(entry.w, entry.h);
      card.ratio = 'custom';
      card.customRatio = matched;
      saveAll();
      syncControlsUI({ syncEditor: false });
      scheduleRender();
      showToast(`已将当前卡匹配为原图比例 (${matched.w}×${matched.h})`);
    });
    document.getElementById('sliderBgScale').addEventListener('input', (e) => {
      getActiveDeck().config.bgImage.scale = parseInt(e.target.value, 10) / 100;
      saveAll();
      syncBgControlsUI();
      scheduleRender();
    });
    document.getElementById('sliderBgPosX').addEventListener('input', (e) => {
      getActiveDeck().config.bgImage.posX = parseInt(e.target.value, 10);
      saveAll();
      syncBgControlsUI();
      scheduleRender();
    });
    document.getElementById('sliderBgPosY').addEventListener('input', (e) => {
      getActiveDeck().config.bgImage.posY = parseInt(e.target.value, 10);
      saveAll();
      syncBgControlsUI();
      scheduleRender();
    });
    document.getElementById('sliderBgOverlay').addEventListener('input', (e) => {
      getActiveDeck().config.bgImage.overlayOpacity = parseInt(e.target.value, 10);
      saveAll();
      syncBgControlsUI();
      scheduleRender();
    });
    document.getElementById('colorBgOverlay').addEventListener('input', (e) => {
      getActiveDeck().config.bgImage.overlayColor = e.target.value;
      saveAll();
      scheduleRender();
    });
    document.querySelectorAll('.overlay-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bg = getActiveDeck().config.bgImage;
        bg.overlayColor = btn.dataset.ocolor;
        if (bg.overlayOpacity === 0) bg.overlayOpacity = 32;
        saveAll();
        syncBgControlsUI();
        scheduleRender();
      });
    });
    document.getElementById('sliderBgBlur').addEventListener('input', (e) => {
      getActiveDeck().config.bgImage.blur = parseInt(e.target.value, 10);
      saveAll();
      syncBgControlsUI();
      scheduleRender();
    });

    // 文字颜色快捷预设 + 自由拾色器
    document.querySelectorAll('.ink-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cfg = getActiveDeck().config;
        const cur = renderer.getActiveColors(cfg);
        cfg.customColors = {
          ...cur,
          text: btn.dataset.text,
          accent: btn.dataset.accent
        };
        saveAll();
        syncControlsUI({ syncEditor: false });
        scheduleRender();
      });
    });

    const bindColor = (id, key) => {
      document.getElementById(id).addEventListener('input', (e) => {
        const cfg = getActiveDeck().config;
        const cur = renderer.getActiveColors(cfg);
        cfg.customColors = { ...cur, [key]: e.target.value };
        saveAll();
        if (key === 'text') {
          const norm = String(e.target.value || '').toUpperCase();
          document.querySelectorAll('.ink-preset-btn').forEach((btn) => {
            btn.classList.toggle('is-active', String(btn.dataset.text || '').toUpperCase() === norm);
          });
        }
        scheduleRender();
      });
    };
    bindColor('colorBg', 'bg');
    bindColor('colorText', 'text');
    bindColor('colorAccent', 'accent');
    document.getElementById('btnResetThemeColors').addEventListener('click', () => {
      getActiveDeck().config.customColors = null;
      saveAll();
      syncControlsUI({ syncEditor: false });
      scheduleRender();
      showToast('已重置为方案默认色');
    });

    // 智能适配、翻页、页码输入跳转与向上下拉菜单
    document.getElementById('btnSmartFit').addEventListener('click', smartFitFontSize);
    document.getElementById('btnPillSmartFit').addEventListener('click', smartFitFontSize);
    document.getElementById('btnAutoFitInline').addEventListener('click', smartFitFontSize);
    document.getElementById('btnPrevCard').addEventListener('click', () => switchCard(getActiveDeck().currentIndex - 1));
    document.getElementById('btnNextCard').addEventListener('click', () => switchCard(getActiveDeck().currentIndex + 1));
    document.getElementById('stagePrevHint').addEventListener('click', () => switchCard(getActiveDeck().currentIndex - 1));
    document.getElementById('stageNextHint').addEventListener('click', () => switchCard(getActiveDeck().currentIndex + 1));

    const pageInput = document.getElementById('pageJumpInput');
    const commitPageJump = () => {
      const deck = getActiveDeck();
      const total = deck.cards.length;
      const raw = parseInt(pageInput.value, 10);
      if (!Number.isFinite(raw)) {
        pageInput.value = String(deck.currentIndex + 1);
        return;
      }
      const target = Math.max(1, Math.min(total, raw)) - 1;
      pageInput.value = String(target + 1);
      if (target !== deck.currentIndex) {
        switchCard(target);
      }
    };
    pageInput.addEventListener('focus', () => {
      closeDockPopovers();
      pageInput.select();
    });
    pageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitPageJump();
        pageInput.blur();
      } else if (e.key === 'Escape') {
        pageInput.value = String(getActiveDeck().currentIndex + 1);
        pageInput.blur();
      }
    });
    pageInput.addEventListener('blur', commitPageJump);

    document.getElementById('btnTogglePageMenu').addEventListener('click', (e) => {
      e.stopPropagation();
      const pop = document.getElementById('pageJumpPopover');
      if (pop.classList.contains('is-hidden')) openPageJumpPopover();
      else closePageJumpPopover();
    });

    // 点击底部浮层外部自动收起
    document.addEventListener('mousedown', (e) => {
      const dock = document.querySelector('.floating-dock');
      if (!dock || dock.contains(e.target)) return;
      closeDockPopovers();
    });

    // 套卡增删复制
    const addNewCard = () => {
      const deck = getActiveDeck();
      deck.cards.push(createBlankCard('body'));
      deck.currentIndex = deck.cards.length - 1;
      saveAll();
      syncControlsUI();
      scheduleRender();
      renderDrawerList();
      showToast('已新增空白卡片');
    };
    document.getElementById('btnNewCard').addEventListener('click', addNewCard);
    document.getElementById('drawerAddCard').addEventListener('click', addNewCard);

    document.getElementById('btnDuplicateCard').addEventListener('click', () => {
      const deck = getActiveDeck();
      const cur = getCurrentCard();
      const copy = { ...cur, id: `c_${Date.now()}` };
      deck.cards.splice(deck.currentIndex + 1, 0, copy);
      deck.currentIndex++;
      saveAll();
      syncControlsUI();
      scheduleRender();
      showToast('已复制当前卡片');
    });

    document.getElementById('btnDeleteCard').addEventListener('click', () => {
      const deck = getActiveDeck();
      if (deck.cards.length <= 1) {
        showToast('合集内至少保留 1 张卡片');
        return;
      }
      const deletedIdx = deck.currentIndex;
      const deletedCard = deck.cards.splice(deletedIdx, 1)[0];
      if (deck.currentIndex >= deck.cards.length) deck.currentIndex = deck.cards.length - 1;
      saveAll();
      syncControlsUI();
      scheduleRender();
      showToast('已删除卡片', {
        duration: 4200,
        actionLabel: '撤销',
        onAction: () => {
          deck.cards.splice(deletedIdx, 0, deletedCard);
          deck.currentIndex = deletedIdx;
          saveAll();
          syncControlsUI();
          scheduleRender();
          showToast('已恢复卡片');
        }
      });
    });

    // 合集库抽屉
    document.getElementById('btnOpenLibrary').addEventListener('click', openLibraryDrawer);
    document.getElementById('btnCloseLibrary').addEventListener('click', closeLibraryDrawer);
    document.getElementById('libraryBackdrop').addEventListener('click', closeLibraryDrawer);
    document.getElementById('librarySearchInput').addEventListener('input', (e) => {
      ui.librarySearch = e.target.value;
      renderLibraryDrawer();
    });
    // （已移除话题标签功能）

    document.getElementById('btnNewBlankDeck').addEventListener('click', async () => {
      const cur = getActiveDeck();
      const blankDeck = createDeck({
        name: `新合集 ${library.decks.length + 1}`,
        category: cur.category || '读书',
        hashtags: cur.hashtags || '#静阅摘录 #每日笔记',
        cards: [createBlankCard('cover'), createBlankCard('body')],
        config: storage.normalizeConfig(JSON.parse(JSON.stringify(cur.config)))
      });
      library.decks.unshift(blankDeck);
      library.activeDeckId = blankDeck.id;
      saveAll(true);
      await activateDeck(blankDeck);
      renderLibraryDrawer();
      showToast('已新建空白合集（含封面与正文卡）');
    });

    document.getElementById('btnAddSampleDeck').addEventListener('click', async () => {
      const sample = storage.createSampleDeck();
      library.decks.unshift(sample);
      library.activeDeckId = sample.id;
      saveAll(true);
      await activateDeck(sample);
      renderLibraryDrawer();
      showToast('已载入「使用说明」合集');
    });

    // 批量拆卡与 CSV 导入弹窗
    document.getElementById('btnOpenImport').addEventListener('click', openImportModal);
    document.getElementById('drawerBatchImport').addEventListener('click', () => {
      closeDrawer();
      openImportModal();
    });
    document.getElementById('btnCloseImportModal').addEventListener('click', closeImportModal);
    document.getElementById('importModalBackdrop').addEventListener('click', closeImportModal);
    document.getElementById('btnImportCancel').addEventListener('click', closeImportModal);

    document.querySelectorAll('.imode-opt').forEach((el) => {
      el.addEventListener('click', () => {
        ui.importMode = el.dataset.imode;
        document.querySelectorAll('.imode-opt').forEach((b) => b.classList.toggle('is-active', b === el));
        document.getElementById('importPaneText').classList.toggle('is-hidden', ui.importMode !== 'text');
        document.getElementById('importPaneCsv').classList.toggle('is-hidden', ui.importMode !== 'csv');
        if (ui.importMode === 'csv') ui.importPreviewCards = [];
        refreshImportPreview();
      });
    });

    document.getElementById('importLongText').addEventListener('input', refreshImportPreview);
    document.querySelectorAll('.srule-opt').forEach((el) => {
      el.addEventListener('click', () => {
        ui.splitRule = el.dataset.srule;
        document.querySelectorAll('.srule-opt').forEach((b) => b.classList.toggle('is-active', b === el));
        document.getElementById('splitLengthRow').classList.toggle('is-hidden', ui.splitRule !== 'length');
        refreshImportPreview();
      });
    });
    document.getElementById('sliderSplitLen').addEventListener('input', (e) => {
      ui.splitLen = parseInt(e.target.value, 10);
      document.getElementById('valSplitLen').textContent = `${ui.splitLen} 字`;
      refreshImportPreview();
    });
    bindToggle('toggleAutoTag', () => {
      ui.autoTag = !ui.autoTag;
      setSwitch('toggleAutoTag', ui.autoTag);
      refreshImportPreview();
    });
    bindToggle('toggleFirstCover', () => {
      ui.firstCover = !ui.firstCover;
      setSwitch('toggleFirstCover', ui.firstCover);
      refreshImportPreview();
    });

    document.getElementById('btnDownloadCsvTpl').addEventListener('click', () => {
      const csv = importer.generateCsvTemplate();
      triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), '静阅批量导入模板.csv');
      showToast('已下载标准 CSV 模板');
    });

    const csvDrop = document.getElementById('csvDropzone');
    const csvInput = document.getElementById('csvFileInput');
    const handleCsvFile = async (file) => {
      if (!file) return;
      try {
        const text = await file.text();
        const res = importer.parseCsvToCards(text);
        ui.importPreviewCards = res.cards;
        document.getElementById('csvFileStatus').textContent = `${file.name}（识别 ${res.cards.length} 张）`;
        refreshImportPreview();
      } catch (_err) {
        showToast('CSV 读取失败，请确认使用 UTF-8 编码');
      }
    };
    csvDrop.addEventListener('click', () => csvInput.click());
    csvDrop.addEventListener('dragover', (e) => { e.preventDefault(); csvDrop.classList.add('is-dragover'); });
    csvDrop.addEventListener('dragleave', () => csvDrop.classList.remove('is-dragover'));
    csvDrop.addEventListener('drop', (e) => {
      e.preventDefault();
      csvDrop.classList.remove('is-dragover');
      handleCsvFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
    });
    csvInput.addEventListener('change', (e) => {
      handleCsvFile(e.target.files && e.target.files[0]);
      e.target.value = '';
    });

    document.getElementById('btnImportAppend').addEventListener('click', () => commitImport(false));
    document.getElementById('btnImportNewDeck').addEventListener('click', () => commitImport(true));

    // 配文弹窗
    document.getElementById('btnOpenCopyModal').addEventListener('click', openCopyModal);
    document.getElementById('btnCopyModalMobile').addEventListener('click', openCopyModal);
    document.getElementById('btnCloseCopyModal').addEventListener('click', closeCopyModal);
    document.getElementById('copyModalBackdrop').addEventListener('click', closeCopyModal);
    document.getElementById('btnRegenCopy').addEventListener('click', () => {
      document.getElementById('socialCopyTextarea').value = importer.generateSocialCopy(getActiveDeck(), richtext);
      showToast('已重新提取配文');
    });
    document.getElementById('btnDoCopySocial').addEventListener('click', () => {
      const textarea = document.getElementById('socialCopyTextarea');
      const val = textarea.value;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).then(
          () => { showToast('已复制全部配文'); closeCopyModal(); },
          () => { textarea.select(); document.execCommand('copy'); showToast('已复制全部配文'); }
        );
      } else {
        textarea.select();
        document.execCommand('copy');
        showToast('已复制全部配文');
      }
    });

    // 导出与备份
    document.getElementById('btnExportOne').addEventListener('click', exportCurrentCard);
    document.getElementById('btnExportZip').addEventListener('click', exportAllCardsAsZip);
    document.getElementById('btnExportZipMobile').addEventListener('click', exportAllCardsAsZip);
    document.getElementById('btnCopyImg').addEventListener('click', copyCurrentCardImage);
    document.getElementById('btnExportMd').addEventListener('click', () => exportDeckMarkdownFile(getActiveDeck()));
    document.getElementById('btnExportBackup').addEventListener('click', handleExportBackup);
    document.getElementById('btnImportBackup').addEventListener('click', () => {
      document.getElementById('backupFileInput').click();
    });
    document.getElementById('backupFileInput').addEventListener('change', (e) => {
      handleImportBackup(e.target.files && e.target.files[0]);
      e.target.value = '';
    });

    // 卡片抽屉
    document.getElementById('btnOpenDrawer').addEventListener('click', openDrawer);
    document.getElementById('btnCloseDrawer').addEventListener('click', closeDrawer);
    document.getElementById('drawerBackdrop').addEventListener('click', closeDrawer);

    // 确认弹窗
    document.getElementById('btnConfirmCancel').addEventListener('click', () => closeConfirm(true));
    document.getElementById('confirmBackdrop').addEventListener('click', () => closeConfirm(true));
    document.getElementById('btnConfirmAlt').addEventListener('click', () => {
      const fn = confirmAltCallback;
      closeConfirm(false);
      if (typeof fn === 'function') fn();
    });
    document.getElementById('btnConfirmOk').addEventListener('click', () => {
      const fn = confirmCallback;
      closeConfirm(false);
      if (typeof fn === 'function') fn();
    });

    // 全局快捷键（Esc 按层级关闭，左右键翻页）
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (typeof activeResizeCancel === 'function') { activeResizeCancel(); return; }
        if (!document.getElementById('confirmOverlay').classList.contains('is-hidden')) { closeConfirm(true); return; }
        if (!document.getElementById('copyModalOverlay').classList.contains('is-hidden')) { closeCopyModal(); return; }
        if (!document.getElementById('importModalOverlay').classList.contains('is-hidden')) { closeImportModal(); return; }
        if (document.getElementById('drawerOverlay').classList.contains('is-open')) { closeDrawer(); return; }
        if (!document.getElementById('libraryOverlay').classList.contains('is-hidden')) { closeLibraryDrawer(); return; }
        if (!document.getElementById('pageJumpPopover').classList.contains('is-hidden')) { closePageJumpPopover(); return; }
        if (!document.getElementById('bgPopover').classList.contains('is-hidden')) { closeBgPopover(); return; }
      }
      const activeEl = document.activeElement;
      const inEditable = activeEl && (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.tagName === 'SELECT' ||
        activeEl.isContentEditable
      );
      if (inEditable) return;
      if (e.key === 'ArrowLeft') switchCard(getActiveDeck().currentIndex - 1);
      else if (e.key === 'ArrowRight') switchCard(getActiveDeck().currentIndex + 1);
    });
  }

  async function init() {
    previewCanvas = document.getElementById('previewCanvas');

    const loaded = storage.loadLibrary();
    library.decks = loaded.decks;
    library.activeDeckId = loaded.activeDeckId;
    library.presets = loaded.presets || [];

    richEditorCtrl = richtext.createRichEditorController(
      document.getElementById('cardRichEditor'),
      {
        onChange({ richHtml, text }) {
          const card = getCurrentCard();
          card.richHtml = richHtml;
          card.text = text;
          updateTextStats();
          saveAll();
          scheduleRender();
        },
        onSelectionChange: updateFormatToolbarState,
        onNeedSelection: () => showToast('请先在正文框内选中需要标记的字句')
      }
    );

    const customFont = await storage.loadCustomFontFromDB();
    if (customFont) {
      library.decks.forEach((d) => {
        if (d.config.customFontFamily || d.config.font === 'custom') {
          d.config.customFontName = customFont.name;
          d.config.customFontFamily = customFont.family;
        }
      });
    } else {
      library.decks.forEach((d) => {
        if (d.config.font === 'custom') d.config.font = 'serif';
      });
    }

    buildFontControls();
    buildThemeControls();
    renderPresetsList();
    bindEvents();
    initSidebarResizer();
    initCanvasResizeHandles();
    initCanvasSwipeGesture();
    syncControlsUI();
    renderer.renderCardToCanvas(previewCanvas, getRenderState(), getActiveDeck().currentIndex, 1, true);
    updateOverflowBanner();

    await preloadDeckImages(getActiveDeck());
    syncBgControlsUI();
    scheduleRender();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (getFontMeta(getActiveDeck().config.font, getActiveDeck().config)) {
          scheduleRender();
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
