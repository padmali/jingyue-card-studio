(function (global) {
  'use strict';

  const Jingyue = (global.Jingyue = global.Jingyue || {});
  const {
    STORAGE_KEY_V3,
    STORAGE_KEY_V2,
    STORAGE_KEY_V1,
    SAMPLE_DECK_CARDS,
    CARD_SIZE_LIMITS,
    FONT_SIZE_LIMITS,
    DEFAULT_CONFIG,
    DEFAULT_BG_IMAGE,
    createDeck
  } = Jingyue;

  const DB_NAME = 'jingyue_assets_v1';
  const DB_VERSION = 1;
  const STORE_NAME = 'assets';
  const MAX_IMAGE_EDGE = 2600;

  let dbPromise = null;
  let idbAvailable = true;
  const imageCache = new Map();
  const rawBlobCache = new Map();

  function openDB() {
    if (!idbAvailable) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    if (!global.indexedDB) {
      idbAvailable = false;
      return Promise.resolve(null);
    }

    dbPromise = new Promise((resolve) => {
      try {
        const req = global.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = (e) => resolve(e.target.result);
        req.onerror = () => {
          idbAvailable = false;
          resolve(null);
        };
      } catch (_err) {
        idbAvailable = false;
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function idbPut(record) {
    const db = await openDB();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_err) {
        resolve(false);
      }
    });
  }

  async function idbGet(id) {
    if (!id) return null;
    const db = await openDB();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_err) {
        resolve(null);
      }
    });
  }

  async function idbDelete(id) {
    if (!id) return false;
    const db = await openDB();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_err) {
        resolve(false);
      }
    });
  }

  const VALID_RATIOS = new Set(['3:4', '1:1', '9:16', '4:3', 'custom']);

  function normalizeCustomRatio(rawRatio) {
    if (!rawRatio || typeof rawRatio !== 'object') return null;
    const w = Number(rawRatio.w);
    const h = Number(rawRatio.h);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
    return {
      w: Math.max(CARD_SIZE_LIMITS.minW, Math.min(CARD_SIZE_LIMITS.maxW, Math.round(w))),
      h: Math.max(CARD_SIZE_LIMITS.minH, Math.min(CARD_SIZE_LIMITS.maxH, Math.round(h)))
    };
  }

  function normalizeCard(raw, idx) {
    const text = typeof raw.text === 'string' ? raw.text : '';
    const rawRatio = typeof raw.ratio === 'string' && VALID_RATIOS.has(raw.ratio) ? raw.ratio : null;
    const customRatio = normalizeCustomRatio(raw.customRatio);
    const ratio = rawRatio === 'custom' && !customRatio ? null : rawRatio;
    const rawFontSize = raw.fontSize != null ? Number(raw.fontSize) : NaN;
    const fontSize = Number.isFinite(rawFontSize)
      ? Math.max(FONT_SIZE_LIMITS.min, Math.min(FONT_SIZE_LIMITS.max, Math.round(rawFontSize)))
      : null;
    return {
      id: raw.id || `c_${Date.now()}_${idx}`,
      type: raw.type === 'cover' ? 'cover' : 'body',
      tag: typeof raw.tag === 'string' ? raw.tag : '',
      text,
      richHtml: typeof raw.richHtml === 'string' ? raw.richHtml : '',
      footerOverrideEnabled: Boolean(raw.footerOverrideEnabled),
      footerOverride: typeof raw.footerOverride === 'string' ? raw.footerOverride : '',
      bgImageId: raw.bgImageId || null,
      ratio,
      customRatio: ratio === 'custom' ? customRatio : null,
      fontSize
    };
  }

  function normalizeConfig(rawCfg) {
    return {
      ...DEFAULT_CONFIG,
      ...(rawCfg || {}),
      bgImage: { ...DEFAULT_BG_IMAGE, ...((rawCfg && rawCfg.bgImage) || {}) }
    };
  }

  function normalizeDeck(raw, idx) {
    const cards = Array.isArray(raw.cards) && raw.cards.length > 0
      ? raw.cards.map(normalizeCard)
      : [Jingyue.createBlankCard('body')];
    const currentIndex = Math.max(0, Math.min(cards.length - 1, Number(raw.currentIndex) || 0));
    return createDeck({
      id: raw.id || `deck_${Date.now()}_${idx}`,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `合集 ${idx + 1}`,
      category: typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim() : '读书',
      hashtags: typeof raw.hashtags === 'string' ? raw.hashtags : '#静阅摘录 #每日笔记',
      createdAt: raw.createdAt || Date.now(),
      updatedAt: raw.updatedAt || Date.now(),
      currentIndex,
      cards,
      config: normalizeConfig(raw.config)
    });
  }

  function normalizePreset(raw, idx) {
    return {
      id: raw.id || `preset_${Date.now()}_${idx}`,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `模板 ${idx + 1}`,
      createdAt: raw.createdAt || Date.now(),
      config: normalizeConfig(raw.config)
    };
  }

  function createSampleDeck() {
    return createDeck({
      name: '使用说明 · 静阅卡片工坊',
      category: '语录',
      hashtags: '',
      cards: JSON.parse(JSON.stringify(SAMPLE_DECK_CARDS)),
      config: {
        ...DEFAULT_CONFIG,
        globalFooter: '— 静阅 · 卡片工坊',
        bgImage: { ...DEFAULT_BG_IMAGE }
      }
    });
  }

  function loadLibrary() {
    const fallbackDeck = createSampleDeck();
    const fallback = {
      decks: [fallbackDeck],
      activeDeckId: fallbackDeck.id,
      presets: []
    };

    try {
      const rawV3 = global.localStorage.getItem(STORAGE_KEY_V3);
      if (rawV3) {
        const parsed = JSON.parse(rawV3);
        const decks = Array.isArray(parsed.decks) && parsed.decks.length > 0
          ? parsed.decks.map(normalizeDeck)
          : [createSampleDeck()];
        const activeDeckId = decks.some((d) => d.id === parsed.activeDeckId)
          ? parsed.activeDeckId
          : decks[0].id;
        const presets = Array.isArray(parsed.presets) ? parsed.presets.map(normalizePreset) : [];
        return { decks, activeDeckId, presets };
      }

      // 无损迁移 v2 数据为首个合集
      const rawV2 = global.localStorage.getItem(STORAGE_KEY_V2);
      if (rawV2) {
        const parsed = JSON.parse(rawV2);
        const cards = Array.isArray(parsed.cards) && parsed.cards.length > 0
          ? parsed.cards.map(normalizeCard)
          : JSON.parse(JSON.stringify(SAMPLE_DECK_CARDS));
        const migrated = createDeck({
          name: '我的卡片合集',
          category: '语录',
          hashtags: '',
          currentIndex: Number(parsed.currentIndex) || 0,
          cards,
          config: normalizeConfig(parsed.config)
        });
        return { decks: [migrated], activeDeckId: migrated.id, presets: [] };
      }

      // 无损迁移 v1 Demo 数据
      const rawV1 = global.localStorage.getItem(STORAGE_KEY_V1);
      if (rawV1) {
        const parsed = JSON.parse(rawV1);
        const firstFooter = Array.isArray(parsed.cards)
          ? (parsed.cards.find((c) => c && c.footer && c.footer.trim())?.footer || '')
          : '';
        const cards = Array.isArray(parsed.cards) && parsed.cards.length > 0
          ? parsed.cards.map((c, idx) => normalizeCard({
            id: c.id,
            type: 'body',
            tag: c.tag,
            text: c.text,
            richHtml: '',
            footerOverrideEnabled: Boolean(c.footer && c.footer !== firstFooter),
            footerOverride: c.footer && c.footer !== firstFooter ? c.footer : ''
          }, idx))
          : JSON.parse(JSON.stringify(SAMPLE_DECK_CARDS));
        const migrated = createDeck({
          name: '我的卡片合集',
          category: '语录',
          currentIndex: Number(parsed.currentIndex) || 0,
          cards,
          config: normalizeConfig({ ...(parsed.config || {}), globalFooter: firstFooter })
        });
        return { decks: [migrated], activeDeckId: migrated.id, presets: [] };
      }
    } catch (err) {
      console.warn('读取本地合集库失败，使用示例合集:', err);
    }

    return fallback;
  }

  let saveTimer = null;
  function saveLibrary(lib, immediate = false) {
    const doSave = () => {
      try {
        global.localStorage.setItem(STORAGE_KEY_V3, JSON.stringify({
          decks: lib.decks,
          activeDeckId: lib.activeDeckId,
          presets: lib.presets || []
        }));
      } catch (err) {
        console.warn('保存合集库失败:', err);
      }
    };
    clearTimeout(saveTimer);
    if (immediate) doSave();
    else saveTimer = setTimeout(doSave, 180);
  }

  function collectAllReferencedImageIds(lib) {
    const ids = new Set();
    if (!lib) return ids;
    (lib.decks || []).forEach((deck) => {
      if (deck.config && deck.config.bgImage && deck.config.bgImage.id) {
        ids.add(deck.config.bgImage.id);
      }
      (deck.cards || []).forEach((c) => {
        if (c.bgImageId) ids.add(c.bgImageId);
      });
    });
    (lib.presets || []).forEach((preset) => {
      if (preset.config && preset.config.bgImage && preset.config.bgImage.id) {
        ids.add(preset.config.bgImage.id);
      }
    });
    return ids;
  }

  function decodeImageFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('图片解码失败'));
      img.src = url;
    });
  }

  async function preprocessImageFile(file) {
    const objUrl = URL.createObjectURL(file);
    try {
      const img = await decodeImageFromUrl(objUrl);
      let targetW = img.naturalWidth;
      let targetH = img.naturalHeight;
      const maxEdge = Math.max(targetW, targetH);

      if (maxEdge <= MAX_IMAGE_EDGE && file.size <= 3.5 * 1024 * 1024) {
        return { blob: file, w: targetW, h: targetH, name: file.name || '背景图' };
      }

      const scale = maxEdge > MAX_IMAGE_EDGE ? MAX_IMAGE_EDGE / maxEdge : 1;
      targetW = Math.max(1, Math.round(targetW * scale));
      targetH = Math.max(1, Math.round(targetH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const isPng = file.type === 'image/png';
      const outType = isPng ? 'image/png' : 'image/jpeg';
      const quality = isPng ? undefined : 0.9;

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('图片压缩失败'))), outType, quality);
      });

      return { blob, w: targetW, h: targetH, name: file.name || '背景图' };
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  async function saveImageAsset(file) {
    const processed = await preprocessImageFile(file);
    const id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const url = URL.createObjectURL(processed.blob);
    const img = await decodeImageFromUrl(url);
    const entry = { img, url, w: processed.w, h: processed.h, name: processed.name };
    imageCache.set(id, entry);
    rawBlobCache.set(id, {
      blob: processed.blob,
      name: processed.name,
      type: processed.blob.type || 'image/jpeg',
      w: processed.w,
      h: processed.h
    });

    const persisted = await idbPut({
      id,
      kind: 'image',
      blob: processed.blob,
      name: processed.name,
      w: processed.w,
      h: processed.h
    });

    return { id, entry, persisted };
  }

  async function getImageAsset(id) {
    if (!id) return null;
    if (imageCache.has(id)) return imageCache.get(id);

    const record = await idbGet(id);
    if (!record || !record.blob) return null;

    const url = URL.createObjectURL(record.blob);
    try {
      const img = await decodeImageFromUrl(url);
      const entry = {
        img,
        url,
        w: record.w || img.naturalWidth,
        h: record.h || img.naturalHeight,
        name: record.name || '背景图'
      };
      imageCache.set(id, entry);
      rawBlobCache.set(id, {
        blob: record.blob,
        name: entry.name,
        type: record.blob.type || 'image/jpeg',
        w: entry.w,
        h: entry.h
      });
      return entry;
    } catch (_err) {
      URL.revokeObjectURL(url);
      return null;
    }
  }

  function getCachedImage(id) {
    if (!id) return null;
    return imageCache.get(id) || null;
  }

  async function deleteImageAsset(id) {
    if (!id) return;
    const cached = imageCache.get(id);
    if (cached && cached.url) {
      URL.revokeObjectURL(cached.url);
    }
    imageCache.delete(id);
    rawBlobCache.delete(id);
    await idbDelete(id);
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('读取二进制失败'));
      reader.readAsDataURL(blob);
    });
  }

  async function exportImageAsDataUrl(id) {
    if (!id) return null;
    let raw = rawBlobCache.get(id);
    if (!raw) {
      const rec = await idbGet(id);
      if (rec && rec.blob) {
        raw = { blob: rec.blob, name: rec.name, w: rec.w, h: rec.h };
      }
    }
    if (!raw || !raw.blob) return null;
    const dataUrl = await blobToDataUrl(raw.blob);
    return { id, name: raw.name || '背景图', w: raw.w, h: raw.h, dataUrl };
  }

  async function restoreImageFromDataUrl(item) {
    if (!item || !item.dataUrl || !item.id) return null;
    const res = await fetch(item.dataUrl);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const img = await decodeImageFromUrl(url);
    const entry = { img, url, w: item.w || img.naturalWidth, h: item.h || img.naturalHeight, name: item.name || '背景图' };
    imageCache.set(item.id, entry);
    rawBlobCache.set(item.id, { blob, name: entry.name, type: blob.type || 'image/jpeg', w: entry.w, h: entry.h });
    await idbPut({ id: item.id, kind: 'image', blob, name: entry.name, w: entry.w, h: entry.h });
    return entry;
  }

  const CUSTOM_FONT_ID = 'custom_font_primary';
  const CUSTOM_FONT_FAMILY = 'JingyueUserCustomFont';

  async function saveCustomFontFile(file) {
    const buffer = await file.arrayBuffer();
    const cleanName = (file.name || '本地字体').replace(/\.(ttf|otf|woff2?)$/i, '').slice(0, 18);
    const fontFace = new FontFace(CUSTOM_FONT_FAMILY, buffer);
    const loaded = await fontFace.load();
    for (const f of document.fonts) {
      if (f.family.replace(/["']/g, '') === CUSTOM_FONT_FAMILY) {
        document.fonts.delete(f);
      }
    }
    document.fonts.add(loaded);

    const persisted = await idbPut({
      id: CUSTOM_FONT_ID,
      kind: 'font',
      buffer,
      name: cleanName
    });
    return { name: cleanName, family: CUSTOM_FONT_FAMILY, persisted };
  }

  async function loadCustomFontFromDB() {
    const record = await idbGet(CUSTOM_FONT_ID);
    if (!record || !record.buffer) return null;
    try {
      const fontFace = new FontFace(CUSTOM_FONT_FAMILY, record.buffer);
      const loaded = await fontFace.load();
      document.fonts.add(loaded);
      return { name: record.name || '自定义字体', family: CUSTOM_FONT_FAMILY };
    } catch (err) {
      console.warn('恢复自定义字体失败:', err);
      return null;
    }
  }

  async function deleteCustomFont() {
    for (const f of document.fonts) {
      if (f.family.replace(/["']/g, '') === CUSTOM_FONT_FAMILY) {
        document.fonts.delete(f);
      }
    }
    await idbDelete(CUSTOM_FONT_ID);
  }

  Jingyue.storage = {
    loadLibrary,
    saveLibrary,
    createSampleDeck,
    normalizeCard,
    normalizeConfig,
    normalizeDeck,
    normalizePreset,
    collectAllReferencedImageIds,
    saveImageAsset,
    getImageAsset,
    getCachedImage,
    deleteImageAsset,
    exportImageAsDataUrl,
    restoreImageFromDataUrl,
    saveCustomFontFile,
    loadCustomFontFromDB,
    deleteCustomFont,
    isIdbAvailable: () => idbAvailable
  };
})(window);
