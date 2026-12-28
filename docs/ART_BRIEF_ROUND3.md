# 美术第三轮任务书（主视觉 + 3D 补全）

- 日期：2026-12-28
- 负责人：原画 + 美术加工建模师（Orca Worker）；接入与验收：主程序（Lead）
- 原则：只增不改首两轮文件，不改 `src/`；旧键、旧文件、旧动作不受影响；manifest 只做追加。
- 背景：前两轮已交付 56 张角色原画、7 枚徽章、6 件 3D 模型并接入；本轮把封面/结算主视觉补齐，把 3D 阵容从“器械 + 连弩手 + 坐骑”扩展到“轻骑 + 其余守军”，并明确采用麦芽+骑手。

## P0（必须交付）

### 1. 三张 9:16 主视觉（JPG 1080×1920，无文字、无 UI 按钮）

| 文件 | 内容要求 | 源文件 |
| --- | --- | --- |
| `public/assets/art/keyart/menu_bg.jpg` | 封面主视觉：5 名守军 Q 版群像 + 钓鱼城城楼/山路/江景 + 远处“上帝之鞭”战旗烟尘；风格与现有粗描边、青绿/朱红/金一致；**顶部 0–230 逻辑像素安静（天空/远山/雾，不放角色脸），底部 660–844 逻辑像素较暗简单（山坡/城墙/阴影），主角放在 y≈240–650，左右留边距**；若满幅生成困难，可用现有立绘合成 + 手绘背景 | `art/keyart/menu_bg.png` |
| `public/assets/art/keyart/victory_bg.jpg` | 大捷：朝阳下的钓鱼城、守军欢呼、折断的“蒙”字战旗与落冠；温暖有仪式感；稍暗以衬托结算文字 | `art/keyart/victory_bg.png` |
| `public/assets/art/keyart/defeat_bg.jpg` | 失守：暮色/烟雨中的城门、散落旗帜与残烟；悲壮不血腥；偏暗、中间稍空以衬托失败结算文字 | `art/keyart/defeat_bg.png` |

- JPG 每张 ≤900KB（质量 82–88）；manifest `backgrounds` 追加 `menu`、`victory`、`defeat` 三个键（保留 `battle`）。
- Lead 接入：manifest 有 `menu` 时，主页自动隐藏 HTML 三守军叠层（`.menu-cast`）并改用封面；`victory/defeat` 作为结算卡背景（提高不透明度到 0.52 + 渐变遮罩）。

### 2. 3D 轻骑斥候（麦芽 + 骑手）`rider_light.glb`

- 基于 `art_samples/Maiya` 的 22 骨骼麦芽；新增 Q 版轻骑斥候骑手（毛边帽、紫袍、短矛），比例与麦芽协调、不穿模；骑手绑定到 Body 骨骼或新增独立骨骼。
- 至少 3 段循环动作：`Idle`、`Trot`（麦芽小跑 + 骑手随动）、`Attack`（短矛前刺/挥击 0.8–1s）。
- 交付 `public/assets/models/rider_light.glb` + `rider_light.png`（768×768 预览）。
- manifest `models` 追加：`key=rider_light, name="轻骑斥候", role="草原轻骑", animation="Attack", credit="Blender"`（默认播 Attack，3D 页自动列出 Idle/Trot/Attack）。
- 这回答之前的骑手归属问题：**正式立项，由美术成员负责骑手 3D 与动作，主程序负责赏兵阁接入与验收**；战场仍用 2D 原画，暂不接 3D 骑兵。

### 3. 守军 3D 首批两件（Blender，沿用连弩手管线）

| 模型 | 角色 | 动作 | 文件与 manifest |
| --- | --- | --- | --- |
| `heavy.glb` | 神臂弩（铁臂：靛蓝重甲、铁盔双角、巨弩） | `Idle` + `Shoot`（举巨弩/发射后坐/复位） | `public/assets/models/heavy.glb` + `heavy.png`；`key=heavy, name="神臂弩", role="守军重器", animation="Shoot", credit="Blender"` |
| `fire.glb` | 火油兵（火妞：双髻、橘红围巾、青绿短衣、陶罐火焰） | `Idle` + `Throw`（举罐/掷出/复位） | `public/assets/models/fire.glb` + `fire.png`；`key=fire, name="火油兵", role="守军火攻", animation="Throw", credit="Blender"` |

### P1（尽量交付）

- `catapult.glb` 投石兵（Idle + Shoot：搬石/投石机抛射）+ `catapult.png`。
- `drummer.glb` 战鼓手（Idle + Beat：双槌击鼓）+ `drummer.png`。
- `art/keyart/story_intro.jpg`：4 格无字剧情分镜（蒙哥压境 → 钓鱼城布防 → 血战 → 折鞭），可选。

## 验收规格

- 3D：米制、Y 轴向上、脚底 y=0 贴地；GLB 动作名真实存在；骑手/守军骨骼蒙皮权重归一、动作循环首尾对齐；用 Three.js / Blender 复核动作时长、落脚与穿模；预览 768×768；每件模型 ≤ 约 3MB。
- 主视觉：标题区/按钮区无关键人脸，角色不裁切，三张 JPG 实际尺寸与压缩达标。
- 登记：manifest 只追加；`art/MANIFEST.md` 追加第三轮章节与文件表；不覆盖旧文件。
- 回报：新增文件清单、manifest 新键、3D 三角面/骨骼/动作与校验、三张主视觉构图说明。
