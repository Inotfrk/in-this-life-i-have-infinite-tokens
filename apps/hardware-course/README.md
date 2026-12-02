# 硬件认知与装机练习（平台模块 · demo）

四个环节的硬件迷你课，按《01｜硬件课程与装机模拟 Agent 项目文档》的最小切片实现：

1. **认识电脑**：把主机 / 显示器 / 键盘 / 鼠标摆到桌面 → 贴名称标签 → 把 CPU / 内存 / 显卡 / 硬盘卡片投进分类箱；
2. **虚拟连线**：拿 HDMI / DP 线，点两端端口接线；电脑与游戏主机两个场景各自独立；
3. **保养判断**：关机 → 拔电 → 拿超细纤维布 → 选「轻擦」→ 逐个分区擦 → 收起工具；
4. **虚拟装机**：CPU / 内存 / 显卡三件示意件放进对应槽位，可取下、撤销、重置。

> **仅模拟，不连接真实设备。** 不读取系统信息、不弹权限、不发请求、不保存进度（刷新即清空）。
> 槽位、尺寸与参数都是教学简化，不代表真实接口、兼容性或实际安装步骤。

## 怎么跑

### Electron（和 pc-builder 一样的壳）

```bash
cd apps/hardware-course
npm start              # 先 esbuild 打包 dist/app.js，再开 1280×900 的窗口
npm run start:smoke    # 不弹窗，加载后截图到 smoke.png 再退出
npm start -- --no-sandbox   # 容器 / 无沙箱环境
```

窗口只加载本地文件：`contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`、不挂菜单、
不打开外链、不发网络请求；渲染进程 `console` 的 warn/error 会打到主进程输出。

打包和启动脚本都**优先复用本目录的依赖**，没有就复用 `apps/pc-builder/node_modules`
里已装好的 esbuild / electron，不为了跑 demo 去联网装 100MB：

```text
scripts/build.mjs   node_modules/.bin/esbuild → ../pc-builder/node_modules/.bin/esbuild → 报错并说明
scripts/start.mjs   同上，找不到就退回 PATH 上的 electron
```

### 浏览器

```bash
npm run serve          # 先打包，再从仓库根目录起 http://localhost:8099/src/index.html
npm test               # 状态机单测（node:test，离线）
npm run check:syntax
```

页面加载的是 `../dist/app.js`（esbuild 的 IIFE 包），所以 `file://` 直接打开也能用——
Electron 走的正是这条路径。

调参：`?selftest=1` 跑自检、`?lesson=connect|care|build` 直接切环节。自检结果会
**渲染在页面底部**（「自检结果：COURSE_PASS (26/26)」+ 逐条 ok/FAIL，同时打控制台），
截图即可验收。

> 本仓库的沙箱环境里 Electron 二进制起不来（直接 SIGTRAP，和 pc-builder 一样），
> 所以 `npm run start:smoke` 的截图**未能在本环境验证**；`dist/app.js` 在 `file://` 下
> 能正常渲染是实测过的（Firefox，同一套 file:// 加载路径）。

## 三渲二 · 2D 视角

模拟区上面那块是 Three.js 画的「小剧场」，视觉方向按会议定的三渲二走：

- **卡通分段着色**：`MeshToonMaterial` + 4 阶灰度贴图（`NearestFilter`），只有硬台阶没有渐变；
- **描边**：反向外壳（复制几何、`BackSide`、放大 3%），轮廓是干净的深棕；
- **2D 视角**：正交相机，没有透视收缩，看起来就是一张插画；背景是两层大圆当海报底 + 纸面地板；
- **状态直接改画面**：设备落位/贴标签后飞到桌面并浮出标签、线缆接通后画出下垂的线、屏幕三个分区
  随清洁状态变色、装机部件出现在槽位里——都不是预录动画，全部由 `visualState(state)` 驱动。

WebGL 不可用时自动退回纯 DOM 界面（`.no-webgl`），操作、键盘路径与通关判定完全不受影响。

调试参数：`?preview=intro|connect|care|build` 把某环节驱动到展示状态；
`?diag=1` 会把这一帧读回成 `<img>`（无头浏览器的页面截图抓不到 WebGL 内容，这样才看得到 3D），
并把画布尺寸 / 相机视锥 / draw call 写到左下角提示条上。

## 交互约定（对应文档第 3 节）

| 要求 | 做法 |
| --- | --- |
| 主路径是「点一下拿起，再点一下放下」 | 全部交互都是点选；**没有任何一步必须拖拽**，也没有 hover 才能看到的信息 |
| 触控目标 ≥ 44×44 CSS px | `--tap: 44px`，按钮有最小宽高；端口 / 槽位 / 工具 / 分区都是大方块热区 |
| 不依赖压力感应 | 清洁力度是屏幕上的「轻擦 / 重压」两个按钮 |
| 键盘等价路径 | 所有可操作对象都是真 `<button>`，Tab 走一圈、Enter / 空格触发，`:focus-visible` 高亮 |
| 状态双通道 | 每处状态都是「图标 + 文字」（空 / 已连 / 已占用 / 有划痕 / 已清洁），不只靠颜色 |
| 通关只看模拟状态 | `completion()` 只读状态；答题、看说明、切环节都不产生完成标记；**没有「跳过 / 直接完成」动作** |
| 重置 | 每个环节能单独重置，也能全部重置；重置重建全部状态 |

## 目录

```text
apps/hardware-course/
  module.json          平台模块描述
  package.json         只有 node:test 与静态服务，没有构建依赖
  src/
    index.html         页面骨架（导航 / 3D 剧场 + 操作区 / 说明与反馈 / 底部进度）
    styles.css         卡通风格：圆角粗描边、大图标、44px 热区、横竖屏自适应
    course.js          纯状态机：动作 → 新状态 + 反馈；完成判定只读状态
    visual.js          状态 → 画面映射（纯函数，可单测）
    toon.js            三渲二材质与描边
    diorama.js         四间房间的 Three.js 小剧场（正交相机）
    app.js             渲染与事件委托（所有可操作元素都是 button）
  tests/course.test.js  状态机单测（14 项）
```

## 状态模型

`createState()` 返回一个纯数据对象：`intro` / `connect` / `care` / `build` 四个子状态，
外加当前环节与最后一条反馈。动作形如 `{ type, ... }`，`apply(state, action)` 返回
`{ state, feedback: { kind: 'ok'|'error'|'info', text } }`，**不修改传入的 state**（有单测）。

完成判定在 `completion(state)`：

- 认识：四件设备落在各自位置 + 四个标签全对 + 四张卡片全投对箱；
- 连线：电脑→显示器 HDMI 与 游戏主机→显示器 HDMI 两个场景都接通；
- 保养：已关机、已拔电、力度是「轻擦」、三个分区都是「已清洁」；
- 装机：CPU / 内存 / 显卡都在自己的槽位。

## 验收对照（文档 A / I 用例）

| 文档要求 | 现在的覆盖 |
| --- | --- |
| A1 认知（摆放 / 标签 / 卡片，含放错改对） | ✅ 单测 3 项 + 浏览器自检 I1/I2 |
| A2 连线（两个场景、DP 接 HDMI 口被拒） | ✅ 单测 2 项 + 自检 I3/I4/I5 |
| A3 保养（正确序列、重压、喷液、撤销） | ✅ 单测 2 项 + 自检 I6 |
| A4 装机（错槽 / 已占 / 无效 / 重复） | ✅ 单测 1 项 + 自检 I7/I8 |
| A5 撤销与重置 | ✅ 单测 1 项 + 自检 I9 |
| A11 通关不可旁路 | ✅ 单测 1 项 + 自检 I15（`skip` / `answer` 都被拒） |
| I11 连点不重复计数 | ✅ 单测 1 项 |
| I13 触控目标 ≥ 44px | ✅ 浏览器自检实测所有按钮的 rect |
| A6 键盘路径 | ⚠️ 结构上成立（全是 button + focus-visible），**未做真实键盘回归录屏** |
| A10 iPad 实机 + I12/I14/I16 | ⚠️ **未验证**：本仓库环境没有 iPad，横竖屏只做了 CSS 自适应与桌面浏览器检查 |
| A7 安全与离线 | ✅ 纯静态、无请求、无存储；没有 `fetch` / `localStorage` |
| A8 内容复核 / A9 性能阈值 | ⚠️ 待内容审核与集成负责人确认，本仓库不宣称通过 |

## 已知边界

- 只有四个环节的**最小切片**，不含笔记本 / 一体机 / PS5 等扩展内容（文档第 6 节）；
- 清洁工具与力度规则是教学简化，不构成真实保养指南；
- 参数与价格一律「示意」，没有接任何真实数据源；
- 不使用三渲二资源：当前是静态卡通占位，最终视觉待确认。
