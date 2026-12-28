# 钓鱼城·上帝之鞭　角色与器械美术

## 角色

角色原稿放在 art/sources/。每行四个姿态，先后为整装、出阵、警戒和欢庆。投石兵与连弩手采用可编辑的矢量造型。其余十类由原画图集拆分，单格约 444 × 444 像素，再统一排入 1024 × 1024 透明画布。放大不增加原始细节。

| 文件 | 原稿尺寸 | 上行与下行 |
| --- | --- | --- |
| defenders.svg | 4096 × 2048 | 连弩手、投石兵 |
| oil.png | 1774 × 887 | 火油兵、神臂弩 |
| drums.png | 1774 × 887 | 战鼓手、长生天萨满 |
| riders.png | 1774 × 887 | 轻骑斥候、铁盾骑兵 |
| bows.png | 1774 × 887 | 弓骑手、怯薛重骑 |
| boss.png | 1774 × 887 | 攻城冲车、蒙哥大汗 |

art/characters/ 包含下表 48 个 1024 × 1024 RGBA PNG。art/lineup.png 是 1152 × 864 角色总览。游戏运行目录为 public/assets/art/，sprites/<资源键>.webp 为 256 × 256 战场图，sprites/<资源键>.png 另备首款 1024 × 1024 原图，portraits/<资源键>.webp 为 144 × 144 小图，gallery/<资源键>_1.webp 至 _4.webp 为 256 × 256 图鉴。manifest.json 按 src/game/assets.ts 的 ArtManifest 结构登记 5 类守军、7 类敌军和三件模型。

| 用途 | 透明立绘文件 | 资源键 |
| --- | --- | --- |
| 连弩手 | unit_crossbow_1.png、unit_crossbow_2.png、unit_crossbow_3.png、unit_crossbow_4.png | unit_crossbow |
| 投石兵 | unit_catapult_1.png、unit_catapult_2.png、unit_catapult_3.png、unit_catapult_4.png | unit_catapult |
| 火油兵 | unit_fire_1.png、unit_fire_2.png、unit_fire_3.png、unit_fire_4.png | unit_fire |
| 神臂弩 | unit_heavy_1.png、unit_heavy_2.png、unit_heavy_3.png、unit_heavy_4.png | unit_heavy |
| 战鼓手 | unit_drummer_1.png、unit_drummer_2.png、unit_drummer_3.png、unit_drummer_4.png | unit_drummer |
| 轻骑斥候 | enemy_light_1.png、enemy_light_2.png、enemy_light_3.png、enemy_light_4.png | enemy_light |
| 铁盾骑兵 | enemy_shield_1.png、enemy_shield_2.png、enemy_shield_3.png、enemy_shield_4.png | enemy_shield |
| 弓骑手 | enemy_archer_1.png、enemy_archer_2.png、enemy_archer_3.png、enemy_archer_4.png | enemy_archer |
| 攻城冲车 | enemy_ram_1.png、enemy_ram_2.png、enemy_ram_3.png、enemy_ram_4.png | enemy_ram |
| 长生天萨满 | enemy_shaman_1.png、enemy_shaman_2.png、enemy_shaman_3.png、enemy_shaman_4.png | enemy_shaman |
| 怯薛重骑 | enemy_elite_1.png、enemy_elite_2.png、enemy_elite_3.png、enemy_elite_4.png | enemy_elite |
| 蒙哥大汗 | enemy_boss_1.png、enemy_boss_2.png、enemy_boss_3.png、enemy_boss_4.png | enemy_boss |

## 战场

art/sources/diaoyu_pass.png 是 941 × 1672 的山道原画。public/assets/art/battle_bg.jpg 为 1080 × 1920 的 9∶16 运行版，登记为 battle。左上方进谷、中央留空、底部城楼。建议保持横向全幅，顶部入口约在横向 20%，城门中心在纵向 91% 左右，程序仍需绘制山道和棋位。封面、胜负和剧情图由主程序另行管理。

## 三维资源

以下 glTF 均为米制、Y 轴向上、朝向 +Z，位于 public/assets/models/。

| 模型 | 三角面 | 动作 | 预览与用途 |
| --- | --- | --- | --- |
| maiya.glb | 23,016 | Idle、Walk、Trot、Hello | maiya.png，480 × 420，22 骨骼、单材质草原小马 |
| maiya_hd.glb | 83,448 | 同上 | art/models/Maiya_3D.png，1500 × 1350，展示用细节版 |
| ram.glb | 9,760 | Charge，1.6 秒 | ram.png，768 × 768，四轮旋转与撞头伸缩 |
| drum.glb | 23,224 | Beat，1.2 秒 | drum.png，768 × 768，两只鼓槌轮流敲击 |

麦芽原画是 art/sources/Maiya_Concept.png，1536 × 1024。art/models/Maiya.blend 和 make_pony.py 为可编辑源文件。Walk 和 Trot 是原地循环，匹配移动速度分别为每秒 0.60 米和 1.275 米，需按缩放和播放倍率修正。麦芽未装配骑手。

冲车和战鼓是 Sculta 命名部件动画。art/models/ram/ 与 art/models/drum/ 各保留 recipe.sculta、未添加动作的 model.glb、preview.png 及 report.json。输出经逐件封闭性检查，连接件允许搭接，不适合作为一体打印件。车轮滚动一圈对应模型前进约 1.571 米。两个器械动画用 Three.js 复载取样，记录在 art/models/checks.json。马匹的落脚与动画复查见 motion_checks.json 和 viewer_checks.json。

## 在项目根目录重建

依次执行 node art/defenders.mjs、node art/unpack.mjs、node art/rig.mjs、node art/register.mjs。图集拆分和验收依赖本机 Chrome、playwright-core 与 Three.js。注册脚本只更新本批角色和模型键，保留清单中其余项目。

## 第二轮 · 三阶觉醒与象征图谱

本轮保留首批资源和原有登记顺序。运行清单 `public/assets/art/manifest.json` 新增 `tierSprites`、`bossPhases` 和 `emblems`。图鉴现有 25 张守军图、31 张敌军图和 6 件可动模型。美术对照图位于 `art/symbols/lineup.png`、`models.png` 和 `emblems.png`。

### 角色与阶段

`art/characters/` 内的八张新增立绘均为 1024 × 1024 RGBA PNG，四边最少 43 像素全透明。下表其余两列均相对 `public/assets/art/`，尺寸为 256 × 256 WebP。五类守军沿用原角色键，追加“三阶觉醒”。首领沿用 `enemy_boss` 键，依次追加“登场”“暴怒”“折鞭”。

| 立绘 | 战场精灵 | 图鉴 |
| --- | --- | --- |
| unit_crossbow_t3.png | sprites_tier3/unit_crossbow.webp | gallery/unit_crossbow_t3.webp |
| unit_catapult_t3.png | sprites_tier3/unit_catapult.webp | gallery/unit_catapult_t3.webp |
| unit_fire_t3.png | sprites_tier3/unit_fire.webp | gallery/unit_fire_t3.webp |
| unit_heavy_t3.png | sprites_tier3/unit_heavy.webp | gallery/unit_heavy_t3.webp |
| unit_drummer_t3.png | sprites_tier3/unit_drummer.webp | gallery/unit_drummer_t3.webp |
| boss_phase_1.png | sprites_boss/boss_phase_1.webp | gallery/enemy_boss_phase_1.webp |
| boss_phase_2.png | sprites_boss/boss_phase_2.webp | gallery/enemy_boss_phase_2.webp |
| boss_phase_3.png | sprites_boss/boss_phase_3.webp | gallery/enemy_boss_phase_3.webp |

首领登场图复用首轮整装姿态，暴怒和折鞭分别由 `bossPhases.enraged` 与 `bossPhases.defeated` 引用。火油兵以首轮欢庆姿态为底，叠加手绘双罐、火焰和发饰，矢量图层为 `art/symbols/unit_fire_t3_overlay.svg`。其余六张新稿保存在同目录下的 `*_source.png`。

### 徽章

七枚 512 × 512 RGBA 徽章在 `public/assets/art/emblems/`，同名 SVG 原稿和 `badges.json` 存于 `art/symbols/`。每条登记包含 key、name、symbol、desc、file。

| 文件 | 象征 |
| --- | --- |
| city.png | 城楼与守印，守住底线 |
| whip.png | 黑金战旗与金鞭，骑兵加速的压力 |
| crossbow.png | 双矢，警觉与速度 |
| catapult.png | 礌石与投石机，借地利破阵 |
| fire.png | 陶罐与烈焰，灼烧冲车 |
| heavy.png | 神臂巨弩，重器与决心 |
| drum.png | 战鼓与音波，号令与协作 |

### 三维模型

以下文件均位于 `public/assets/models/`，以米为单位，Y 轴向上，+Z 为正面，底部贴地。同名预览为 768 × 768 PNG。

| 模型及预览 | 三角面 | 构造 | 循环动作 |
| --- | ---: | --- | --- |
| gate.glb、gate.png | 12,480 | Sculta 158 个闭合部件，门洞、朱檐、金字匾额、灯笼和守字旗 | FlagWave，2.4 秒，旗帜与双灯笼绕各自支点摆动 |
| crossbowman.glb、crossbowman.png | 46,192 | Blender 22 根骨骼，23,388 个蒙皮顶点 | Idle 3 秒，Shoot 0.8 秒，举弩、松弦、后坐与复位 |
| whip_flag.glb、whip_flag.png | 4,888 | Sculta 42 个闭合部件，黑金旗与盘鞭 | Wave，2 秒，战旗绕旗杆摆动 |

Sculta 配方、静态模型、检查报告与初始预览分存于 `art/symbols/gate/` 和 `art/symbols/whip_flag/`。这些模型按独立游戏部件检查闭合性，连接处允许搭接。连弩手源文件为 `art/symbols/crossbowman.blend`。

### 复核与重建

在项目根目录运行 `node art/symbols/cards.mjs` 生成本轮立绘与徽章。用 Blender 4.2 后台运行 `art/symbols/sentry.py -- final` 生成连弩手。执行 `node art/symbols/rigs.mjs` 给两件 Sculta 模型添加关键帧并用 Three.js 复载三件模型，再用 Blender 后台运行 `art/symbols/render.py` 渲染两件 Sculta 预览。最后执行 `node art/symbols/register.mjs` 验证图像、保留现有条目并追加登记。首轮的 `art/register.mjs` 会重建同角色的变体列表，如重跑首轮须再运行本轮登记脚本。

`art/symbols/image_checks.json` 记录透明边与有效像素。模型报告 `art/symbols/validation.json` 包含各段动画每秒 30 帧的采样、循环首尾差、最低点、顶点权重误差与握持点偏差。

## 第三轮 · 城头群像与轻骑斥候

### 主视觉与分镜

三张主视觉均为 1080 × 1920、JPEG 品质 86。插画初稿为 941 × 1672，定稿经取景和缩放后输出。封面按 844 高的逻辑坐标取景，五名守军约占 y=370–550，上方留天空，下方留山坡暗部。结算图未烘焙按钮、标题或结算文案。大捷图中唯一的文字是破旗上后绘的“蒙”字旗徽。

| 清单键 | 文件 | 字节 | 用途 |
|---|---|---:|---|
| backgrounds.menu | public/assets/art/keyart/menu_bg.jpg | 321902 | 城墙五人群像、江湾和烟尘 |
| backgrounds.victory | public/assets/art/keyart/victory_bg.jpg | 319659 | 朝阳、欢呼守军、破旗和落冠 |
| backgrounds.defeat | public/assets/art/keyart/defeat_bg.jpg | 327406 | 暮雨中的空城门和落旗 |
| 分镜归档 | art/keyart/story_intro.jpg | 630554 | 1672 × 941 横版四格，压境、布防、交战、折鞭 |

源文件为 `art/keyart/{menu,victory,defeat}_bg.png`，取景前的原图为同目录的 `*_final.png` 和 `story_intro_source.png`。三图合览见 `art/round3/posters.png`。

### 赏兵阁三维模型

下表文件都在 `public/assets/models/`，同名 PNG 为 768 × 768 的 Blender 预览。五份可编辑的同名 .blend 存放在 `art/round3/`。单位为米，GLB 采用 Y 向上、+Z 朝前，Idle 均为 3 秒。原有 drum 是器械，新增 drummer 是战鼓手。

| 模型键 | 文件 | 名称 | 三角面 | 骨骼 | 默认动作及秒数 | 其余动作 |
|---|---|---|---:|---:|---|---|
| rider_light | rider_light.glb、rider_light.png | 轻骑斥候 | 63568 | 30 | Attack 0.90 | Idle、Trot 0.5333 秒 |
| heavy | heavy.glb、heavy.png | 神臂弩 | 52012 | 22 | Shoot 0.80 | Idle |
| fire | fire.glb、fire.png | 火油兵 | 51044 | 19 | Throw 1.20 | Idle |
| catapult | catapult.glb、catapult.png | 投石兵 | 43868 | 19 | Shoot 1.40 | Idle |
| drummer | drummer.glb、drummer.png | 战鼓手 | 54336 | 18 | Beat 0.80 | Idle |

轻骑使用麦芽移动版的 22 骨架，Body 下增加 Seat 及骑手骨链，共新增 8 骨。小跑为原地循环，每周期 0.68 米，原速对应 1.275 米/秒。飞出的石弹、弩箭或陶罐在展示动作末端缩小并归位。建议接入时按动作最大范围留出画面前方空间。

### 重建与校验

从项目根目录运行 `node art/round3/print.mjs` 重建主视觉，运行 `blender -b --factory-startup --python-exit-code 1 --python art/round3/forge.py -- rider_light` 重建单个角色，最后一个参数换成表中的模型键即可。脚本依赖第二轮 `art/symbols/` 中的骨架、材质及灯光代码和 `art_samples/Maiya/make_pony.py`。

- `node art/round3/verify.mjs` 用 Three.js 以 30 帧/秒采样 11 段动作，共 630 个采样点，含首尾。详见 `art/round3/validation.json`。权重和最大偏差低于 3×10⁻⁸，最低点距地面小于 10⁻⁶ 米。
- `node art/round3/contact.mjs` 在每秒 60 次采样下检查握点、槌头和矛杆。结果在 `art/round3/contact.json`。马头以半径 0.57 米的球体近似，攻击中矛杆余量约 0.117 米。握点最大偏差约 0.43 毫米，两槌最低点均抵达鼓面。此检查不覆盖全身网格的所有碰撞。
- `art/round3/hooves.json` 为 Blender 蹄部落地与步幅报告。静态预览和动作侧视合览见 `art/round3/models.png`。
- 最后运行 `node art/round3/register.mjs`，解码 JPG，核对模型与动作，并追加登记到 `public/assets/art/manifest.json`。
