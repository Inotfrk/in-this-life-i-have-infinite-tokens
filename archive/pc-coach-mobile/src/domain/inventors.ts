/**
 * 2D Virtual Inventor / Architect Personas ("发明者讲解" 12-02 议题一).
 * Pure TypeScript with ZERO external dependencies; erasable TS syntax only.
 */

export type InventorTopicId =
  | 'cpu'
  | 'ram'
  | 'gpu'
  | 'motherboard'
  | 'psu'
  | 'storage'
  | 'cooler'
  | 'case'
  | 'hdmi-dp'
  | 'usb';

export interface InventorPersona {
  id: InventorTopicId;
  componentName: string;
  figureName: string;
  eraOrRole: string;
  avatarEmoji: string;
  avatarColor: string;
  designThought: string;
  whyItWorks: string;
  beginnerTip: string;
}

export const INVENTOR_PERSONAS: ReadonlyArray<InventorPersona> = [
  {
    id: 'cpu',
    componentName: 'CPU（中央处理器）',
    figureName: '架构师 · 冯小诺（2D 虚拟讲师）',
    eraOrRole: '存储程序与中央算力奠基视角',
    avatarEmoji: '🧠',
    avatarColor: '#F6C851',
    designThought:
      '我当时就在想：与其每次换个任务就重新焊一遍电路，不如把“运算器、控制器”浓缩在一块小芯片里，让它照着指令一步步算数、做判断！',
    whyItWorks:
      'CPU 每秒可以完成几十亿次“取指令 → 解码 → 执行”的循环，再通过底部的上千个金属触点（如 AM5、LGA1700）和主板沟通，防呆缺口保证不会插反。',
    beginnerTip: '选 CPU 和主板时，插槽型号必须完全一致（AM5 配 AM5，LGA1700 配 LGA1700），装进插槽后千万别压弯针脚。',
  },
  {
    id: 'ram',
    componentName: '内存（RAM）',
    figureName: '高速调度师 · 暂存博士（2D 虚拟讲师）',
    eraOrRole: '微秒级临时工作台设计视角',
    avatarEmoji: '📏',
    avatarColor: '#3B8F63',
    designThought:
      'CPU 干活太快了，如果每次都去慢慢翻硬盘，就像厨师做菜每拿一根葱都要跑去仓库。于是我设计了紧挨着厨房的“临时备菜台”——内存！',
    whyItWorks:
      '内存用微小电容和电路直接按地址随机读写，速度比硬盘快上几十倍；不过它的记忆靠通电维持，断电后工作台自动清空。DDR4 和 DDR5 的防呆缺口位置不同，避免插错烧坏。',
    beginnerTip: '内存条的金手指缺口必须和主板插槽对齐，听到两端卡扣“咔哒”扣紧才算插到位。',
  },
  {
    id: 'gpu',
    componentName: '独立显卡（GPU）',
    figureName: '并行画师 · 像素工匠（2D 虚拟讲师）',
    eraOrRole: '大规模并行像素渲染设计视角',
    avatarEmoji: '🎮',
    avatarColor: '#EE8B47',
    designThought:
      '一块 2K 屏幕有几百万个像素，如果让擅长复杂单线思考的 CPU 一个个算颜色会累死。我就把几千个小算盘排成方阵，大家同时算画面，效率瞬间起飞！',
    whyItWorks:
      '独立显卡自带高带宽显存和专用 PCIe ×16 高速通道，把数千个流处理器和输出接口集成在独立卡板上，视频信号直接从机箱中部横排接口发给显示器。',
    beginnerTip: '装了独立显卡后，显示器线一定要插在机箱中下方“横排独显输出口”，插主板核显口会黑屏无显示。',
  },
  {
    id: 'motherboard',
    componentName: '主板（Motherboard）',
    figureName: '城市总规划师 · 总线工程师（2D 虚拟讲师）',
    eraOrRole: '高速铜箔总线与标准版型规划视角',
    avatarEmoji: '🧩',
    avatarColor: '#4C89C8',
    designThought:
      'CPU、内存、显卡、硬盘如果各自乱拉飞线会变成一团乱麻。我把所有供电与数据公路做成一张多层“电路城市地图”，各部件按标准插槽对号入座就行！',
    whyItWorks:
      '主板内部隐藏了十来层精密铜箔走线，负责分流电源电压、协调 PCIe 与内存信号时序，并把 ATX / mATX / ITX 螺丝孔位标准化，让不同品牌配件也能互相兼容。',
    beginnerTip: '买机箱和主板前先核对版型（ATX 大板装不进 ITX 小机箱），并且记得接好前面板开机跳线。',
  },
  {
    id: 'psu',
    componentName: '电源（PSU）',
    figureName: '稳压守门人 · 电流管家（2D 虚拟讲师）',
    eraOrRole: '市电变压与过流安全守护视角',
    avatarEmoji: '🔌',
    avatarColor: '#5B6470',
    designThought:
      '墙上插座是 220V 交流高压电，芯片却只吃 12V、5V、3.3V 的精细直流电。我必须先建一座“稳压安全门”，既要稳稳供电，还要在短路瞬间立刻断电保命！',
    whyItWorks:
      '开关电源通过高频变压、整流和滤波把交流电转为稳定直流电，不同接口用不同卡扣防呆；背面还留有实体总开关（I/O），彻底切断外部供电。',
    beginnerTip: '开机没反应先看三件事：AC 电源线插紧没、背面总开关拨到「I」没、电源额定功率留够整机功耗 1.35 倍以上没。',
  },
  {
    id: 'storage',
    componentName: '固态硬盘（SSD）',
    figureName: '档案管理员 · 闪存守护者（2D 虚拟讲师）',
    eraOrRole: '非易失性电荷仓储设计视角',
    avatarEmoji: '💾',
    avatarColor: '#3B8F63',
    designThought:
      '内存断电就忘事，可操作系统、照片和游戏必须长期保存啊！我把电子关在纳米级“电荷小房间”里，哪怕拔掉电源，数据也能安稳睡上好几年。',
    whyItWorks:
      'NVMe M.2 固态硬盘直接插在主板的 PCIe 通道上，省去老式机械盘的马达寻道时间，实现每秒几千 MB 的高速读取，且没有机械震动易损件。',
    beginnerTip: '重要文件不仅要存在硬盘里，平时在文档编辑时也要记得按“保存”，避免断电或误关丢掉未保存进度。',
  },
  {
    id: 'cooler',
    componentName: '散热器与导热硅脂',
    figureName: '热力学小队长 · 风道设计师（2D 虚拟讲师）',
    eraOrRole: '微观填隙传热与定向对流视角',
    avatarEmoji: '🌀',
    avatarColor: '#4C89C8',
    designThought:
      'CPU 表面看着光滑，显微镜下全是坑洼空气，而空气特别隔热！于是我先挤一小颗导热硅脂填平缝隙，再用铜热管把热量拉到鳍片上，让风扇顺着机箱风道吹出去。',
    whyItWorks:
      '铜管内工质受热蒸发、到鳍片冷凝回流实现高效传热；0° 前进后出风道与机箱风向一致，能最快把热气排出，避免热风在机箱内部打转。',
    beginnerTip: '硅脂在 CPU 中心点约 0.1ml（黄豆大小）即可；只要拆下过散热器，旧硅脂就会失效，重装前务必擦净重涂。',
  },
  {
    id: 'case',
    componentName: '电脑机箱（Case）',
    figureName: '立体结构师 · 风道筑巢人（2D 虚拟讲师）',
    eraOrRole: '物理限位、防尘屏蔽与风道组织视角',
    avatarEmoji: '🗄️',
    avatarColor: '#8B6F4E',
    designThought:
      '精密电路既怕灰尘和静电，又怕人手误碰。我给整套硬件造了一座“双面立体小房子”：正面玻璃仓展示与散热，背面留出整齐的理线和外部插孔区。',
    whyItWorks:
      '机箱通过标准铜柱架空主板防止背板短路，按 ATX / mATX / ITX 规范限定显卡长度和散热器高度，并引导冷风从前/下进入、热风从后/上排出。',
    beginnerTip: '挑机箱时别只看外观，一定对照显卡长度（mm）和风冷散热器高度（mm）两项硬指标。',
  },
  {
    id: 'hdmi-dp',
    componentName: 'HDMI 与 DP 显示接口',
    figureName: '信号桥梁师 · 接口防呆官（2D 虚拟讲师）',
    eraOrRole: '高速音视频同步与防呆梯形设计视角',
    avatarEmoji: '📺',
    avatarColor: '#63A1E0',
    designThought:
      '为了让画面和声音只用一根线就能清晰送达显示器，同时防止大家把不同标准的线乱捅弄坏针脚，我故意把 HDMI 做成对称斜角梯形，把 DP 做成单边直角梯形！',
    whyItWorks:
      '防呆外形在物理层面挡住不匹配的接口（比如游戏主机往往只有 HDMI 口，DP 插头就绝对塞不进去），内部多组差分高速通道可同时传输高刷画面与数字音频。',
    beginnerTip: '连不上先看接口形状：HDMI 是左右对称梯形，DP 一边平一边斜；插不进千万别硬按。',
  },
  {
    id: 'usb',
    componentName: 'USB-A 与 USB-C 接口',
    figureName: '通用接口官 · 协议分辨师（2D 虚拟讲师）',
    eraOrRole: '物理形态统一与内部协议分层视角',
    avatarEmoji: '🔗',
    avatarColor: '#F09859',
    designThought:
      '以前接键盘、接 U 盘、充电全用不同的头太麻烦了！我先做出了经典的扁口 USB-A，后来又进化出正反都能盲插的椭圆形 USB-C——但形状一样，里面的本领可不一定相同哦！',
    whyItWorks:
      'USB-A 矩形防呆口单向插入，适合键鼠和常规 U 盘；USB-C 虽外形完全一致，却可能只支持数据传输，也可能叠加 PD 快充或 DP 视频输出协议，取决于主板芯片和线材能力。',
    beginnerTip: '遇到“长得一样的 USB-C 线”，别默认它既能快充又能接显示器——先看接口旁有没有闪电或 DP 小图标！',
  },
];

const TOPIC_ALIAS: Record<string, InventorTopicId> = {
  cpu: 'cpu',
  processor: 'cpu',
  ram: 'ram',
  memory: 'ram',
  gpu: 'gpu',
  graphics: 'gpu',
  motherboard: 'motherboard',
  mb: 'motherboard',
  psu: 'psu',
  power: 'psu',
  storage: 'storage',
  ssd: 'storage',
  cooler: 'cooler',
  paste: 'cooler',
  case: 'case',
  chassis: 'case',
  'hdmi-dp': 'hdmi-dp',
  hdmi: 'hdmi-dp',
  dp: 'hdmi-dp',
  monitor: 'hdmi-dp',
  usb: 'usb',
  'usb-a': 'usb',
  'usb-c': 'usb',
  'usb-c-video': 'usb',
  'usb-c-power': 'usb',
};

export function getInventorByTopic(topic: string): InventorPersona {
  const normalized = (topic ?? '').trim().toLowerCase();
  const resolvedId = TOPIC_ALIAS[normalized] ?? 'cpu';
  return INVENTOR_PERSONAS.find((item) => item.id === resolvedId) ?? INVENTOR_PERSONAS[0];
}
