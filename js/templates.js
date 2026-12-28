/* 可编辑的学习与日程示例。只定义计划，不创建任何实际记录。 */
(function (A) {
  'use strict';
  const tracks = { hcip: 'HCIP · Datacom', pte: 'CISP-PTE', cet: 'CET-4' };
  const modes = { school: '在校', winter: '寒假', free: '自由' };
  const slots = { theory: '网工原理', lab: 'eNSP 实验', english: '英语', pte: 'PTE' };
  const goals = {
    hcip: ['理解数据通信基础', '独立完成综合拓扑', '梳理薄弱知识点'],
    pte: ['了解授权边界与实验规范', '完成授权环境学习', '整理实验笔记与报告'],
    cet: ['测出听读基线', '训练听力与阅读', '模拟与复盘']
  };
  const boundaries = 'CISP-PTE 仅限本人获授权的实验环境。阶段目标可调整，报考资格和日期以官方信息为准。';
  const weekNames = ['网络基础与英语基线', '动态路由与排障', '多区域与路由引入', 'BGP 与策略 · 春节减负', '综合拓扑与模拟'];
  // 依次为原理、实验、英语和每周两次的授权学习主题。
  const syllabus = [
    ['IP 地址与掩码', '搭建基础互联拓扑', '听力基线测评'],
    ['子网划分', '划分地址段并验证连通', '阅读基线测评'],
    ['VLAN 与广播域', '配置接入端口', '整理基线错题', '授权范围与实验规范'],
    ['Trunk 与标签', '跨交换机 VLAN 互通', '精听短对话'],
    ['STP 与根桥', '观察生成树收敛', '长难句拆解'],
    ['静态路由与默认路由', '静态路由互联', '阅读定位练习', '实验记录与信息保护'],
    ['回顾第 1 周', '复现小型园区网', '整理词汇与错因'],

    ['DHCP 地址分配', '搭建地址池', '听力关键词'],
    ['OSPF 邻居关系', '单区域邻接', '长对话精听'],
    ['OSPF 开销与选路', '验证路径变化', '仔细阅读', '实验室数据脱敏'],
    ['ACL 匹配顺序', '验证访问控制规则', '段落匹配'],
    ['NAT 基础', '观察地址转换表', '新闻听力'],
    ['分层排障思路', '排查路由不通', '限时阅读', '授权实验日志整理'],
    ['回顾第 2 周', 'DHCP 与 OSPF 联调', '听读错题回顾'],

    ['OSPF 区域设计', '规划骨干区域', '听力同义替换'],
    ['多区域 OSPF', '搭建跨区拓扑', '阅读主旨题'],
    ['区域间路由', '分析路由表', '精听短文', '实验室权限与职责'],
    ['路由引入基础', '引入静态路由', '阅读推断题'],
    ['路由反馈与环路', '核对引入结果', '翻译基础'],
    ['IS-IS 基础', '建立 IS-IS 邻接', '写作提纲', '实验结果记录规范'],
    ['比较链路状态协议', '复盘多区域连通', '听读小测'],

    ['BGP 基础', '阅读示例拓扑', '短篇听力'],
    ['BGP 邻居', '观察邻居状态', '词汇回顾'],
    ['BGP 路径属性', '查看选路结果', '短篇阅读', '实验报告结构'],
    ['路由策略基础', '梳理策略匹配', '听力跟读'],
    ['前缀列表', '回看策略示例', '翻译短句'],
    ['BGP 轻量回顾', '整理拓扑图', '自选泛听', '授权学习小结'],
    ['策略知识卡片', '整理实验笔记', '词汇小结'],

    ['综合拓扑规划', '设计园区与出口', '模拟听力'],
    ['二层薄弱点', '完成交换层互联', '模拟阅读'],
    ['三层薄弱点', '完成跨区路由', '模拟写作', '实验材料归档'],
    ['边界策略回顾', '综合策略联调', '模拟翻译'],
    ['排障流程回顾', '独立验证整网', '完整模拟练习'],
    ['复习薄弱点', '重做易错实验', '模拟错题分析', '阶段复盘与下一步'],
    ['阶段知识图谱', '总结综合拓扑', '英语阶段复盘']
  ];

  function template(id, title, time, minutes, track = '', kind = 'topic', slot = '') {
    return { id, title, time, minutes, track, kind, slot };
  }

  function defaults() {
    return {
      baseMode: 'school',
      ranges: [{ id: 'winter27', mode: 'winter', from: '2027-01-10', to: '2027-02-13' }],
      modeOverrides: {}, days: {},
      templates: {
        school: [
          template('class', '梳理课堂笔记', '12:30', 20),
          template('practice', '网工知识回顾', '17:00', 40, 'hcip'),
          template('listen', '英语听力练习', '20:00', 20, 'cet')
        ],
        winter: [
          template('theory', '网工原理', '09:00', 60, 'hcip', 'topic', 'theory'),
          template('lab', 'eNSP 实验', '14:00', 60, 'hcip', 'lab', 'lab'),
          template('english', '英语', '19:00', 40, 'cet', 'topic', 'english'),
          template('pte', 'PTE 授权实验', '20:00', 30, 'pte', 'lab', 'pte')
        ],
        free: []
      },
      syllabus: syllabus.map(([theory, lab, english, pte = '']) => ({ theory, lab, english, pte })),
      goals: Object.entries(goals).flatMap(([track, names]) =>
        names.map((name, n) => ({ track, name, id: track + n, done: false, date: '' })))
    };
  }
  A.templates = { tracks, modes, slots, boundaries, weekNames, defaults };
})(window.App);
