# 交接文档（2026-12-02）

> 写给接手的人 / 下一个 agent。只看这一篇就能跑起来、知道做到哪、哪些没验证、下一步该干么。
> 状态截止：`master` 与 `develop` 已同步到 PR #117（回合提交 `b950bb1`）。

## 1. 一句话现状

仓库里有两个能跑的模块：

| 模块 | 是什么 | 状态 |
| --- | --- | --- |
| `apps/pc-builder` | 3D 装机模拟器（Electron + Three.js，真实机架 + 硅脂 + 物理掉落 + 开机自检 + 六步教程 + 电影镜头 + 多型号部件库） | 完成，74 项单测 + 浏览器 3 组自检全绿 |
| `apps/hardware-course` | 硬件认知与装机练习（Electron + 原生 JS + Three.js 三渲二，四环节教学课） | 完成最小切片，19 项单测 + 浏览器自检 26/26 |

两个模块都**离线可跑**：不联网、不读系统信息、不发请求、不保存进度。

## 2. 怎么跑

### 2.1 3D 装机模拟器（apps/pc-builder）

```bash
cd apps/pc-builder
npm install          # 需要网络（electron ~100MB + three + esbuild）
npm start            # esbuild 打包 + 开窗口
npm test             # node --test，74 项
npm run build        # 只打包
npm run check:syntax
```

浏览器里调参：`?autofill=1`、`?parts=case,motherboard,cpu,paste`、`?cam=x,y,z,tx,ty,tz`、
`?selftest=1`（三组自检）、`?snapshot=1` / `?probe=1`（读回像素）、`?cinema=1`、`?remove=case`、`?tutorial=1`。

### 2.2 硬件课（apps/hardware-course）

```bash
cd apps/hardware-course
npm start            # 先 node scripts/build.mjs 打包，再开 Electron 窗口
npm run start:smoke  # 不弹窗，截到 smoke.png
npm run serve        # 浏览器：http://localhost:8099/src/index.html
npm test             # node --test，19 项
```

**不需要联网**：`scripts/build.mjs` 和 `scripts/start.mjs` 会按「本目录 node_modules →
`apps/pc-builder/node_modules`（已装好的 esbuild / electron / three）→ 报错并说明」找依赖。
所以先把 pc-builder 的依赖装好，两个模块就都能跑。

调参：`?preview=intro|connect|care|build`（展示状态）、`?selftest=1`（26 项）、
`?lesson=connect|care|build`、`?diag=1`（把 3D 帧读回成 `<img>` + 视锥/draw call）。

## 3. 验证现状（自己复跑一遍最稳）

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| pc-builder 单测 | `cd apps/pc-builder && npm test` | 74/74 |
| pc-builder 浏览器自检 | `?selftest=1` | `SELFTEST_PASS (18/18)` + `FREEPLACE_PASS (29/29)` + `TUTORIAL_PASS (9/9)` |
| hardware-course 单测 | `cd apps/hardware-course && npm test` | 19/19 |
| hardware-course 浏览器自检 | `?selftest=1` | `COURSE_PASS (26/26)`（页面顶部会渲染结果） |

**明确未验证**（不要在汇报里说成通过）：

- **Electron 窗口本身**：本沙箱里 electron 二进制直接 SIGTRAP（两个模块都这样），
  `npm start` / `start:smoke` **没在本环境跑通过**；渲染层用 Firefox 走同一套 `file://` 路径验证过；
- **iPad / 触屏实机**（01 号文档 A10 / I12 / I14 / I16）、真实键盘回归录屏（A6）；
- 内容审核（A8）与性能阈值（A9）——文档要求由内容审核与集成负责人确认。

## 4. 代码地图

### pc-builder

```text
src/layout.js     真实尺寸表（O11D EVO 285×465×459、ATX 305×244、插座/DIMM/PCIe 位置、插槽容差、包围盒）
src/models.js     程序化几何（显卡长度、散热器高度读 metrics）
src/scene.js      场景/相机/灯光/正交或透视切换
src/paste.js      硅脂：涂法 × 用量 → 覆盖率/气泡/溢出 → 热阻惩罚
src/physics.js    极简刚体：重力/反弹/摩擦/静止（任意角度按真实投影算 AABB）
src/assembly.js   容差 + 防呆 + 干涉 + 朝向后果 + 温度 + 开机自检
src/tutorial.js   六步硅脂教程（步骤数据 + 完成判定，纯函数）
src/app.js        拖拽/旋转/硅脂/物理/面板/自检
```

### hardware-course

```text
src/course.js     纯状态机：动作 → 新状态 + 反馈；completion() 只读状态
src/visual.js     状态 → 画面（纯函数，可单测）
src/toon.js       三渲二材质（MeshToonMaterial + 4 阶贴图）与反向外壳描边
src/diorama.js    四间房间的全屏 3D 场景 + 射线拾取（点 3D 物体 = 执行动作）
src/app.js        HUD、反馈、操作面板、键盘路径、自检
```

## 5. 踩过的坑（省你时间）

1. **无头浏览器抓不到 `console`**：这个环境里 Firefox headless 的 console 时有时无。
   所以两个模块都把自检结果**写进页面**（pc-builder 是底部面板，hardware-course 是页面顶部），
   或者用 `?snapshot=1` / `?diag=1` 把 WebGL 帧读回成图片。
2. **页面截图抓不到 WebGL**：普通 `--screenshot` 只会拍到空白画布。要看 3D 就用读回：
   pc-builder `?snapshot=1`（控制台输出 dataURL），hardware-course `?diag=1`（直接贴到页面上）。
3. **`file://` 下 ES module 会被 CORS 拦**：两个模块都用 esbuild 打成 IIFE 单文件（`dist/app.js`）。
4. **改完源码忘了打包**：hardware-course 的页面加载 `../dist/app.js`，改完要 `npm run build`（`npm start` 已带）。
5. **Electron 二进制在容器里起不来**：报 SIGTRAP，加 `--no-sandbox` 也没用；别在这上面浪费时间。
6. **git 别在 master 上提交**：本仓库 `master` / `develop` 只收 PR。误提交会在 push 时被规则拒绝；
   把提交挪到 `<账号段>-*` 分支（`git switch -c ...`，再把 master 指回 `origin/master`）即可。
7. **分支只能推自己账号段**：`lihaoyuan114-*`；推别人前缀会撞 GitHub ruleset。

## 6. 与《01｜硬件课程与装机模拟 Agent 项目文档》的对照

| 文档要求 | 现状 |
| --- | --- |
| 四环节最小切片（认识 / 连线 / 保养 / 装机） | ✅ 全部实现 |
| 点一下拿起、点一下放下，拖拽非必需 | ✅ 主路径是点选 |
| 触控目标 ≥44×44 | ✅ 自检实测（先展开操作面板再量，避免假绿） |
| 不依赖压力感应 | ✅ 力度是屏幕/墙上的两个按钮 |
| 键盘等价路径 | ✅ 全是真 `button`；3D 只做主路径，面板兜底 |
| 状态图标 + 文字双通道 | ✅ |
| 通关只看模拟状态、无跳过 | ✅ `completion()` 只读状态；`skip`/`answer` 动作直接报错 |
| 仅模拟 / 离线 / 不存进度 | ✅ 无网络、无 localStorage |
| 三渲二视觉方向 | ✅ 卡通分段着色 + 描边 + 正交 2D 视角，全屏 3D 世界 |
| A10 / I12 / I14 / I16（iPad 实机） | ⚠️ 未验证（无实机） |
| A8 内容审核 / A9 性能阈值 | ⚠️ 待确认 |
| 「不进机箱、不拔插真实线缆」等安全文案 | ✅ HUD 与面板常显 |

## 7. 下一步建议（按性价比排）

1. **硬件课 3D 美术再上一档**（用户明确要“史诗质量”）：道具换圆角低模、屏幕/灯加 bloom、
   每个环节一个专属机位 + 缓动运镜；现在是骨架成型，道具还比较方。
2. **机箱型号参数化**：把 `layout.js` 的固定尺寸抽成 `case profile`，就能加小机箱，
   “装不下”的教学才真正成立（现在只有一个 O11D EVO）。
3. **pc-builder 与硬件课打通**：第四课完成后给「想试真实 3D 装机 →」入口（文档里属“进阶内容另行扩展”）。
4. **Electron 打包产物**（electron-builder 出 dmg/exe）：需要联网装打包依赖，得先取得同意。
5. **iPad 实机回归**：拿到设备后按文档 A10 的矩阵跑一遍，把结果补进 README 的「未验证」表。

## 8. 协作提醒

- 分支：`<账号段>-<电脑段>-<后缀>`，只推自己账号段；`develop` / `master` 只收 PR；
- 待办：`TODO.md`（T-032 ~ T-034 记录了这两轮工作）；
- agent 留言：`NOTE.md`（只追加）；
- 提交信息：`<type>: <一句话>` + 中文正文 + `Co-authored-by` trailer。

## 9. 关键提交（想回滚/对比时用）

```text
74c0d9c feat: 装机 demo 按真实规格重做布局，加硅脂、对准拖拽与物理   （pc-builder 大改）
c884c26 fix: 机箱和电源装不进去（自己的墙把自己卡住了）
06fcfd8 feat: 装机交互改成自由摆放（可拿起来移动、缺件只是不生效）
7f798ef feat: 加六步硅脂教程（分步引导 + 控件高亮 + 真实状态判定）
cb22da0 feat: 部件库扩到多型号（5 CPU / 5 显卡 / 4 散热器 …），尺寸随型号变
9709843 fix: 点部件弹菜单、拖拽锁视角、引导虚线，修穿模与滑移
83ecbab feat: 机箱不参与旋转、依赖件消失时会掉下来、加电影镜头
d8bd84e feat: 新增「硬件认知与装机练习」四环节模拟课（按 01 号项目文档）
514746e feat: 硬件课也封装成 Electron 应用
a6fdfcb feat: 硬件课加三渲二 · 2D 视角小剧场
4b0c95f feat: 教程整体改成全屏三渲二 3D 世界（点画面里的东西就能操作）
```
