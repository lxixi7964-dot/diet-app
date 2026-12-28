/* config.js — 全部静态配置：物品、阈值、食谱、补剂、动作库、周分法、安全规则 */
(function () {
  'use strict';
  window.App = window.App || {};
  var App = window.App;

  App.config = {
    START_DATE: '2026-12-28', // 2026-12-28 重新启用：第 1 天（设置页可改，实际值存状态）
    TOTAL_DAYS: 30,           // 默认天数（设置页可改）
    STORAGE_KEY: 'dietTrainApp.v2', // v2：2026-12-28 清空旧数据从零开始，旧 v1 数据不再读取
    APP_NAME: '饮食训练',

    // 物品定义。factor：采购单位换算成基础单位的倍数（米饭 1 斤 = 10 两）
    items: {
      egg:           { name: '鸡蛋',       unit: '个', factor: 1,  purchaseUnit: '个',          threshold: 4, avgDaily: 3.5,   emoji: '🥚' },
      milk:          { name: '全脂纯牛奶', unit: '瓶', factor: 1,  purchaseUnit: '瓶(500ml)',   threshold: 1, avgDaily: 0.75,  emoji: '🥛' },
      bread:         { name: '全麦吐司',   unit: '包', factor: 1,  purchaseUnit: '包(50g)',     threshold: 3, avgDaily: 0.75,  emoji: '🍞' },
      kaomo:         { name: '全麦纯碱烤馍', unit: '克', factor: 1, purchaseUnit: '克',          threshold: 270, avgDaily: 45,  emoji: '🥖' },
      duck:          { name: '去皮鸭腿',   unit: '根', factor: 1,  purchaseUnit: '根',          threshold: 6, avgDaily: 2,     emoji: '🍗' },
      chicken_salad: { name: '鸡排沙拉',   unit: '份', factor: 1,  purchaseUnit: '份',          trackStock: false, emoji: '🥗' },
      banana:        { name: '香蕉',       unit: '根', factor: 1,  purchaseUnit: '根',          threshold: 2, avgDaily: 0.5,   emoji: '🍌' },
      rice:          { name: '米饭',       unit: '两', factor: 10, purchaseUnit: '斤',          trackStock: false, emoji: '🍚' },
      veg:           { name: '青菜',       unit: '份', factor: 1,  purchaseUnit: '份(250g)',   trackStock: false, emoji: '🥬' },
      protein:       { name: '蛋白粉',     unit: '勺', factor: 60, purchaseUnit: '袋(1.8kg=60勺)', threshold: 10, avgDaily: 1, emoji: '💪' },
      creatine:      { name: '锌镁肌酸',   unit: '份', factor: 1,  purchaseUnit: '份(6g)',     threshold: 5, avgDaily: 1,     emoji: '⚡' },
      d3k2:          { name: 'D3+K2',      unit: '粒', factor: 1,  purchaseUnit: '粒',          threshold: 3, avgDaily: 1 },
      fishoil:       { name: '鱼油',       unit: '粒', factor: 1,  purchaseUnit: '粒',          threshold: 3, avgDaily: 1 },
      multi:         { name: '多维元素片', unit: '片', factor: 1,  purchaseUnit: '片',          threshold: 3, avgDaily: 1 },
      vitA:          { name: '维生素A',    unit: '粒', factor: 1,  purchaseUnit: '粒',          threshold: 3, avgDaily: 1 },
      vitC:          { name: '维生素C',    unit: '片', factor: 1,  purchaseUnit: '片',          threshold: 6, avgDaily: 2 },
      zinc:          { name: '葡萄糖酸锌片', unit: '片', factor: 1, purchaseUnit: '片',         threshold: 0, avgDaily: 0, disabled: true, disabledNote: '已停用' }
    },

    itemsOrder: ['egg', 'milk', 'bread', 'kaomo', 'duck', 'chicken_salad', 'banana', 'rice', 'veg',
      'protein', 'creatine', 'd3k2', 'fishoil', 'multi', 'vitA', 'vitC', 'zinc'],

    // 当日宏量合计（按新版食谱图片）
    macros: {
      low:  { kcal: 1460, carb: 60,  protein: 137, fat: 70,   bmr: 1673 },
      high: { kcal: 1910, carb: 275, protein: 145, fat: 24.5 }
    },

    // 食谱（按新版图片）。低=训练日控碳，高=休息日+爬楼。
    // 高碳日碳水主要来自全麦纯碱烤馍（按克扣），不再用米饭。
    meals: {
      low: [
        { id: 'meal_breakfast', time: '早餐', title: '水煮蛋 + 全脂纯牛奶', amount: '4 个鸡蛋 + 500ml 全脂纯牛奶', kcal: 615, deduct: { egg: 4, milk: 1 } },
        { id: 'meal_lunch', time: '午餐', title: '去皮鸭腿 + 水煮青菜', amount: '2 根鸭腿 + 半斤青菜（约 250g，拌 1 勺油约 10g）', kcal: 415, deduct: { duck: 2, veg: 1 } },
        { id: 'meal_snack', time: '下午加餐', title: '不吃', amount: '多喝水 / 黑咖啡 / 无糖茶', kcal: 0, info: true },
        { id: 'meal_dinner', time: '晚餐', title: '鸡排沙拉', amount: '1 份（按标签约 316 大卡）', kcal: 316, deduct: { chicken_salad: 1 } },
        { id: 'meal_protein', time: '晚间 / 练后', title: '蛋白粉 + 锌镁肌酸', amount: '1 勺（30g）椰香密瓜味蛋白粉 + 1 份（6g）锌镁肌酸，两者分开冲', kcal: 112, deduct: { protein: 1, creatine: 1 }, proteinScoop: true }
      ],
      high: [
        { id: 'meal_breakfast', time: '早餐', title: '全麦吐司 + 水煮蛋', amount: '2 包吐司（100g）+ 2 个鸡蛋', kcal: 400, deduct: { bread: 2, egg: 2 } },
        { id: 'meal_lunch', time: '午餐', title: '烤馍 + 去皮鸭腿 + 水煮青菜', amount: '全麦纯碱烤馍 100g + 1 根鸭腿 + 半斤青菜（无油）', kcal: 580, deduct: { kaomo: 100, duck: 1, veg: 1 } },
        { id: 'meal_snack', time: '下午 / 爬楼加餐', title: '全麦吐司 + 香蕉', amount: '1 包吐司（50g）+ 2 根香蕉（爬楼前 1 根，爬完吐司 + 1 根）', kcal: 320, deduct: { bread: 1, banana: 2 } },
        { id: 'meal_dinner', time: '晚餐', title: '烤馍 + 去皮鸭腿 + 水煮青菜', amount: '全麦纯碱烤馍 80g + 1 根鸭腿 + 半斤青菜（无油）', kcal: 500, deduct: { kaomo: 80, duck: 1, veg: 1 } },
        { id: 'meal_protein', time: '晚间 / 练后', title: '蛋白粉 + 锌镁肌酸', amount: '1 勺（30g）椰香密瓜味蛋白粉 + 1 份（6g）锌镁肌酸，两者分开冲', kcal: 112, deduct: { protein: 1, creatine: 1 }, proteinScoop: true }
      ]
    },

    // 补剂（可打勾，打勾扣库存）。蛋白粉/肌酸不在此列，归在『吃·晚间/练后』里，避免一天扣两次。
    supplements: [
      { id: 'sup_morning', time: '早餐后', title: 'D3+K2 1 粒、鱼油 1 粒', deduct: { d3k2: 1, fishoil: 1 } },
      { id: 'sup_noon', time: '午餐后', title: '多维元素片 1 片、维生素 A 1 粒、维生素 C 1 片', deduct: { multi: 1, vitA: 1, vitC: 1 } },
      { id: 'sup_evening', time: '晚餐后', title: '维生素 C 1 片（第 2 片）', deduct: { vitC: 1 } }
    ],
    proteinTimingNote: '练后马上吃蛋白粉 + 锌镁肌酸（与『吃·晚间/练后』同一份，只记一次；两者分开冲，避免结块串味）',

    // 高碳午餐米饭默认选择
    DEFAULT_RICE_CHOICE: 2.5,

    // 动作库
    exercises: {
      chest_press:  { name: '胸推',             sets: '3–4 组 × 10–15 次', rest: '休 60–90 秒' },
      fly:          { name: '夹胸',             sets: '3 组 × 12–18 次',   rest: '休 60 秒' },
      row:          { name: '划船',             sets: '4 组 × 10–15 次',   rest: '休 60–90 秒' },
      pulldown:     { name: '高位下拉',         sets: '3–4 组 × 10–15 次', rest: '休 60–90 秒' },
      facerow:      { name: '面拉',             sets: '3 组 × 12–18 次',   rest: '休 45–60 秒' },
      lateral:      { name: '侧平举',           sets: '4 组 × 12–20 次',   rest: '休 45–60 秒' },
      ohp:          { name: '过头推举',         sets: '3 组',              rest: '休 60–90 秒' },
      curl:         { name: '弯举',             sets: '3 组',              rest: '休 60 秒' },
      pushdown:     { name: '三头下压',         sets: '3 组',              rest: '休 60 秒' },
      glute_bridge: { name: '臀桥',             sets: '3–4 组 × 12–20 次', rest: '休 60 秒' },
      hinge:        { name: '弹力带髋铰链',     sets: '3 组 × 10–15 次',   rest: '休 60–90 秒' },
      chair_squat:  { name: '双腿高椅浅幅坐站', sets: '2–3 组 × 8–12 次',  rest: '休 90 秒', weekGate: 2, gateNote: '第 2 周起、膝盖疼痛 ≤2/10 才试' },
      quad_iso:     { name: '股四头肌等长收缩', sets: '2 组 × 每侧 10 次 × 5 秒', rest: '' },
      slr:          { name: '直腿抬高',         sets: '2 组 × 每侧 10–12 次', rest: '' },
      abduction:    { name: '侧卧髋外展 / 蚌式', sets: '2 组 × 每侧 12–15 次', rest: '' },
      term_ext:     { name: '弹力带末端伸膝',   sets: '2 组 × 每侧 10–12 次', rest: '只最后约 30° 无痛范围' },
      deadbug:      { name: '死虫',             sets: '3 组 × 每侧 6–10 次', rest: '' },
      birddog:      { name: '鸟狗',             sets: '3 组 × 每侧 6–10 次', rest: '手腕痛改前臂支撑版' },
      rev_crunch:   { name: '反向卷腹',         sets: '3 组 × 10–15 次',   rest: '' },
      plank:        { name: '前臂平板',         sets: '2–3 组 × 20–45 秒', rest: '' },
      side_plank:   { name: '侧平板',           sets: '2 组 × 每侧 20–40 秒', rest: '' },
      hipflex_stretch: { name: '髋屈肌拉伸',    sets: '2 组 × 每侧 30–45 秒', rest: '' }
    },

    // 周分法（按 JS getDay(): 0=周日 … 6=周六）
    schedule: {
      0: { title: '散步 + 拉伸', items: ['hipflex_stretch'], custom: '散步 20–30 分钟 + 全身拉伸', cardio: true },
      1: { title: '上肢 A', items: ['chest_press', 'row', 'lateral', 'fly', 'deadbug'] },
      2: { title: '腿轻量 + 核心', items: ['glute_bridge', 'hinge', 'chair_squat', 'quad_iso', 'slr', 'abduction', 'term_ext', 'deadbug', 'birddog', 'rev_crunch'] },
      3: { title: '快走 + 体态', items: ['hipflex_stretch'], custom: '平地快走 25–35 分钟（前 2 周不跑步）', cardio: true },
      4: { title: '上肢 B', items: ['pulldown', 'facerow', 'ohp', 'curl', 'pushdown', 'side_plank'] },
      5: { title: '全休', items: [], rest: true, custom: '今天休息，好好恢复' },
      6: { title: '腿 + 核心', items: ['glute_bridge', 'hinge', 'chair_squat', 'quad_iso', 'slr', 'abduction', 'term_ext', 'deadbug', 'birddog', 'rev_crunch'] }
    },

    // 安全规则（写进训练区，显眼）
    safetyRules: [
      '所有动作疼痛超过 2/10 就停那个动作，别忍着做。',
      '前 2 周不跑步，只平地快走；第 3 周起想试走跑要满足准入条件，痛到 3/10 退回快走。',
      '禁止动作：标准俯卧撑、保加利亚分腿蹲、弓步蹲、单腿起立/单腿坐站、靠墙静蹲、登阶、跳跃。'
    ],

    WEEKDAY_CN: ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  };
})();
