(function (global) {
  'use strict';

  const Jingyue = (global.Jingyue = global.Jingyue || {});

  const STORAGE_KEY_V3 = 'jingyue_studio_library_v3';
  const STORAGE_KEY_V2 = 'jingyue_dharma_studio_v2';
  const STORAGE_KEY_V1 = 'jingyue_dharma_studio_v1';

  const DEFAULT_CATEGORIES = ['语录', '读书', '随笔', '日签'];

  const SAMPLE_DECK_CARDS = [
    {
      id: 'guide_cover',
      type: 'cover',
      tag: '静阅 · 卡片工坊',
      text: '把喜欢的话，安静排成好看的图',
      richHtml: '',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'guide_1',
      type: 'body',
      tag: '这是什么',
      text: '一个打开网页就能用的文字卡片工具。适合把读书摘录、日常语录、随笔短句，快速排成适合发小红书和朋友圈的干净图文。不用注册登录，也不用下载安装软件。',
      richHtml: '一个打开网页就能用的文字卡片工具。适合把读书摘录、日常语录、随笔短句，快速排成适合发<u>小红书和朋友圈</u>的干净图文。不用注册登录，也不用下载安装软件。',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'guide_2',
      type: 'body',
      tag: '重点划线和加粗',
      text: '在左边写字时，选中任意一句话，点一下「下划线」或「加粗」就能突出重点。就算调成两端对齐，整条下划线也会连贯不断开。按 Ctrl+U 和 Ctrl+B 也能快速操作。',
      richHtml: '在左边写字时，选中任意一句话，点一下「<u>下划线</u>」或「<strong>加粗</strong>」就能突出重点。就算调成两端对齐，整条下划线也会连贯不断开。按 Ctrl+U 和 Ctrl+B 也能快速操作。',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'guide_3',
      type: 'body',
      tag: '封面和正文分开排',
      text: '点左上角可以在「正文卡」和「封面卡」之间切换。封面卡会自动放大主标题、配上细线和副标题，发一组小红书图集时，第一张封面和后面的正文天然成套。',
      richHtml: '点左上角可以在「正文卡」和「<strong>封面卡</strong>」之间切换。封面卡会自动放大主标题、配上细线和副标题，发一组小红书图集时，第一张封面和后面的正文天然成套。',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'guide_4',
      type: 'body',
      tag: '一屏调好样子',
      text: '右边把最常用的开关都排好了：换配色、换字体、调加粗、拉字号和间距、换装饰细线。不用来回翻页，边写边看中间的实时效果。觉得字体太大或太小，点一下「适配」就会自动调到刚好的大小。',
      richHtml: '右边把最常用的开关都排好了：换配色、换字体、调加粗、拉字号和间距、换装饰细线。<u>不用来回翻页，边写边看中间的实时效果。</u>觉得字体太大或太小，点一下「适配」就会自动调到刚好的大小。',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'guide_5',
      type: 'body',
      tag: '换上自己的背景图',
      text: '点击右边的「背景图」可以传自己的照片或纹理图，也能直接拖进去。支持铺满、完整显示、或者按原图比例改画布大小，还能加一层淡淡的遮罩和柔焦，让字在照片上也清清楚楚。',
      richHtml: '点击右边的「<strong>背景图</strong>」可以传自己的照片或纹理图，也能直接拖进去。支持铺满、完整显示、或者按原图比例改画布大小，<u>还能加一层淡淡的遮罩和柔焦</u>，让字在照片上也清清楚楚。',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'guide_6',
      type: 'body',
      tag: '一次做一整套',
      text: '手里有一篇长笔记，点「批量拆卡」粘贴进去，按空行就能一下拆成好几张。底部的落款填一次，整套卡片都会同步显示。平时调好的字体、配色和底图还能点「存模板」，下次做新图一键套用。',
      richHtml: '手里有一篇长笔记，点「<strong>批量拆卡</strong>」粘贴进去，按空行就能一下拆成好几张。底部的落款填一次，整套卡片都会同步显示。平时调好的字体、配色和底图还能点「<strong>存模板</strong>」，下次做新图一键套用。',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'guide_7',
      type: 'body',
      tag: '保存和分享',
      text: '做完可以直接导出高清图片，多张卡片可以「打包 ZIP」一次下载，不用一张张点。想连文字一起发帖，点「复制配文」就能把整套正文干净复制下来。',
      richHtml: '做完可以直接导出高清图片，多张卡片可以「<strong>打包 ZIP</strong>」一次下载，不用一张张点。想连文字一起发帖，点「<strong>复制配文</strong>」就能把整套正文干净复制下来。',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'guide_8',
      type: 'body',
      tag: '小提醒',
      text: '所有卡片、模板和图片都保存在你当前这台电脑的浏览器里，关掉网页也不会丢。如果换电脑或打算清理浏览器缓存，记得先去「我的合集」里导出一份备份文件留存。',
      richHtml: '所有卡片、模板和图片都保存在你当前这台电脑的浏览器里，<u>关掉网页也不会丢。</u>如果换电脑或打算清理浏览器缓存，记得先去「我的合集」里导出一份备份文件留存。',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    }
  ];

  const THEMES = {
    stone: {
      id: 'stone',
      name: '静石',
      sub: 'Quiet Stone',
      bg: '#F1F0EC',
      text: '#202225',
      accent: '#7A828C',
      grainType: 'light',
      renderBg(ctx, w, h, baseBg) {
        ctx.fillStyle = baseBg;
        ctx.fillRect(0, 0, w, h);
        const g = ctx.createRadialGradient(w * 0.18, h * 0.12, 0, w * 0.18, h * 0.12, w * 0.95);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
        g.addColorStop(1, 'rgba(218, 215, 207, 0.16)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    },
    celadon: {
      id: 'celadon',
      name: '暮雾青',
      sub: 'Misty Celadon',
      bg: '#E4EAE6',
      text: '#1D2C26',
      accent: '#6D8074',
      grainType: 'light',
      renderBg(ctx, w, h, baseBg) {
        ctx.fillStyle = baseBg;
        ctx.fillRect(0, 0, w, h);
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, 'rgba(244, 248, 245, 0.35)');
        g.addColorStop(1, 'rgba(196, 209, 201, 0.28)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    },
    obsidian: {
      id: 'obsidian',
      name: '砚墨夜',
      sub: 'Obsidian Mist',
      bg: '#17181C',
      text: '#E5E6EA',
      accent: '#7C818B',
      grainType: 'dark',
      renderBg(ctx, w, h, baseBg) {
        ctx.fillStyle = baseBg;
        ctx.fillRect(0, 0, w, h);
        const moon = ctx.createRadialGradient(w * 0.84, h * 0.14, 0, w * 0.84, h * 0.14, Math.max(w, h) * 0.65);
        moon.addColorStop(0, 'rgba(166, 182, 214, 0.16)');
        moon.addColorStop(0.5, 'rgba(110, 122, 148, 0.05)');
        moon.addColorStop(1, 'rgba(23, 24, 28, 0)');
        ctx.fillStyle = moon;
        ctx.fillRect(0, 0, w, h);
      }
    },
    salt: {
      id: 'salt',
      name: '海盐蓝',
      sub: 'Salt & Slate',
      bg: '#EEF2F5',
      text: '#1B2A3B',
      accent: '#71859A',
      grainType: 'light',
      renderBg(ctx, w, h, baseBg) {
        const g = ctx.createLinearGradient(0, 0, w * 0.4, h);
        g.addColorStop(0, baseBg);
        g.addColorStop(1, '#DFE6ED');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    },
    taupe: {
      id: 'taupe',
      name: '陶灰',
      sub: 'Warm Taupe',
      bg: '#E8E2DC',
      text: '#2B2522',
      accent: '#8D7565',
      grainType: 'light',
      renderBg(ctx, w, h, baseBg) {
        ctx.fillStyle = baseBg;
        ctx.fillRect(0, 0, w, h);
        const g = ctx.createRadialGradient(w * 0.8, h * 0.88, 0, w * 0.8, h * 0.88, w * 0.9);
        g.addColorStop(0, 'rgba(210, 198, 188, 0.35)');
        g.addColorStop(1, 'rgba(255, 252, 248, 0.12)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    },
    aura: {
      id: 'aura',
      name: '弥散光',
      sub: 'Ethereal Aura',
      bg: '#F6F7FA',
      text: '#242130',
      accent: '#85809A',
      grainType: 'light',
      renderBg(ctx, w, h, baseBg) {
        ctx.fillStyle = baseBg;
        ctx.fillRect(0, 0, w, h);
        const b1 = ctx.createRadialGradient(w * 0.2, h * 0.18, 0, w * 0.2, h * 0.18, w * 0.72);
        b1.addColorStop(0, 'rgba(234, 230, 243, 0.92)');
        b1.addColorStop(1, 'rgba(234, 230, 243, 0)');
        ctx.fillStyle = b1;
        ctx.fillRect(0, 0, w, h);

        const b2 = ctx.createRadialGradient(w * 0.82, h * 0.76, 0, w * 0.82, h * 0.76, w * 0.75);
        b2.addColorStop(0, 'rgba(225, 238, 240, 0.92)');
        b2.addColorStop(1, 'rgba(225, 238, 240, 0)');
        ctx.fillStyle = b2;
        ctx.fillRect(0, 0, w, h);

        const b3 = ctx.createRadialGradient(w * 0.75, h * 0.22, 0, w * 0.75, h * 0.22, w * 0.55);
        b3.addColorStop(0, 'rgba(248, 245, 252, 0.8)');
        b3.addColorStop(1, 'rgba(248, 245, 252, 0)');
        ctx.fillStyle = b3;
        ctx.fillRect(0, 0, w, h);
      }
    },
    cyanotype: {
      id: 'cyanotype',
      name: '蓝晒印',
      sub: 'Cyanotype',
      bg: '#223447',
      text: '#F0F3F5',
      accent: '#8EA2B5',
      grainType: 'dark',
      renderBg(ctx, w, h, baseBg) {
        ctx.fillStyle = baseBg;
        ctx.fillRect(0, 0, w, h);
        const g = ctx.createRadialGradient(w * 0.25, h * 0.2, 0, w * 0.25, h * 0.2, Math.max(w, h) * 0.9);
        g.addColorStop(0, 'rgba(72, 108, 142, 0.26)');
        g.addColorStop(1, 'rgba(18, 28, 40, 0.3)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    }
  };

  const RATIOS = {
    '3:4': { w: 1080, h: 1440, scene: '小红书' },
    '1:1': { w: 1080, h: 1080, scene: '朋友圈' },
    '9:16': { w: 1080, h: 1920, scene: '竖屏' },
    '4:3': { w: 1200, h: 900, scene: '横图' }
  };

  const CARD_SIZE_LIMITS = {
    minW: 640,
    maxW: 2400,
    minH: 640,
    maxH: 4200
  };

  const FONT_SIZE_LIMITS = {
    min: 24,
    max: 72
  };

  const FONT_LIST = [
    {
      id: 'serif',
      label: '人文宋体',
      sample: '静阅',
      family: '"Noto Serif SC", "Songti SC", "STSong", "SimSun", serif',
      needsBoldStroke: false
    },
    {
      id: 'sans',
      label: '现代黑体',
      sample: '静阅',
      family: '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "DengXian", sans-serif',
      needsBoldStroke: false
    },
    {
      id: 'kai',
      label: '雅致楷体',
      sample: '静阅',
      family: '"LXGW WenKai", "Kaiti SC", "STKaiti", "KaiTi", serif',
      needsBoldStroke: true
    },
    {
      id: 'fangsong',
      label: '清雅仿宋',
      sample: '静阅',
      family: '"STFangsong", "FangSong", "FangSong_GB2312", "Noto Serif SC", serif',
      needsBoldStroke: true
    },
    {
      id: 'zhongsong',
      label: '端庄中宋',
      sample: '静阅',
      family: '"STZhongsong", "Noto Serif SC", "Songti SC", "SimSun", serif',
      needsBoldStroke: true
    },
    {
      id: 'xiaowei',
      label: '碑刻小薇',
      sample: '静阅',
      family: '"ZCOOL XiaoWei", "STZhongsong", "STSong", "Songti SC", serif',
      needsBoldStroke: true
    },
    {
      id: 'xingkai',
      label: '书卷行楷',
      sample: '静阅',
      family: '"STXingkai", "Ma Shan Zheng", "STKaiti", "KaiTi", serif',
      needsBoldStroke: true
    },
    {
      id: 'round',
      label: '温润圆体',
      sample: '静阅',
      family: '"YouYuan", "Hiragino Maru Gothic ProN", "DengXian", "Microsoft YaHei", sans-serif',
      needsBoldStroke: true
    },
    {
      id: 'xinwei',
      label: '古朴新魏',
      sample: '静阅',
      family: '"STXinwei", "FZShuti", "STZhongsong", "Noto Serif SC", serif',
      needsBoldStroke: true
    }
  ];

  const DEFAULT_BG_IMAGE = {
    id: null,
    scope: 'global',
    fit: 'cover',
    containBlurBackdrop: true,
    scale: 1,
    posX: 50,
    posY: 50,
    overlayColor: '#000000',
    overlayOpacity: 0,
    blur: 0
  };

  const DEFAULT_CONFIG = {
    font: 'serif',
    customFontName: '',
    customFontFamily: '',
    weight: 400,
    fontSize: 40,
    lineHeight: 1.98,
    letterSpacing: 1.5,
    paraSpacing: 36,
    padding: 118,
    align: 'justify',
    indent: false,
    valign: 'golden',
    ratio: '3:4',
    customRatio: null,
    showTag: true,
    showIndex: true,
    showFooter: true,
    globalFooter: '',
    footerAlign: 'right',
    themeId: 'stone',
    decor: 'hairline',
    textureOn: true,
    textureStrength: 36,
    exportScale: 1.5,
    customColors: null,
    bgImage: { ...DEFAULT_BG_IMAGE }
  };

  function createBlankCard(type = 'body') {
    const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (type === 'cover') {
      return {
        id,
        type: 'cover',
        tag: '输入封面主标题',
        text: '可补充一句简短副标题或引言',
        richHtml: '',
        footerOverrideEnabled: false,
        footerOverride: '',
        bgImageId: null,
        ratio: null,
        customRatio: null,
        fontSize: null
      };
    }
    return {
      id,
      type: 'body',
      tag: '',
      text: '',
      richHtml: '',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null,
      ratio: null,
      customRatio: null,
      fontSize: null
    };
  }

  function createDeck(opts = {}) {
    const now = Date.now();
    return {
      id: opts.id || `deck_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: opts.name || '未命名合集',
      category: opts.category || '读书',
      hashtags: typeof opts.hashtags === 'string' ? opts.hashtags : '#静阅摘录 #每日笔记',
      createdAt: opts.createdAt || now,
      updatedAt: opts.updatedAt || now,
      currentIndex: Number(opts.currentIndex) || 0,
      cards: Array.isArray(opts.cards) && opts.cards.length > 0
        ? opts.cards
        : [createBlankCard('body')],
      config: {
        ...DEFAULT_CONFIG,
        ...(opts.config || {}),
        bgImage: { ...DEFAULT_BG_IMAGE, ...((opts.config && opts.config.bgImage) || {}) }
      }
    };
  }

  Jingyue.STORAGE_KEY_V3 = STORAGE_KEY_V3;
  Jingyue.STORAGE_KEY_V2 = STORAGE_KEY_V2;
  Jingyue.STORAGE_KEY_V1 = STORAGE_KEY_V1;
  Jingyue.DEFAULT_CATEGORIES = DEFAULT_CATEGORIES;
  Jingyue.SAMPLE_DECK_CARDS = SAMPLE_DECK_CARDS;
  Jingyue.THEMES = THEMES;
  Jingyue.RATIOS = RATIOS;
  Jingyue.CARD_SIZE_LIMITS = CARD_SIZE_LIMITS;
  Jingyue.FONT_SIZE_LIMITS = FONT_SIZE_LIMITS;
  Jingyue.FONT_LIST = FONT_LIST;
  Jingyue.DEFAULT_BG_IMAGE = DEFAULT_BG_IMAGE;
  Jingyue.DEFAULT_CONFIG = DEFAULT_CONFIG;
  Jingyue.createBlankCard = createBlankCard;
  Jingyue.createDeck = createDeck;

  Jingyue.getFontMeta = function (fontId, cfg) {
    if (fontId === 'custom' && cfg && cfg.customFontFamily) {
      return {
        id: 'custom',
        label: cfg.customFontName || '自定义字体',
        sample: '静阅',
        family: `"${cfg.customFontFamily}", "Noto Serif SC", serif`,
        needsBoldStroke: true
      };
    }
    return FONT_LIST.find((f) => f.id === fontId) || FONT_LIST[0];
  };

  Jingyue.getCanvasDimensions = function (cfg) {
    if (cfg.ratio === 'custom' && cfg.customRatio && cfg.customRatio.w && cfg.customRatio.h) {
      return { w: Math.round(cfg.customRatio.w), h: Math.round(cfg.customRatio.h) };
    }
    return RATIOS[cfg.ratio] || RATIOS['3:4'];
  };

  function getEffectiveCardConfig(card, cfg) {
    if (!card) return cfg;
    const effRatio = card.ratio != null ? card.ratio : cfg.ratio;
    const effCustomRatio = effRatio === 'custom'
      ? (card.customRatio || cfg.customRatio)
      : (card.customRatio != null ? card.customRatio : cfg.customRatio);
    const effFontSize = card.fontSize != null ? card.fontSize : cfg.fontSize;
    return {
      ...cfg,
      ratio: effRatio,
      customRatio: effCustomRatio,
      fontSize: effFontSize
    };
  }

  function formatCustomRatioLabel(w, h) {
    const safeW = Math.max(1, Number(w) || 1080);
    const safeH = Math.max(1, Number(h) || 1440);
    const r = safeW / safeH;
    const fmt = (v) => {
      const s = v.toFixed(1);
      return s.endsWith('.0') ? s.slice(0, -2) : s;
    };
    if (Math.abs(r - 1) < 0.03) return '1:1';
    if (r < 1) return `1:${fmt(safeH / safeW)}`;
    return `${fmt(r)}:1`;
  }

  function getCardSizeLabel(card, cfg) {
    const eff = getEffectiveCardConfig(card, cfg);
    if (eff.ratio && eff.ratio !== 'custom' && RATIOS[eff.ratio]) {
      return eff.ratio;
    }
    const dims = Jingyue.getCanvasDimensions(eff);
    return formatCustomRatioLabel(dims.w, dims.h);
  }

  function isSameCardSize(cardA, cardB, cfg) {
    const ea = getEffectiveCardConfig(cardA, cfg);
    const eb = getEffectiveCardConfig(cardB, cfg);
    const da = Jingyue.getCanvasDimensions(ea);
    const db = Jingyue.getCanvasDimensions(eb);
    return ea.ratio === eb.ratio && Math.round(da.w) === Math.round(db.w) && Math.round(da.h) === Math.round(db.h);
  }

  function isCardSizeDifferent(card, cfg) {
    if (!card) return false;
    const baseDims = Jingyue.getCanvasDimensions(cfg);
    const eff = getEffectiveCardConfig(card, cfg);
    const effDims = Jingyue.getCanvasDimensions(eff);
    return eff.ratio !== cfg.ratio || Math.round(effDims.w) !== Math.round(baseDims.w) || Math.round(effDims.h) !== Math.round(baseDims.h);
  }

  function isCardFontDifferent(card, cfg) {
    if (!card) return false;
    const eff = getEffectiveCardConfig(card, cfg);
    return Math.round(eff.fontSize) !== Math.round(cfg.fontSize);
  }

  function hasCardCustomOverrides(card) {
    if (!card) return false;
    return card.ratio != null || card.customRatio != null || card.fontSize != null;
  }

  function matchPresetRatio(w, h, tolerance = 0.02) {
    const r = Math.max(1, w) / Math.max(1, h);
    let best = null;
    Object.entries(RATIOS).forEach(([key, dim]) => {
      const target = dim.w / dim.h;
      const diff = Math.abs(r - target) / target;
      if (diff <= tolerance && (!best || diff < best.diff)) {
        best = { key, w: dim.w, h: dim.h, targetRatio: target, diff };
      }
    });
    return best;
  }

  Jingyue.getEffectiveCardConfig = getEffectiveCardConfig;
  Jingyue.formatCustomRatioLabel = formatCustomRatioLabel;
  Jingyue.getCardSizeLabel = getCardSizeLabel;
  Jingyue.isSameCardSize = isSameCardSize;
  Jingyue.isCardSizeDifferent = isCardSizeDifferent;
  Jingyue.isCardFontDifferent = isCardFontDifferent;
  Jingyue.hasCardCustomOverrides = hasCardCustomOverrides;
  Jingyue.matchPresetRatio = matchPresetRatio;

  Jingyue.computeMatchedDimensions = function (naturalW, naturalH) {
    const rawRatio = naturalW / Math.max(1, naturalH);
    const clamped = Math.min(2.2, Math.max(0.45, rawRatio));
    const baseShort = 1080;
    if (clamped >= 1) {
      return { w: Math.round(baseShort * clamped), h: baseShort };
    }
    return { w: baseShort, h: Math.round(baseShort / clamped) };
  };
})(window);
