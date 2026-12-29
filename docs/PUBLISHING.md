# 《钓鱼城·折鞭》发布评估与全平台发布记录（PUBLISHING）

> 记录时间：2026-12-28（北京时间）。
> 冻结发布包 `release/diaoyu-fortress-web.zip`（27,642,166 B，SHA-256 `e034981768a4e02b6d21901e2e858afa01c7a0504a17e1bab07a069d8f659bc2`）全程未修改；主版本源码、玩法数值与已验收内容未改动，平台专用包仅做打包、资源压缩、容器/画布适配与离线化处理。
> 发布账号：GitHub `FunkyGod`、TapTap 开发者平台 `588792`「猫咪不吃愚的taptap工作室」、TapTap Play、小红书（redapp `thirdAgent`）、抖音小站 CLI、Cloudflare `funkygod.vip`。
> 按用户 2026-12-27 明确要求：**B站 Toy 本次不发布、不适配、不登录、不授权、不提审，也不为白名单打扰用户**。

## 一、发布前评估结论

**结论：通过，无阻断问题；平台适配项已自行处理，未改动已验收核心内容。**

| 维度 | 评估结论 | 处理 |
| --- | --- | --- |
| 合规与题材 | 1259 年钓鱼城之战为合家欢 Q 版幻想演绎；无血腥、无断肢、无赌博、无充值、无广告、无联网依赖、无账号采集；单局 3 分钟、竖屏、全年龄向 | 对外简介/开发者的话明确写「Q 版合家欢、历史幻想演绎、无血腥」；不篡改已验收角色、数值与文案；历史小笺按通行叙述 |
| 版权与素材 | 原画/3D 模型为本项目团队制作或自制原稿加工，来源登记在 `art/MANIFEST.md`；运行时唯一第三方库为 three.js（MIT）；无外部字体、无第三方音频素材 | 仓库新增 `LICENSE`（MIT）与 `THIRD_PARTY_NOTICES.md`；抖音/小红书字体子集来自 Noto Sans SC（OFL），附 `OFL-NotoSansSC.txt` |
| 隐私与数据 | 纯静态离线；无账号、无后端、无统计/广告 SDK、无外链；仅用 `localStorage` 保存最佳战绩、教学标记与静音设置（全部 try/catch 兜底） | TapTap 隐私声明按实际选「不处理个人信息」，包体扫描 report `state_partial`（alias_limit/module_dependencies，人工确认无网络请求），已提交审核（audit `50594`，审核中）；AI 接入声明 `provide_aigc_service=false`（开发期使用 AI 辅助制作素材不算接入，audit `545772`，审核中）；适龄 12+（audit `545772`，审核中） |
| 包体与平台规范 | 冻结包 26.36 MiB，满足静态托管；各平台按各自限制另做适配（见下） | TapTap 开发者 H5 包 14.75 MB（移除运行时未使用的 1024 原图 PNG 与 `maiya_hd.glb`）；TapTap Play 22.58 MiB（移除 manifest/sw、未使用资源，首屏估算 481 KB < 1.5 MiB）；小红书 1.76 MiB（< 2 MiB 建议值，硬限 10 MiB）；抖音 7.52 MB（< 50 MiB） |
| 可玩性与移动端 | 单元测试 22/22、浏览器 E2E 148/148、发布包冒烟 4/4；390×844 基准、360×640 小屏、桌面与横屏提示均已验收 | 各平台适配包另做 390×844 / 320×568 无头验收与平台自检；真机触控/声音/PWA 安装仍未测（沿用来源任务边界） |
| 平台内容预审 | TapTap 宣传图预审首次因「多余文案 + 标题不完整」被拒；第二次因横幅拼图感被拒 | 方图改为完整标题「钓鱼城·折鞭」无多余文案；横幅改为整幅 16:9 主视觉裁切（五守军 + 城楼）仅叠加完整标题；第三次 `precheck-review` `preaudit_status=passed`、`blockers=[]` |

## 二、平台发布结果总览

| 平台 | 真实状态 | 作品 ID / 版本 | 链接 | 产物 / 说明 |
| --- | --- | --- | --- | --- |
| TapTap Play（社区版） | ✅ 已上线（live） | game `u-wau8hk5wnx`，code `h48ppj`，快照 `2502e5e37b1811fd2d9e` | https://play.taptap.com/p/h48ppj-diaoyu-fortress | `publish/taptap-play/`（148 文件，23,678,469 B）；`check_game` ok、0 block、2 warn（无自动演示、localStorage 静态扫描；桥接层已提供 feedStore shim）；`publish_game(public:true)` 成功，`status=live` |
| TapTap 开发者平台 | ✅ 已上线 | app `1224030`，版本 `V-20261228`（version_id / audit_id `1615393`） | 商店页 https://www.taptap.cn/app/1224030 （HTTP 200）；资料页 https://developer.taptap.cn/v3/588792/app/1224030/store/update | H5 包 `publish/taptap-platform/diaoyu-fortress-h5.zip`（14,751,032 B，133 条目，sha256 `f7f04c6688a47f9d00ff81edc7f4af1f8a9f179100296d81c9b0f9c17216cd4e`；h5VersionId `1022625`、h5PackageId `400481`、artifactId `454385`）；`precheck-review` passed、blockers=[]；`submit-review --yes` 回执 `status=reviewing` |
| 小红书小工具 | ✅ 已发布 | appId `6b31d182f739ae0015d53c2f`，version `1.0.0`，status `2`「已发布」，rejectReason 为空 | 预览/正式由小红书站内分发 | ZIP `publish/diaoyu-fortress-xhs-1.0.0.zip`（1,842,461 B，119 文件，md5 `0d822e184a1fee2778e0f629f4fab0aa`，sha256 `8aca67f15795bced0093839567d64075140b9e30e03d0fde6314964d72784316`）；`audit_artifact.py` 目录与 ZIP 均 PASS（0 warning）；按用户授权直接 `submit --confirm`（无需等待扫码确认） |
| 抖音小站 | ✅ 已投稿·审核中 | task_id `7724152949898939171`，app_id `ttaa10dcad3538c07221`，version `0.0.1` | 作品页 https://creator.douyin.com/doubridge/?task_id=7724152949898939171 | 工程 `publish/douyin/`；ZIP `publish/douyin/.douyin-interact-bridge-cli/douyin-interact-content.zip`（7,523,362 B，sha256 `2a508c7243dc97fecf0a1850cfa3a6f51fc6ce009e5b1b3751dbe0cfc9d5af6b`）；`check` 0 error / 9 warning；最终 ZIP 双 DPR 操作自检 6 步全部 passed + 独立详情冷启动 passed；首屏样式校验 stage 3；门户勾选协议并点击「发布到抖音」，CLI `status` 回读 `publish_status=2`「已投稿」、`published_at=2026-12-28T03:31:30.213Z` |
| Cloudflare Pages | ✅ 已部署 | 项目 `diaoyu-fortress`，部署 `6f1e77b8`（commit `b69fe1f`） | https://diaoyu-fortress.funkygod.vip/ （自定义域已验证 HTTP 200）；默认域 `diaoyu-fortress.pages.dev` | 连接 GitHub `FunkyGod/diaoyu-fortress` `main` 自动构建（`npm run build` → `dist`，`NODE_VERSION=22`）；queued/initialize/clone/build/deploy 全部 success；无头 Chrome 实测标题、主页加载、1080 主视觉、11 件 3D 模型清单、0 控制台错误 / 0 资源 4xx/5xx |
| GitHub 开源 | ✅ 已开源 | https://github.com/FunkyGod/diaoyu-fortress （MIT） | `main` 分支提交 `b69fe1f`（+ 本发布记录提交） | 已脱敏（无本机用户路径/邮箱/凭据；`.gitignore` 排除 `node_modules/`、`dist/`、`publish/`、`release/*.zip`、`sculta-output/`、`art_samples/`、日志）；含源码、素材、models、docs、测试、发布工具、适配源码与发布记录 |
| B站 Toy | ⏭️ 按用户要求不发布 | - | - | 本次未适配、未登录、未授权、未提审，未为白名单打扰用户 |

## 三、发布素材（`publish/materials/`，不入 Git）

| 素材 | 规格 / 说明 |
| --- | --- |
| `icon-512.png` | 512×512 PNG（81,629 B），使用 `public/icons/icon-512.png` |
| `banner-1920x1080.png` / `.jpg` | 1920×1080，整幅 16:9 主视觉裁切（五守军 + 城楼）+ 仅完整标题「钓鱼城·折鞭」；PNG 2,575,889 B / JPG 477,068 B |
| `square-1440x1440.png` / `.jpg` | 1440×1440，方形主视觉 + 仅完整标题「钓鱼城·折鞭」；PNG 2,759,876 B / JPG 512,782 B |
| `cover-600x800.webp` / `.jpg` | 600×800（3:4）无文字主视觉，TapTap Play 封面；115,708 B / 153,507 B |
| `cover-600x800-xhs.jpg` | 600×800（3:4）小红书封面，含标题；177,053 B |
| `cover-900x1200.jpg` | 900×1200（3:4）抖音封面，含标题；311,749 B |
| `shots/shot-01-menu.png` … `shot-08-gallery-3d.png` | 8 张 780×1688 真实游戏截图（主页、开局部署、中期战斗、Boss 登场、Boss 暴怒、Boss 折鞭、大捷结算、赏兵阁 3D）；TapTap 选用 01/02/03/04/06/07 共 6 张 |
| `gameplay-demo.mp4` | 780×1688，H.264，约 27.3 秒，8.7 MB；真实 Chrome 连续核心玩法（开局点选部署 + 中后期战斗 + Boss 登场/暴怒/折鞭击败），无菜单/结算长占比 |

素材脚本：`scripts/make_materials.py`（图标/封面/宣传图）、`scripts/capture_media.mjs`（真实截图与录屏）。

## 四、各平台适配明细

### 1. TapTap Play（社区版）
- 构建：`node scripts/build_taptap_play.mjs` → `publish/taptap-play/`（148 文件，23,678,469 B）。
- 改动：移除 `manifest.webmanifest` / `sw.js` 与 Service Worker 注册；移除运行时未使用的 `assets/art/sprites/*.png`（约 12 MB）与 `assets/models/maiya_hd.glb`（2.5 MB）；注入 `tap-host-bridge.js`（localStorage→feedStore 兼容层、`--tap-t/b/r/l` 安全区映射、ready/state 心跳）与安全区 CSS；`game.json`（标题「钓鱼城 · 折鞭」、slug `diaoyu-fortress`、category `strategy`、tags 4 个、orientation portrait、`ai:false`、`devModel:"undisclosed"`、`cover.webp`）与 14 语言 `locales/*.json`。
- 验收：`node scripts/verify_adapter.mjs publish/taptap-play taptap-play` 在 390×844 与 320×568 通过（标题、点选部署、无横向溢出、0 错误/资源失败、0 外部请求）；`check_game` ok、0 block、2 warn（`config.no_demo`、`code.local_storage`，运行时由桥接层 shim 兜底）；首屏估算 481,696 B < 1.5 MiB。
- 发布：`publish_game({public:true})` 成功，`status=live`，快照 `2502e5e37b1811fd2d9e`，公开页 https://play.taptap.com/p/h48ppj-diaoyu-fortress 。

### 2. TapTap 开发者平台
- 新建游戏：`app create` → app_id `1224030`（category `strategy`、package_type `h5`、is_level=false、age_rating 12、author/publisher `FunkyGod`）。
- H5 包：`publish/taptap-platform/diaoyu-fortress-h5.zip`（根目录唯一 `diaoyu-fortress/`，入口 `diaoyu-fortress/index.html`，133 条目，archive_preflight violations=[] warnings=[]，networkRequests=0，screen_orientation=1）；移除未使用 PNG 与 `maiya_hd.glb`。上传回执 h5VersionId `1022625`、h5PackageId `400481`、artifactId `454385`；`select-package` 绑定 main 槽位成功（revision/version_id `1615393`）。
- 素材上传与回填（`app save-changes` 四批，`stale=[]`）：
  - 图标 asset `1852907`（512×512）；横版宣传图 asset `1853238`（1920×1080）；方图 asset `1853165`（1440×1440）；
  - 实机截图 6 张 asset `1852901 / 1852909 / 1852903 / 1852897 / 1852905 / 1852906`（均 780×1688）；
  - 实机录屏 videoId `6375893`（27.3s，780×1688）。
- 资料：简介、开发者的话、首页推荐素材 `BANNER_4`、推荐语「三分钟竖屏守城，击退上帝之鞭！」、小游戏广告关闭（`miniapp_ad_enabled=false`）、Android 发布状态 `4` 正式上线、iOS 发布状态 `0` 正式上线。
- 资质：
  - 隐私声明：`save-mini-app-no-processing-draft` 保存（audit `50594`，快照 `10f518b7…`）；`prepare-privacy-scan` 扫描包体 `1022625`（report_key `21ebf16e…`，state_partial，limitations alias_limit/module_dependencies，人工确认包内无网络请求）；`submit-privacy-review` 成功，`review_state=reviewing`。
  - AI 接入声明：`provide_aigc_service=false`、`package_types:["h5"]`，同时保存 `app_features`（不联网/无内购/无 IP 授权/发布意图 launch）；`save-draft` + `submit` 成功（audit `545772`，review_outcome reviewing）。
  - 适龄分级：12+，`save-age-grade` + `submit-age-grade` 成功（audit `545772`，review_outcome reviewing）。
  - 预检与提审：`prepare-review-snapshot` ready；`precheck-review` → `blockers=[]`、`preaudit_passed=true`、`preaudit_status=passed`；`submit-review --yes` → `audit_id/version_id=1615393`、`status=reviewing`；`list-versions` 回读 `V-20261228`「审核中」。
- 资料页：https://developer.taptap.cn/v3/588792/app/1224030/store/update

### 3. 小红书小工具
- 构建：`node scripts/build_xiaohongshu.mjs` → `publish/xiaohongshu/`（119 文件）与 `publish/diaoyu-fortress-xhs-1.0.0.zip`（1,842,461 B，根目录 `index.html`）。
- 关键改动：Vite 经典 IIFE 打包（`vite.xhs.config.ts`，无 `type=module`、无 import/export、无内联脚本）；`src/game/modelViewer` 构建期替换为占位模块，不打包 Three.js；`assets.ts` 的 manifest `fetch` 改为读取内联经典脚本 `assets/manifest-data.js`，无 fetch/XHR/外链/eval/new Function；移除 `sw.js`、`manifest.webmanifest` 与 SW 注册；全部 WebP 资源压缩（图鉴/徽章/主视觉/模型预览等比缩小与质量压缩；`sprites/*.png`、`maiya_hd.glb` 与全部 GLB 移除）；3D 兵模页保留 11 件静态预览图与说明，核心塔防玩法、56 张图鉴、7 枚徽章、音频合成与全部界面完整保留；CSS 展开 `inset` 并为 `env()` 补 `padding:0` 回退；静态首屏沿用页面自带 `#screen-loading`（JS 执行前即显示「正在点兵备战…」）。
- 审计：`audit_artifact.py publish/xiaohongshu` 与 ZIP 均 `PASS: 119 file(s), 0 warning(s)`；ZIP 1.76 MiB < 2 MiB 建议值。
- 验收：`verify_adapter.mjs publish/xiaohongshu xiaohongshu` 在 390×844 / 320×568 通过（标题、点选部署、无溢出、0 错误/资源失败、0 外部请求）；另无头验证赏兵阁 11 件 3D 静态预览与 7 枚徽章全部加载，0 错误。
- 上传：ZIP fileId `red_app/dKRYR2psLZN9NKuW_BTCWAVS8xFIygxCZKNztw6sc9AyqxU.zip`（md5 `0d822e184a1fee2778e0f629f4fab0aa`）；图标 fileId `red_skill_tool_image/4vwC3reuijd3FQxhgLEI3856kBbza57toaM-IclDHNpJ5vM.png`；封面 fileId `red_skill_tool_image/zJ7F2f_tfL14gk3wvzzjBIAuXFHq83CDDMABqePkrnK0k0I.jpg`。
- 送审：按用户最新授权「小红书直接发，不需要我确认」，`submit --dry-run` 通过后直接 `submit --confirm` 成功，回执 `status: submitted`、appId `6b31d182f739ae0015d53c2f`、version `1.0.0`、status `1`「审核中」；`redapp status` 回查 `status=1`、`rejectReason=""`。类目 `casual_game`，名称「钓鱼城·折鞭」，简介「三分钟竖屏Q版守城塔防」，无额外权限。

### 4. 抖音小站
- 适配工程 `publish/douyin/`（由 `node scripts/build_douyin.mjs` 生成，7.32 MiB 源目录；最终 ZIP 7,523,362 B）。
  - 入口 `index.html`（仅 SDK + 内联 manifest + 游戏引擎包 + 模块 `main.js`）、`openplay.json`（`detailEntry:"scenes/detail.js"`、`orientation/feedOrientation:"portrait"`、`customDetailEntryButton:true`）。
  - `scenes/feed.js`：Feed 沉浸流，全幅主视觉铺满 + 标题/标签/自绘「开始守城 · 进入钓鱼城」主按钮；仅独立单击；按 `safeArea`/`avoidAreas` 居中避让；`dy.deferFeedReady()` 首屏可交互后上报；背景点击有即时波纹。
  - `scenes/detail.js` + `detail/game-bundle.js`：复用原 `GameEngine` 与 `BattleRenderer`（战场、守军、敌军、弹道、特效、Boss 三阶段、伤害飘字与折鞭演出全部保留）；在离屏 Canvas 渲染战场后叠加到主画布，并在同一主画布上绘制全部 HUD、5 张守军卡、守军升级/撤退面板、擂鼓助威、新手教学、波次横幅/提示、Boss 血条、暂停、大捷/失守结算、赏兵阁（56 原画 + 7 徽章 + 11 件 3D 静态预览）与作战要诀；支持点选/拖拽部署、升级/撤退、暂停/重开、返回主页。
  - 资源：全部 `.webp` 转为 PNG/JPG（透明立绘/头像/图鉴/徽章 PNG，主视觉/战场/模型预览 JPG，均按显示尺寸压缩）；3D 兵模改为静态预览（不打包 Three.js/GLB）；manifest 内联到 `assets/manifest-data.js`，资源加载不发起网络请求；中文字体子集 `fonts/NotoSansSC-Subset.otf`（940 字，207 KB，Noto Sans SC OFL，附许可文件）。
  - 云存档：最佳战绩与教学标记走 `dy.loadArchive` / `dy.saveArchive`（合并最大星级/城防，节流保存，失败不影响游玩）；无 localStorage、无运行时音频合成（本平台版本静音，避免 `common.runtime-audio` 阻断与 MP3 离线渲染差异）、无外链、无 DOM 交互控件、无业务弹窗浮层。
- 校验：`douyin-interact-bridge-cli check publish/douyin --json` → `ok:true`、`errors:0`、9 warnings（模板/SDK 的 `api.escape`、`api.runtime-filtered`、`api.ignored`、`canvas2d.android-unavailable`、`perf.three-lifecycle-pause-no-resume` 等提示，均不阻断）。
- 打包与无头自检（最终 ZIP）：
  - `preview ZIP --actions publish/douyin-verify/actions.json --dpr both --evidence publish/douyin-verify/actions-try`：DPR1 与 DPR2 的 `startup/round_trip/actions` 全部 passed；6 步用例：Feed 点击自绘入口进入详情 → 点击开始守城（区域变化 0.83）→ 点击连弩手卡牌（0.27）→ 点击 0 号棋位部署（0.05，军饷 180→120、守军落位）→ 点击暂停（0.83）→ 点击继续守城（0.79）；所有阶段非黑/纯色门禁通过。
  - `preview ZIP --scene detail --dpr 1 --evidence publish/douyin-verify/detail-final`：独立详情冷启动 `startup=passed`、`non_black_ratio=0.999`。
  - 说明：门户 iframe 浏览器预览提示「预览 2 分钟内未显示互动内容画面」，但 CLI 无头自检与首屏样式校验 stage 3 均通过（与历史项目一致的浏览器 iframe 环境差异）；模拟器通过不等于真机通过。
- 上传与投稿：标题「钓鱼城·折鞭」，封面 `publish/materials/cover-900x1200.jpg`，首屏 `publish/douyin-verify/actions-try/dpr-1-feed-first-screen.png`；`upload` 返回 task_id `7724152949898939171`、app_id `ttaa10dcad3538c07221`、版本 `0.0.1`、平台处理「处理成功」、首屏样式校验 stage 3 通过；门户勾选《抖音小站服务协议》并点击「发布到抖音」，CLI `status` 回读 `publish_status=2`「已投稿」、`published_at=2026-12-28T03:31:30.213Z`。审核结果请在创作者中心「内容管理」查看，不以 `published` 字段推断审核通过。

### 5. Cloudflare Pages
- 项目 `diaoyu-fortress`（id `04e72403-a594-4cc0-ac5b-90b7d01c286c`，账户 `10be1d93655424fcd323ee3b7b65da2c`），连接 GitHub `FunkyGod/diaoyu-fortress` 的 `main` 分支自动构建：构建命令 `npm run build`，输出目录 `dist`，`NODE_VERSION=22`。
- 首次部署 `6f1e77b8-1164-44e7-ab54-6cf565740392`（short `6f1e77b8`，commit `b69fe1f`）：queued/initialize/clone_repo/build/deploy 全部 success。
- 自定义域 `diaoyu-fortress.funkygod.vip`：Pages 域名已添加；DNS CNAME `diaoyu-fortress` → `diaoyu-fortress.pages.dev`（proxied，record `dedbdbb7c9f38e340edc3fefc41f128d`）；`https://diaoyu-fortress.funkygod.vip/` 无头 Chrome 实测 HTTP 200、标题《钓鱼城 · 折鞭 — 三分钟竖屏塔防》、主页加载、1080 主视觉、11 件 3D 模型清单、0 控制台错误 / 0 资源 4xx/5xx。
- 默认域 `diaoyu-fortress.pages.dev` 本机网络解析/连接失败（未作为验收依据），自定义域已验证。

### 6. GitHub 开源
- 仓库：https://github.com/FunkyGod/diaoyu-fortress （public，MIT，作者 FunkyGod）；主分支 `main`，首个提交 `b69fe1f`（feat: 钓鱼城·折鞭 v1.0.0 三分钟竖屏 Q 版守城塔防），本发布记录为后续文档提交。
- 内容：`src/`（含 `src/douyin/` 抖音适配场景）、`index.html`、`public/`（56 图鉴、徽章、主视觉、11 件 GLB、图标、PWA manifest/sw）、`art/`（原画/模型源文件与 `MANIFEST.md`）、`docs/`（验收、策略、开发指南、数值、截图与本发布记录）、`tests/`、`scripts/`（E2E、布局审计、发布素材/适配构建/压缩脚本）、`release/`（`serve.mjs`/`play.bat`/使用说明，不含 zip）、`README.md`、`LICENSE`、`THIRD_PARTY_NOTICES.md`、`vite.xhs.config.ts`。
- 脱敏：已扫描确认无本机用户目录路径、邮箱或凭据；文档中的 Chrome 本机默认路径改为通用表述；`.gitignore` 排除 `node_modules/`、`dist/`、`publish/`、`release/*.zip`、`sculta-output/`、`art_samples/`、`.tmp/`、日志与临时文件；不包含发布产物与冻结 zip。

### 7. B站 Toy
- 按用户 2026-12-27 明确要求「B站 Toy 暂不发布任何游戏」：本次未做适配、未登录/授权、未提审，也未为白名单打扰用户。

## 五、验收与已知限制

- 冻结发布包 `release/diaoyu-fortress-web.zip` 未修改（SHA-256 `e034981768a4e02b6d21901e2e858afa01c7a0504a17e1bab07a069d8f659bc2`）；来源任务验收：单元测试 22/22、浏览器 E2E 148/148、发布包冒烟 4/4。
- 适配包验收：TapTap Play 与小红书 390×844 / 320×568 无头全流程通过；抖音最终 ZIP 双 DPR 6 步用例 + Feed↔详情往返 + 独立详情冷启动通过；Cloudflare 线上无头验证通过。
- **小红书差异**：为满足 10 MiB 硬限与离线容器限制，ZIP 压缩至 1.76 MiB；移除了 Three.js 与 GLB，赏兵阁 3D 页保留 11 件静态预览图与说明，核心塔防、56 张图鉴、7 枚徽章、音效/BGM 与全部界面保留；图鉴/主视觉/徽章按显示尺寸压缩（图鉴 192px、徽章 256px、主视觉 720×1280）；CSS 仅展开 `inset` 与补 `env()` 回退，Chrome 61 下 flex `gap`/`aspect-ratio` 等现代属性未做逐项 polyfill（需真机/旧 WebView 复核）。
- **抖音差异**：为保证 Canvas 容器兼容与 0 error，本平台版本静音（未移植 Web Audio 合成音效/BGM）；赏兵阁 3D 页为静态预览；界面全部改为画布绘制（无 DOM 控件）；使用 `dy` 云存档保存最佳战绩/教学标记；`canvas2d.android-unavailable` 提示渲染器个别 `ctx.filter` 效果在部分 Android 真机可能不生效（不影响玩法逻辑）。
- **审核状态**：TapTap 开发者平台 `V-20261228`（audit `1615393`）审核中；小红书 `1.0.0`（appId `6b31d182f739ae0015d53c2f`）审核中；抖音小站 task `7724152949898939171` 已投稿等待平台审核（结果在创作者中心「内容管理」查看）。审核中不等同于已上线/已发布。
- **真机未测**：沿用来源任务边界——未在真实 iPhone/Android 上测试触控延迟、声音、PWA 安装与安全区；抖音/小红书模拟器通过不代表真机通过。
- **TapTap Play 提示**：仅保留 2 条非阻断 warn（无自动演示、localStorage 静态扫描；桥接层已 shim）。

## 六、用户需操作 / 阻塞项

1. **无需用户立即操作**；本次未遇登录/扫码/刷脸/实名/缴费阻塞，也未触发 TapTap 首次发布额度限制。
2. 等待 TapTap 开发者平台 `1224030` 审核结果（商店页 https://www.taptap.cn/app/1224030 ）。
3. 等待小红书小工具 appId `6b31d182f739ae0015d53c2f` 审核结果（`redapp status` 可查）。
4. 等待抖音小站 task `7724152949898939171` 平台审核结果（创作者中心「内容管理」）。
5. B站 Toy 按用户要求本次不发布，无需任何操作。

## 七、复现命令

```bash
# 发布素材（图标/封面/宣传图/截图/录屏）
python scripts/make_materials.py
node scripts/capture_media.mjs

# TapTap Play 适配包
node scripts/build_taptap_play.mjs
node scripts/verify_adapter.mjs publish/taptap-play taptap-play

# TapTap 开发者 H5 包
python -c "import os,zipfile; ..."   # 见发布记录：dist/ 去掉 sprites/*.png 与 maiya_hd.glb，根目录 diaoyu-fortress/

# 小红书小工具离线 ZIP
node scripts/build_xiaohongshu.mjs
python C:/Users/11316/.agents/skills/minitool-zip-builder/scripts/audit_artifact.py publish/xiaohongshu
node scripts/verify_adapter.mjs publish/xiaohongshu xiaohongshu

# 抖音小站工程与 ZIP
node scripts/build_douyin.mjs
douyin-interact-bridge-cli check publish/douyin --json
douyin-interact-bridge-cli pack publish/douyin --json
douyin-interact-bridge-cli preview publish/douyin/.douyin-interact-bridge-cli/douyin-interact-content.zip --json --no-open --port 0 --selftest-browser auto --actions publish/douyin-verify/actions.json --evidence publish/douyin-verify/actions-try
douyin-interact-bridge-cli preview publish/douyin/.douyin-interact-bridge-cli/douyin-interact-content.zip --json --no-open --port 0 --selftest-browser auto --scene detail --evidence publish/douyin-verify/detail-final
```


### 2026-12-28 18:00（北京时间）回查：TapTap 开发者平台与小红书均已上线

- TapTap 开发者平台：`get-version` 回读 app `1224030` 版本 `V-20261228`（version_id `1615393`）`status=online`「已上线」，日志 `review_approved` + `published` 时间 1798434443（北京时间 2026-12-28 13:07:23）；商店页 https://www.taptap.cn/app/1224030 HTTP 200。
- 小红书小工具：appId `6b31d182f739ae0015d53c2f` v1.0.0 `status=2`「已发布」，`rejectReason` 为空。
- 抖音小站：task `7724152949898939171` 仍处理成功/已投稿（0.0.1）。
- TapTap Play、Cloudflare Pages（diaoyu-fortress.funkygod.vip）、GitHub 均 HTTP 200。

### 2026-12-29 22:20（北京时间）：TapTap 开发者平台 H5 接入可选激励视频广告（草稿 V-20261229 审核中）

> 用户全权授权在 TapTap H5 接入玩家自愿激励广告：全部游戏始终免费，不强制广告、不阻断游玩；仅 TapTap 开发者平台 H5 包启用，其它平台包与冻结发布包保持不变。

- **官方接入依据**：执行 `taptap-cli development docs --sources ads`、`taptap-cli development docs ads`、`taptap-cli development integrate ads --check --app-id 1224030 --dev-id 588792`、`taptap-cli development template ad-manager --app-id 1224030 --dev-id 588792`。结果为 `check_status=completed`、`ads.status=active`、`selected_space_id=1065042`、`ad_spaces=[1065044(横屏),1065042(竖屏)]`、app 发布状态 `online`；按官方 JS/H5 示例与模板约定使用 `tap.createRewardedVideoAd({ adUnitId: '1065042', orientation: 'portrait' })`，仅 `onClose` 的 `isEnded === true` 发奖，错误码统一 `Number(err.errCode ?? err.errno)` 读取。
- **功能实现**：新增 `src/taptapAds.ts`（仅 `TAPTAP_ADS=1` 构建由 `src/app.ts` 动态加载；默认/其它平台构建经 `__TAPTAP_ADS__` 常量折叠完全剔除），主页新增玩家主动点击的「看视频领每日军饷 +100（自愿）」按钮；完整观看后下一局开局军饷 180→280，每日一次（`localStorage` 键 `diaoyu_tap_ad_daily_v1`，内存兜底），不自动弹出、不阻断主线；提前退出不发奖，无 SDK/加载失败/展示失败/异常均友好提示且游戏照常进行。发布资料同步去掉「无广告」并注明自愿激励视频。
- **构建与产物**：新增 `scripts/build_taptap_platform.mjs`（先 `tsc --noEmit`，再 `TAPTAP_ADS=1 vite build`，整理为唯一根目录 `diaoyu-fortress/`，移除运行时未使用的 `sprites/*.png` 与 `maiya_hd.glb`，打包根目录 `diaoyu-fortress/`）。新 H5 包 `publish/taptap-platform/diaoyu-fortress-h5.zip`：134 条目、14,753,205 B、sha256 `2e47b399c488d25577b38581f78be0917a63fdf1913ad6cfca1a8cf744c02591`；`archive_preflight` entry_count 134、entrypoint `diaoyu-fortress/index.html`、violations=`[]`、warnings=`[]`。包内真实广告代码位于 `assets/taptapAds-DxeBg4fk.js`（含 `createRewardedVideoAd`、`1065042`、每日军饷入口文案）；默认/其它平台构建扫描无上述广告关键字。
- **上传与绑包**：`upload-h5-package` 回执 h5VersionId `1055676`、h5PackageId `418672`、artifactId `474039`、packageSize 14,753,205 B、screenOrientation 1；`select-package` 绑定 main 槽位成功（package_id `1055676`，revision/version_id `1639251`）。
- **草稿与开关回读**：`app create-draft` 基于线上 `1615393` 创建草稿 `V-20261229`（version_id/revision `1639251`）。`get-module package` 读取 `miniapp_ad_enabled.current_value="false"`，`save-changes`（idempotency-key `tt-ad-changes-20261229`，dry-run→`--yes`）置为 `"true"` 并同步更新 `description`，回执 `updated_fields=[miniapp_ad_enabled, description]`、`stale=[]`；再次 `get-module package` 回读 `current_value="true"`（revision 1639251）。
- **预检与提审**：`prepare-review-snapshot` status=`ready`；`precheck-review` → `blockers=[]`、`preaudit_passed=true`、`preaudit_status=passed`，仅 1 条既有非阻断 warning `QUALIFICATION_FACTS_UNCONFIRMED(has_ai_content)`；`submit-review --yes`（release_schedule immediate，idempotency-key `tt-ad-submit-20261229`）回执 `audit_id=1639251`、`version_id=1639251`、`status=reviewing`。`get-version V-20261229` 回读 `status=reviewing`「审核中」，日志 `draft_created`、`review_submitted`。
- **线上现状（未上线，不得称有收益）**：当前线上仍是 `V-20261228`（`1615393`、h5 package `400481`、miniapp version `1022625`，对应关闭广告的旧包）；新广告包 `V-20261229` 审核中，尚未生效、尚无广告收益。`get-mini-app-info` 回读 `app_publish_status=online`、当前审核 `reviewing`，已上线版本 `V-20261228` 仍为旧资料。
- **本地验证**：`npm test` 22/22 通过；`node scripts/verify_adapter.mjs .tmp/taptap-platform-stage/diaoyu-fortress taptap-platform` 在 390×844 / 320×568 全部 PASS（标题、点选部署、无溢出、0 错误/外部请求）；专项 Playwright 验证全部 PASS：无 SDK 点击友好降级且主线 180 军饷正常、完整观看传入 1065042/portrait 后下一局 280、每日一次刷新持久化、重新开局不重复发奖、提前取消不发奖、load/show/error 失败均不发奖不崩且主线正常。冻结发布包 `release/diaoyu-fortress-web.zip` 仍为 27,642,166 B / sha256 `e034981768a4e02b6d21901e2e858afa01c7a0504a17e1bab07a069d8f659bc2`；TapTap Play、小红书（含 ZIP）、抖音（含 ZIP）产物未改动且扫描无广告代码。
- **复现/检查命令**：`node scripts/build_taptap_platform.mjs`；`taptap-cli development integrate ads --check --app-id 1224030 --dev-id 588792`；`taptap-cli app get-module --dev-id 588792 --app-id 1224030 --data '{"module_id":"package"}'`；`taptap-cli app list-versions --dev-id 588792 --app-id 1224030`。


### 2026-12-30 07:35（北京时间）回查

- 《钓鱼城·折鞭》TapTap 开发者平台 V-20261229（audit 1639251，含激励视频广告）已上线；TapTap Play/Cloudflare/GitHub 正常；小红书已发布；抖音仍已投稿。
