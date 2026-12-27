(function (global) {
  'use strict';

  const Jingyue = (global.Jingyue = global.Jingyue || {});

  const STORAGE_KEY_V3 = 'jingyue_studio_library_v3';
  const STORAGE_KEY_V2 = 'jingyue_dharma_studio_v2';
  const STORAGE_KEY_V1 = 'jingyue_dharma_studio_v1';

  const DEFAULT_CATEGORIES = ['语录', '读书', '随笔', '日签'];

  const SAMPLE_DECK_CARDS = [
    {
      id: 'sample_cover',
      type: 'cover',
      tag: '静阅语录 · 几则短章',
      text: '在快节奏里，给阅读留一寸安静的空白',
      richHtml: '',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'sample_1',
      type: 'body',
      tag: '慢下来',
      text: '生活里很多焦躁，并不是事情真的来不及，而是我们总想同时抓住太多结果。把目光收回眼前正在做的这一件事，反而会发现时间宽裕了许多，心也跟着稳了下来。',
      richHtml: '生活里很多焦躁，并不是事情真的来不及，而是我们总想同时抓住太多结果。<u>把目光收回眼前正在做的这一件事</u>，反而会发现时间宽裕了许多，心也跟着稳了下来。',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'sample_2',
      type: 'body',
      tag: '留白',
      text: '读一本书，不必急着划满整页。真正留在生活里的，往往只是某一个安静的下午，击中你的那一句话。把喜欢的句子收成卡片，也是在给自己的注意力存档。',
      richHtml: '读一本书，不必急着划满整页。<u>真正留在生活里的，往往只是某一个安静的下午，击中你的那一句话。</u>把喜欢的句子收成卡片，也是在给自己的注意力存档。',
      footerOverrideEnabled: false,
      footerOverride: '',
      bgImageId: null
    },
    {
      id: 'sample_3',
      type: 'body',
      tag: '长期主义',
      text: '所谓审美与判断力，从来不是一天练成的。每天记下一句值得反复读的话，每周整理一组干净的图文，时间会把零散的灵感，慢慢沉淀成你自己的风格。',
      richHtml: '所谓审美与判断力，从来不是一天练成的。每天记下一句值得反复读的话，每周整理一组干净的图文，<u>时间会把零散的灵感，慢慢沉淀成你自己的风格。</u>',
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
        bgImageId: null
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
      bgImageId: null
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
