# 第三方组件与素材说明

## 运行与构建依赖

| 组件 | 许可 | 用途 |
| --- | --- | --- |
| three.js (r180) | MIT License | 赏兵阁 3D 兵模实时展示（按需加载的独立 chunk） |
| Vite | MIT License | 开发服务器与生产构建 |
| TypeScript | Apache-2.0 | 类型检查 |
| Vitest | MIT License | 单元测试 |
| playwright-core | Apache-2.0 | 自动化 E2E 与截图 |
| Blender | GPL-2.0-or-later | 3D 模型源文件制作工具（仅制作期使用，不随游戏分发） |

## 美术、模型与音频

- 角色立绘、图鉴、象征徽章、9:16 主视觉、3D 模型（`art/`、`public/assets/art/`、`public/assets/models/`）为本项目团队制作或基于自制原稿加工，制作过程与源文件见 `art/MANIFEST.md`；项目内相关美术与模型资产随仓库以 MIT License 一并提供（第三方工具生成的原始模型文件仍受其各自工具条款约束的除外）。
- 游戏内音效与五声音阶背景音乐由 `src/game/audio.ts` 使用 Web Audio API 实时合成，不含外部音频素材。
- 字体使用系统字体栈（`--sans` / `--serif`），不内嵌第三方字体文件。
- 历史题材为 1259 年钓鱼城之战的合家欢 Q 版幻想演绎，不包含血腥、断肢、赌博、充值、广告或联网依赖。

## 运行时资源

游戏为纯静态站点，不包含第三方统计、广告、账号或远程接口；唯一的外部依赖为随包打包的 three.js。Service Worker 仅在本地缓存同源静态资源，不向任何第三方发送数据。
