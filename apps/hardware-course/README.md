# 硬件认知与装机练习（三渲二 · 完整 3D 课程）

四个环节的硬件入门课，整课就是一个**全 3D 的课堂**：认识电脑 → 虚拟连线 → 保养判断 → 虚拟装机。
每个环节是一间独立的 3D 凹间（后墙、置物架、图纸、悬赏旗、抬高讲台），画面全部由
**自己写的 GLSL 着色器**做三渲二：硬分段卡通明暗、屏幕空间等宽描边、印刷排线、
卡通高光、渐变天空、格纹地板、泛光与暗角颗粒。点画面里的东西就能操作，DOM 只负责 HUD、
反馈与键盘/读屏用的操作面板。

> **仅模拟，不连接真实设备。** 不读取系统信息、不弹权限、不发请求、不保存进度（刷新即清空）。
> 槽位、尺寸与参数都是教学简化，不代表真实接口、兼容性或实际安装步骤。

进度做成了「练习等级」：四个环节各结算一次 100 XP，拆掉重装不会重复加；
等级从见习学员 → 装机技师 → 硬件工匠 → 课程导师 → 硬件大师。奖励由纯函数状态机结算，
不是弹窗里点出来的。

## 怎么跑

### Electron（与 pc-builder 同一个壳）

```bash
cd apps/hardware-course
npm start              # 先 esbuild 打包 dist/app.js，再开 1360×920 的窗口
npm run start:smoke    # 不弹窗，加载后截图到 smoke.png 再退出
npm start -- --no-sandbox   # 容器 / 无沙箱环境
```

窗口只加载本地文件：`contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`、不挂菜单、
不打开外链、不发网络请求；渲染进程 `console` 的 warn/error 会打到主进程输出。

打包和启动脚本都**优先复用本目录的依赖**，没有就复用 `apps/pc-builder/node_modules`
里已装好的 esbuild / electron / three，不为了跑 demo 去联网装 100MB：

```text
scripts/build.mjs     复用 esbuild；把 three 软链到本目录 node_modules（addons 也要能解析）
scripts/start.mjs     复用 electron，找不到才退回 PATH
scripts/link-deps.mjs 单测前软链 three（shaders.test.js 要用 Color / ShaderMaterial）
```

### 浏览器

```bash
npm run serve          # 先打包，再从 8099 端口打开 src/index.html
npm test               # node --test，32 项（状态机 / 画面映射 / 着色器）
npm run check:syntax
```

页面加载的是 `../dist/app.js`（esbuild 的 IIFE 包），所以 `file://` 直接打开也能用——
Electron 走的正是这条路径。

> 本仓库沙箱里 Electron 二进制起不来（SIGTRAP，和 pc-builder 一样），
> 所以 `npm run start:smoke` 的截图**未在本环境验证**；渲染层用 Firefox（同一套 `file://`）
> 实测过自检与渲染。

## 三渲二管线（`src/shaders.js` / `src/toon.js`）

| 环节 | 做法 |
| --- | --- |
| 卡通明暗 | 半兰伯特 → 3 阶硬分段（`floor(ndl*3)/2`），背光面不死黑；第二盏灯补侧面信息 |
| 阴影排线 | 屏幕空间斜线，越暗越密（`gl_FragCoord` + `fract`），像印刷网点 |
| 卡通高光 | Blinn-Phong 阈值化（`smoothstep`），不是柔和渐变 |
| 轮廓光 | Fresnel → 硬边，只留一条亮边 |
| 描边 | 反向外壳 + **屏幕空间法线偏移**：远近轮廓都是同样的像素宽度；外壳 `raycast` 关闭，不挡点选 |
| 天空 | 球体渐变 + 硬边太阳 + 稀疏印刷点 |
| 地面 | 格纹 + 墨线 + 套色格 + 距离雾，全部手写 |
| 后处理 | `EffectComposer`：RenderPass → UnrealBloom（阈值 1.0，只让 HDR 发光件起晕）→ 暗角/纸纹 → OutputPass |
| 运镜 | 四个工位各一个机位；切换环节时相机沿 `easeInOutCubic` 飞过去，期间锁轨道控制 |

材质统一在线性工作色空间里算，最后由 OutputPass 转回 sRGB；同颜色/参数只建一份材质。
自检会打印 `outlines` / `visible` 等渲染统计。

## 整个世界都是可点的

- **认识电脑**：设备先放在零件盘，点一下拿起、点位置放下；贴名称标签；把 CPU / 内存 / 显卡 / 硬盘卡投进分类箱。
- **虚拟连线**：从线盒拿 HDMI / DP 线，点两端端口接线；电脑与游戏主机两个场景各自记录。接好后 3D 里真的画出一条下垂的线。
- **保养判断**：开机 → 关机 → 拔电 → 拿超细纤维布 → 选「轻擦」→ 逐个分区擦 → 收起工具；重压、喷雾、纸巾、腐蚀剂都会留下不同的痕迹，可撤销。
- **虚拟装机**：CPU / 内存 / 显卡拿起放进对应槽位；装上的件点一下就是取下，可撤销、可重置。

四间屋子都是状态驱动的：设备会飞到自己该去的位置、标签弹出、卡票落进箱子变成计数块、
线缆按端口坐标重画、屏幕分区换色、部件弹进插槽。没有预录动画。

**键盘 / 读屏**：右下角「☰ 操作面板」里是同一套按钮，所有可操作对象都是真 `button`，
Tab 走一圈、Enter / 空格触发，`:focus-visible` 高亮；热区 ≥ 44×44 CSS px；状态用「图标 + 文字」双通道。
WebGL 不可用时自动退回纯 DOM 界面（`.no-webgl`，面板自动展开），操作与通关判定不受影响。

## 调试参数

- `?selftest=1`：在真实浏览器里跑一遍 I1–I16 + 进度/着色器/射线检查，结果**渲染在页面右上角**
  （`COURSE_PASS (37/37)`），同时打控制台；
- `?diag=1`：把这一帧 WebGL 读回成 `<img>` 贴到页面上，并把缓冲区尺寸 / draw call / 描边数 /
  shader 错误写到提示条（无头浏览器的普通截图抓不到 WebGL 内容，这个参数就是为此准备的）；
- `?preview=intro|connect|care|build`：把某环节驱动到展示状态并直接落到对应机位；
- `?lesson=connect|care|build`：只切环节；
- `?nopost=1`：关掉后处理（排查泛光/后处理问题时用）。

## 目录

```text
apps/hardware-course/
  main.js            Electron 主进程（含 SMOKE 截图模式）
  module.json        平台模块描述
  scripts/           build / start / link-deps（离线复用 pc-builder 依赖）
  src/
    index.html       页面骨架（HUD / 四环节导航 / 当前环节 / 操作面板）
    styles.css       课程 HUD：深色纸面、金色描边、44px 热区、横竖屏自适应
    course.js        纯状态机：动作 → 新状态 + 反馈 + 结算奖励；completion() 只读状态
    visual.js        状态 → 3D 画面映射（纯函数，可单测）
    shaders.js       全部 GLSL：toon / outline / sky / floor / grade + 材质工厂
    toon.js          场景树 → 三渲二材质（含反向外壳描边、悬停高亮）
    props.js         圆角低模道具：设备 / 卡片 / 箱子 / 线卷 / 工具 / 主板 / 部件 / 大厅装饰
    world.js         四个 3D 凹间、讲台、相机运镜、射线拾取、状态驱动动画、礼花
    app.js           HUD、动作分发、键盘路径、自检与 diag
  tests/
    course.test.js   状态机 + 进度结算（20 项）
    visual.test.js   状态 → 画面映射（7 项）
    shaders.test.js  GLSL 源码 / 材质工厂（5 项）
```

## 验证现状

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 单测 | `cd apps/hardware-course && npm test` | **32/32** |
| 打包 | `npm run build` | esbuild 出 `dist/app.js` + sourcemap |
| 语法检查 | `npm run check:syntax` | 通过 |
| 浏览器自检 | `?selftest=1` | **COURSE_PASS (37/37)**（含 GLSL 编译、描边数、3D 射线命中、触控尺寸） |
| Electron 窗口 | `npm start` | **未在本环境验证**（SIGTRAP） |

## 已知边界

- 四个环节仍是教学切片：不含笔记本 / 一体机 / PS5 等扩展内容；清洁工具与力度规则是教学简化；
- 参数与价格一律「示意」，没有接真实数据源；
- 没有保存 / 导入配置，刷新即清空；
- iPad 实机（文档 A10 / I12 / I14 / I16）与真实键盘回归仍未做；
- 画面是三渲二风格化表达，不是真实硬件渲染；不构成拆装真实设备的指引。
