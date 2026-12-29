# 静阅 · 卡片工坊 — 产品说明与代码分区索引

本文档描述「静阅 · 卡片工坊」当前版本的产品结构、核心规则与代码分区行号索引，便于日常维护时按功能模块精准读取文件、减少上下文开销。

---

## 一、产品概述与页面结构

「静阅 · 卡片工坊」是一款零构建、零后端、本地优先的中文语录卡片制作工具。所有资源以普通脚本顺序挂载于全局命名空间 `window.Jingyue`，直接双击 `index.html`（`file://` 协议）即可离线运行。

### 工作台分区

桌面端采用**三栏工作台 + 底部悬浮工具坞**结构：

1. **顶部导航栏**
   - 左侧：当前合集名称与卡片总数。
   - 中间：「我的合集」弹窗入口、「卡片列表」右侧抽屉入口（带当前页码角标）。
   - 右侧：「复制配文」「打包 ZIP」「复制图片」「导出 PNG」。窄屏下「复制图片」收敛为纯图标按钮。
2. **左侧编辑栏（可拖拽调宽）**
   - 桌面端默认宽度 `310px`（`1320px` 以上为 `328px`），右边缘配有可拖拽分隔条，调节范围 `240px–560px`（自动为中央舞台与右栏预留最小空间），双击分隔条复位，宽度持久化至 `localStorage`（键名 `jingyue_sidebar_width`）。
   - **版式与卡片操作**：切换「正文卡 / 封面卡」、批量拆卡、新建、复制、删除（支持 Toast 撤销）。
   - **标题 / 眉题输入区**：
     - 正文卡：标签为「顶部眉题 / 标签」，输入框右侧开关控制该眉题在左上角的显隐。
     - 封面卡：标签为「封面主标题」，输入框编辑居中主标题（无右侧开关，留空即隐藏）；左上角分类小字由下方独立的「左上角分类标签」开关控制。
   - **所见即所得微编辑器**：支持选中字句加下划线（`Ctrl+U`）、加粗（`Ctrl+B`）及清除格式，实时统计字数与段数；正文超出卡片安全区时显示溢出提醒条与一键「自动缩小适配」。
   - **角标与底部脚注**：
     - 封面卡显示「左上角分类标签」开关（对应 `deck.category`）。
     - 通用「右上角页码序号」开关（对应 `config.showIndex`）。
     - 「底部脚注」区域包含：标题行（右侧为小字 `单独修改` + 单一拨动开关）、单个文字输入框、以及唯一一组整套共用的对齐方式（`左对齐 / 居中 / 右对齐`）。有非空文本即显示，留空即隐藏；开关关闭时编辑整套脚注（`config.globalFooter`），开关开启时编辑当前卡脚注（`card.footerOverride`）。首次为某卡开启「单独修改」且独立脚注为空时，默认带入当前整套文字便于微调。
   - **底部导出操作**：导出当前合集 Markdown。
3. **中央预览舞台**
   - 居中展示当前卡片 Canvas 预览，背景为柔和暖灰舞台色。
   - **翻页交互**：
     - 画布左右两侧配有轻量圆形翻页箭头（`‹ / ›`，`768px` 以上展示，首/尾页自动置灰禁用，悬停舞台时增强对比度）。
     - 画布支持鼠标与触摸左右拖拽翻页：拖动阻力克制（最大水平位移 `28px`，最低透明度 `0.92`），超过位移阈值或快速轻滑即可切换上/下张卡片。
     - 支持键盘 `←` / `→` 翻页（焦点在输入框内时不触发）。
   - **底部悬浮工具坞（Floating Dock）**
     - 由悬浮胶囊工具栏与两个互斥的向上弹出浮层组成，支持点击外部区域或 `Esc` 键关闭：
     - **页码与跳转**：上一张 / 可输入数字的页码框（回车或失焦跳转至 `1–总数`）/ 向上展开的卡片跳转菜单按钮 / 下一张。
     - **主题色圆点**：7 套视觉预设（`静石 / 暮雾青 / 砚墨夜 / 海盐蓝 / 陶灰 / 弥散光 / 蓝晒印`），单处集中展示。
     - **背景图圆形入口**：位于主题圆点旁。当前无背景图时显示虚线圆圈加 `+` 号，点击直接唤起系统选文件窗口；有背景图时圆圈显示缩略图，点击展开/收起向上浮层，包含作用范围（`整套 / 仅此卡`）、更换/清除、自适应方式（`铺满 / 适应 / 拉伸`）、`原比例`、留白模糊垫底开关、缩放、水平/垂直焦点、柔焦、遮罩颜色预设与浓度。支持直接将图片文件拖入圆圈或浮层上传。
     - **画幅比例**：`3:4`、`1:1`、`9:16`、`4:3` 及按原图匹配后显现的 `原图` 按钮，窄屏下在胶囊内横向滚动操作。
     - **智能适配字号**：星芒图标按钮，按当前卡布局二分测算最佳字号。
4. **右侧视觉速调栏**
   - **模板**：已存模板下拉选择、存模板、删除选中模板。
   - **文字与配色**：常驻 `深墨 / 铅灰 / 纯白 / 暖米` 四个快捷文字色预设（同步搭配协调的细线/眉题色）；右上角 `自定义` 按钮按需展开/收起 `字 / 线 / 底` 三个自由拾色器；`重置` 按钮将配色恢复为当前主题默认值。
   - **字体与字重**：9 款内置字体风格下拉、本地 `.ttf/.otf/.woff/.woff2` 字体导入与移除、4 档字重（`细 / 常规 / 中黑 / 加粗`）。
   - **排版滑杆（双列紧凑网格）**：`字号`（带 `适配` 按钮）、`行距`（步进 `0.02`）、`字距`、`段距`、`边距`、`肌理`（含圆点开关）。
   - **对齐与位置**：明确划分为 `水平对齐`（`两端 / 左 / 中` + `缩进`）与 `垂直位置`（`微偏上 / 居中 / 顶对齐`）。
   - **装饰**：`无 / 细线 / 衬框 / 侧线 / 水印`。
   - **导出清晰度**：`1× 标准 / 1.5× 高清 / 2× 印刷`。

### 弹窗与抽屉

- **我的合集（居中弹窗）**：分类筛选、全文检索直达命中卡片、新建空白合集、载入使用说明、重命名/改分类、复制、删除、导出 Markdown、整库 JSON 备份导出与导入。
- **套卡管理（右侧抽屉）**：浏览整套卡片缩略信息、点击跳转、上下箭头调整顺序、新增卡片、打开批量拆卡。
- **批量拆卡与 CSV 导入（居中双栏弹窗）**：长文按空行 / `---` / 目标字数拆分（支持首行自动识别眉题与首张设为封面卡）；CSV 模板下载、文件上传与右侧实时预检预览，支持追加到当前合集或新建独立合集。
- **配文弹窗**：提取整套卡片正文，支持重新提取与一键复制。
- **确认弹窗与 Toast 轻提示**：危险操作二次确认；单卡删除支持 Toast 内点击「撤销」。

---

## 二、核心排版与渲染规则

- **比例联动字号**：以 `config.fontSize`（默认 `40`）为基准，各类文字按视觉比例同步缩放：
  - 封面主标题：按字数取倍率（`≤6 字` `1.92×`、`7–12 字` `1.68×`、`13–20 字` `1.42×`、`>20 字` `1.18×`），限幅 `28–138px`。
  - 封面副标题：`0.85×`，最低 `18px`。
  - 正文页眉题：`0.55×`，限幅 `16–36px`。
  - 封面左上角分类标签：`0.48×`，限幅 `15–30px`。
  - 右上角序号：`0.50×`，限幅 `15–28px`。
  - 底部脚注：`0.475×`，限幅 `14–26px`。
- **封面卡滑杆联动**：封面主标题行距为 `max(1.12, lineHeight × 0.72)`、段距为 `paraSpacing × 0.55`、字距为 `letterSpacing + 1`；封面副标题直接采用 `lineHeight`、`letterSpacing`、`paraSpacing`；分割线上下间距随 `paraSpacing` 动态伸缩；安全区宽度与高度随 `padding` 实时变化。
- **中文避头尾与连续下划线**：内置 `NO_START`（避头标点）与 `NO_END`（避尾开括号/开引号）禁则；同一行内相邻的 `underline` 字符合并为连续线段绘制，两端对齐拉大字距时不断裂。
- **封面智能适配**：`computeBestFontSize` 区分封面卡与正文卡，各自基于实际高度预算二分求解最佳字号，避免封面主标题溢出。
- **图片与字体持久化**：背景图大于 `2600px` 或超过 `3.5MB` 时先压缩再存入 `IndexedDB`（库名 `jingyue_assets_v1`）；未被引用的图片资源在替换、清除或删除合集时自动回收。

---

## 三、数据模型与存储键

| 存储位置 | 键名 / 库名 | 说明 |
| --- | --- | --- |
| `localStorage` | `jingyue_studio_library_v3` | 合集库 JSON：`{ decks, activeDeckId, presets }`（兼容迁移 `v2` / `v1`） |
| `localStorage` | `jingyue_sidebar_width` | 左侧编辑栏桌面宽度（像素整数） |
| `IndexedDB` | `jingyue_assets_v1` / `assets` | 背景图二进制资产（`kind: 'image'`）与本地自定义字体（`kind: 'font'`） |

### 关键字段

- **Deck（合集）**：`id`、`name`、`category`、`hashtags`、`createdAt`、`updatedAt`、`currentIndex`、`cards[]`、`config`
- **Card（卡片）**：`id`、`type`（`'body' | 'cover'`）、`tag`、`text`、`richHtml`、`footerOverrideEnabled`、`footerOverride`、`bgImageId`
- **Config（视觉与排版配置）**：`font`、`customFontName`、`customFontFamily`、`weight`、`fontSize`、`lineHeight`、`letterSpacing`、`paraSpacing`、`padding`、`align`、`indent`、`valign`、`ratio`、`customRatio`、`showTag`、`showIndex`、`globalFooter`、`footerAlign`、`themeId`、`decor`、`textureOn`、`textureStrength`、`exportScale`、`customColors`、`bgImage`
- **bgImage**：`id`、`scope`、`fit`（`'cover' | 'contain' | 'fill'`）、`containBlurBackdrop`、`scale`、`posX`、`posY`、`overlayColor`、`overlayOpacity`、`blur`

---

## 四、代码分区索引（按文件与行号直读）

### 1. [index.html](file:///d:/佛学/法语卡开发/index.html)（DOM 结构）

| 分区 | 行号范围 | 主要内容 / 关键 ID |
| --- | --- | --- |
| 字体异步引入 | L8–L22 | Google Fonts 与霞鹜文楷 CDN（`media="print"` 非阻塞加载） |
| 顶部导航栏 | L26–L94 | `#headerDeckName`、`#btnOpenLibrary`、`#btnOpenDrawer`、`#btnOpenCopyModal`、`#btnExportZip`、`#btnCopyImg`、`#btnExportOne` |
| 左栏 · 卡片类型与操作 | L99–L121 | `#cardTypeSelector`、`#btnOpenImport`、`#btnNewCard`、`#btnDuplicateCard`、`#btnDeleteCard` |
| 左栏 · 眉题 / 封面标题 | L123–L130 | `#cardTagLabel`、`#toggleTag`、`#cardTagInput` |
| 左栏 · 正文富文本编辑器 | L132–L163 | `#cardEditorLabel`、`#textStats`、`#btnFmtUnderline`、`#btnFmtBold`、`#btnFmtClear`、`#cardRichEditor` |
| 左栏 · 溢出提醒 | L165–L171 | `#overflowAlert`、`#btnAutoFitInline` |
| 左栏 · 角标与脚注 | L173–L215 | `#coverCategoryTagRow`、`#toggleCoverCategoryTag`、`#toggleIndex`、`#toggleFooterOverride`、`#footerTextInput`、`#footerAlignSelector` |
| 左栏宽度分隔条 | L217–L218 | `#sidebarResizer` |
| 中栏 · 预览舞台与箭头 | L220–L232 | `#stagePrevHint`、`#stageWrap`、`#previewCanvas`、`#stageNextHint` |
| 底部 · 卡片跳转浮层 | L234–L243 | `#pageJumpPopover`、`#pageJumpPopoverMeta`、`#pageJumpList` |
| 底部 · 背景图参数浮层 | L245–L336 | `#bgPopover`、`#bgScopeSelector`、`#bgPopoverDrop`、`#bgControlsPanel`、`#bgFitSelector`、`#sliderBg*`、`#colorBgOverlay` |
| 底部 · 悬浮胶囊工具栏 | L338–L386 | `#btnPrevCard`、`#pageJumpInput`、`#pageJumpTotal`、`#btnTogglePageMenu`、`#btnNextCard`、`#pillThemeDots`、`#btnBgCircle`、`#bgImageInput`、`#pillRatios`、`#btnPillSmartFit` |
| 右栏 · 模板 | L390–L415 | `#presetSelect`、`#btnToggleSavePreset`、`#btnDeleteSelectedPreset`、`#savePresetForm` |
| 右栏 · 文字与配色 | L417–L451 | `#btnToggleColors`、`#btnResetThemeColors`、`.ink-preset-btn`、`#customColorBox`、`#colorText`/`#colorAccent`/`#colorBg` |
| 右栏 · 字体与字重 | L453–L472 | `#btnImportFont`、`#btnRemoveCustomFont`、`#fontSelect`、`#weightSelector` |
| 右栏 · 排版双列滑杆 | L474–L533 | `#sliderFontSize`、`#btnSmartFit`、`#sliderLineHeight`、`#sliderLetterSpacing`、`#sliderParaSpacing`、`#sliderPadding`、`#toggleTexture`、`#sliderTextureStrength` |
| 右栏 · 对齐、位置与装饰 | L535–L587 | `#alignSelector`、`#toggleIndent`、`#valignSelector`、`#decorSelector`、`#scaleSelector` |
| 弹窗与抽屉 | L589–L772 | `#libraryOverlay`、`#drawerOverlay`、`#importModalOverlay`、`#copyModalOverlay`、`#confirmOverlay`、`#toastContainer` |

### 2. [css/app.css](file:///d:/佛学/法语卡开发/css/app.css)（样式体系）

| 分区 | 行号范围 | 主要内容 |
| --- | --- | --- |
| 设计变量与基础重置 | L1–L116 | 颜色/圆角/阴影/动效 Token、滚动条样式 |
| 壳层与顶部导航 | L117–L203 | `.app-shell`、`.studio-header`、品牌与操作组 |
| 通用按钮与图标 | L204–L396 | `.btn*`、`.icon-btn` |
| 主体分栏与分段条 | L397–L495 | `.workspace-body`、`.studio-sidebar`、`.segmented-bar` |
| 表单、编辑器、溢出、开关、滑杆 | L496–L804 | `.studio-input`、`.rich-editor*`、`.overflow-banner`、`.studio-switch`、`.studio-slider` |
| 模板 / 上传 / 装饰芯片 | L805–L1178 | `.preset-*`、`.upload-*`、`.decor-chip-row` |
| 精简内容区 & 右侧检查器 | L1179–L1645 | `.switch-inline-*`、`.align-group`、`.ink-preset-*`、`.knob-grid`、`.bg-controls-compact`、`.swatch-input*` |
| 预览舞台与两侧翻页箭头 | L1646–L1745 | `.studio-stage`、`.preview-canvas`、`.stage-nav-arrow` |
| 底部悬浮工具坞与向上浮层 | L1746–L2103 | `.floating-dock`、`.pill-popover`、`.page-jump-*`、`.bg-popover`、`.floating-pill`、`.bg-circle-*` |
| 抽屉、弹窗与 Toast | L2104–L2694 | `.drawer-*`、`.library-*`、`.modal-*`、`.confirm-*`、`.toast-*` |
| 响应式断点与分隔条 | L2695–L2807 | `max-width: 560px` 复制按钮图标化、`min-width: 1024px` 三栏与 `.sidebar-resizer` |

### 3. JavaScript 模块分区

| 文件 | 职责 | 关键函数与行号 |
| --- | --- | --- |
| [js/constants.js](file:///d:/佛学/法语卡开发/js/constants.js) | 常量、内置示例卡、主题、画幅、字体与工厂函数 | `SAMPLE_DECK_CARDS`(L12)、`THEMES`(L105)、`RATIOS`(L245)、`FONT_LIST`(L252)、`DEFAULT_BG_IMAGE`(L318)、`DEFAULT_CONFIG`(L331)、`createBlankCard`(L360)、`createDeck`(L386)、`getFontMeta`(L420)、`getCanvasDimensions`(L433)、`computeMatchedDimensions`(L440) |
| [js/storage.js](file:///d:/佛学/法语卡开发/js/storage.js) | `localStorage` 与 `IndexedDB` 存取、迁移、压缩与字体持久化 | `openDB`/`idb*`(L25–L101)、`normalize*`(L102–L150)、`loadLibrary`(L165)、`saveLibrary`(L240)、`collectAllReferencedImageIds`(L257)、`saveImageAsset`(L321)、`exportImageAsDataUrl`/`restoreImageFromDataUrl`(L405–L431)、`saveCustomFontFile`/`loadCustomFontFromDB`(L435–L478) |
| [js/richtext.js](file:///d:/佛学/法语卡开发/js/richtext.js) | 富文本解析、下划线/加粗序列化与编辑控制器 | `escapeHtml`(L6)、`parseRichToParagraphTokens`(L26)、`serializeTokensToHtml`(L160)、`getCardParagraphTokens`(L194)、`createRichEditorController`(L199) |
| [js/importer.js](file:///d:/佛学/法语卡开发/js/importer.js) | 长文拆卡、CSV 导入模板与解析、配文及 Markdown 生成 | `extractTitleFromChunk`(L6)、`splitByTargetLength`(L38)、`splitLongTextToCards`(L58)、`parseCsvRows`/`parseCsvToCards`(L96–L207)、`generateCsvTemplate`(L208)、`generateSocialCopy`(L222)、`generateDeckMarkdown`(L278) |
| [js/zip.js](file:///d:/佛学/法语卡开发/js/zip.js) | 零依赖 ZIP 打包（支持 UTF-8 文件名） | `crc32`(L16)、`buildZipBytes`(L33)、`createZipBlob`(L120) |
| [js/renderer.js](file:///d:/佛学/法语卡开发/js/renderer.js) | Canvas 排版与绘制引擎（封面 + 正文 + 背景 + 装饰 + 智能适配） | `getNoiseCanvas`(L12)、`computeImageDrawRect`(L46)、`mergeUnderlineRuns`(L72)、`getActiveColors`(L92)、`getEffectiveFooter`(L104)、`getEffectiveBgImageId`(L111)、`layoutParagraphTokens`(L133)、`computeLayout`(L194)、`getSafeArea`(L217)、`renderBackgroundImage`(L257)、`drawTokenBlocks`(L308)、`renderCoverContent`(L396)、`renderCardToCanvas`(L481)、`computeBestFontSize`(L698) |
| [js/app.js](file:///d:/佛学/法语卡开发/js/app.js) | 页面状态管理、UI 同步、事件绑定、浮层/手势/导出调度 | 核心状态与工具(L1–L187)、控件构建与同步：`buildFontControls`(L188)/`buildThemeControls`(L213)/`renderPresetsList`(L241)/`syncBgControlsUI`(L269)/`syncControlsUI`(L354)、合集库(L486–L710)、套卡抽屉(L711–L794)、批量拆卡(L795–L891)、配文弹窗(L892–L904)、导出与备份(L905–L1086)、背景图管理(L1087–L1133)、底部浮层(L1134–L1208)、左栏拖拽调宽(L1209–L1285)、画布手势翻页(L1286–L1380)、自定义字体/适配/切卡(L1381–L1425)、`bindEvents`(L1426)、`init`(L2162) |

---

## 五、高频改动速查表

| 需求类型 | 优先查看位置 |
| --- | --- |
| 调整字号比例、行距、边距、封面布局或眉题/脚注绘制 | `js/renderer.js` L391–L784 |
| 新增/修改内置主题配色、字体列表或画幅预设 | `js/constants.js` L105–L317 |
| 调整背景图铺满/适应/柔焦/遮罩绘制 | `js/renderer.js` L46–L71、L257–L307 |
| 调整底部圆形 `+` 背景图入口与向上浮层 | `index.html` L245–L386、`css/app.css` L1746–L2103、`js/app.js` L269–L353、L1087–L1208 |
| 调整左下角脚注、眉题或封面主标题开关逻辑 | `index.html` L123–L215、`js/renderer.js` L104–L110、`js/app.js` L354–L485、L1426–L1560 |
| 调整右侧文字颜色预设与 `字/线/底` 折叠面板 | `index.html` L417–L451、`css/app.css` L1250–L1360、`js/app.js` L450–L485 |
| 调整左栏拖拽宽度范围或画布拖动阻力/两侧箭头 | `css/app.css` L1646–L1745、L2695–L2807、`js/app.js` L1209–L1380 |
| 调整长文拆卡、CSV 模板或配文导出格式 | `js/importer.js` 全文、`js/app.js` L795–L904 |
| 调整导出 PNG / 复制图片 / ZIP / JSON 备份 | `js/app.js` L905–L1086、`js/zip.js` 全文 |
