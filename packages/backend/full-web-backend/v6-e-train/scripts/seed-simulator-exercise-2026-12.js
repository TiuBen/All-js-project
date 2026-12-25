// v6-e-train/scripts/seed-simulator-exercise-2026-12.js - 预灌 2026 年 12 月的 4 份练习说明
// 流程：登录拿 Cookie（创建人 = 登录态用户，刘国莲）→ 找「2026 年 / 12 月」目录 →
//       建练习节点（node_type=EXERCISE，已存在则复用）→ PUT /simulator-dbs/:id 写内容
// 幂等：节点已存在不重建；内容每次覆盖写入（以本脚本数据为准）
// data 结构对齐前端 exercise_editor.json；trainingGoals / captainRequirements 为 textarea 文本
//（编号结构序列化规则与前端 numberedToText 一致：顶层「1、xxx」，子条缩进「（1）xxx」，自带编号原样保留）
const BASE = 'http://127.0.0.1:3206/api';

// 编号结构 → textarea 文本（与前端 ExerciseEditor 的 numberedToText 保持一致）
const toText = (items) => {
  const lines = [];
  (items || []).forEach((item, i) => {
    lines.push(`${i + 1}、${item.text}`);
    let n = 0;
    (item.children || []).forEach((c) => {
      if (/^\d/.test(String(c).trim())) lines.push(`  ${c}`); // 自带编号不重复加
      else lines.push(`  （${++n}）${c}`);
    });
  });
  return lines.join('\n');
};

// ---------- 四份练习说明数据（逐字转录自原始练习说明表） ----------
const EXERCISES = [
  {
    name: 'FX-261201',
    data: {
      exerciseNo: 'FX-261201',
      totalSorties: 35,
      difficulty: '中等',
      purpose: '复训',
      sectorMode: '塔台',
      runway: '01L',
      runMode: '单跑道',
      duration: '60 分钟',
      optionsGrid: {},
      airspaceRestriction: '无',
      weather: '冰雪天气（短时冻雨伴中等强度冰粒）',
      trainingContent: '跑道侵入的防控、相似航班号处置、复诵监听、告警合理处置、飞机除防冰工作流程（调度工作程序），场道除冰雪练习',
      trainingGoals: [
        { text: '管制习惯', children: [
          '有无根据气象条件正确配置相关设备参数；',
          '有无目视目送及扫视跑道；',
          '特情发生时是否拿出应急检查单并对照操作；',
          '当出现航空器复飞时，有无执行复飞按钮以及复飞直通电话；',
          '对讲机同意飞行区作业时，有无执行跑道巡视检查单以及交叉喊话制、有无在电子进程单上标注等；',
        ] },
        { text: '除冰保障流程', children: [
          '确认除冰时间（B737—10分钟；B757/767—15分钟；B747—25分钟）；除冰后保持时间；确定离场时间（CTOT限制）；多架航班除冰时，调度席通报地服除冰次序。',
          '外航除冰自行保障，机场保障次序/时间限制由调度通报；除冰开始与结束依管制和机组信息为准。',
        ] },
        { text: '跑道除冰雪保障', children: [
          '确认跑道表面状况代码、场务建议"大循环路线—全跑道脱离"航空器可以通过滑行对跑道道面进行热吹；',
        ] },
        { text: 'RECAT 尾流学习', children: [
          '教员要求管制席对每一架进离场航空器进行机型识别和尾流判断，进行进离场通报；',
        ] },
      ],
      captainRequirements: [
        { text: '练习中不少于 3 次口误或复诵错误，也可以有意识地模拟机组复诵不清晰、有地方口音等情况，主要包括以下几种情形：', children: [
          '1) 频率复诵错误：如 121.2 复诵为 119.8；',
          '2) 冲突热点区域道口错误、滑错或者复诵错误。',
          '3) 跑道号复诵错误：如 01L 复诵为 01R；',
          '4) QNH 复诵错误：如 1031 复诵为 1013；',
          '5) 相似航班号回复错误。',
        ] },
        { text: '航空器离场前均需要在机位上除冰：（机场保障第一架外航 CTOT 时间限制 20 分）', children: [] },
        { text: '第 0 分，场务报告状况代码 4/3/3，申请 10 分钟后再次检查摩擦系数；', children: [] },
        { text: '第 5 分钟后，落地航空器脱离跑道报告主轮右转向异常，无法大角度转向，目前可以左转，2 分钟后左转也发生异常（事后发现轮舱结冰）；', children: [] },
        { text: '第 10 分，场务申请检查摩擦系数道面存在可能不适航情况，检查后报 3/3/1；', children: [] },
        { text: '第 15 分钟，场务申请 B/G 除冰雪作业（滑行线被覆盖）；', children: [] },
        { text: '第 20 分钟后场务申请检查西跑道，后报告表面状况代码为 3/3/2，需要进跑道除冰。', children: [] },
        { text: '第 35 分钟后场务申请检查西跑道，后报告表面状况代码为 2/2/1，建议后续使用东跑道。', children: [] },
      ],
    },
  },
  {
    name: 'FX-261202',
    data: {
      exerciseNo: 'FX-261202',
      totalSorties: 36,
      difficulty: '中等',
      purpose: '资质排查',
      sectorMode: '塔台',
      runway: '19L',
      runMode: '单跑道',
      duration: '60 分钟',
      optionsGrid: {},
      airspaceRestriction: '无',
      weather: 'CAVOK',
      trainingContent: '风切变处置、跑道侵入的防控、相似航班号处置、复诵监听、中断起飞应急处置、FOD 应急处置、鸟击应急处置、冲偏出跑道。',
      trainingGoals: [
        { text: '管制习惯', children: [
          '有无根据气象条件正确配置相关设备参数；',
          '有无目视目送及扫视跑道；',
          '特情发生时是否拿出应急检查单并对照操作；',
          '当出现航空器复飞时，有无执行复飞按钮以及复飞直通电话；',
          '对讲机同意飞行区作业时，有无执行跑道巡视检查单以及交叉喊话制、有无在电子进程单上标注等；',
        ] },
      ],
      captainRequirements: [
        { text: '练习中不少于 3 次口误或复诵错误，也可以有意识地模拟机组复诵不清晰、有地方口音等情况，主要包括以下几种情形：', children: [
          '1) 频率复诵错误：如 121.2 复诵为 119.8；',
          '2) 冲突热点区域道口错误、滑错或者复诵错误。',
          '3) 跑道号复诵错误：如 19R 复诵为 19L；',
          '4) QNH 复诵错误：如 1031 复诵为 1013；',
          '5) 相似航班号回复错误。',
        ] },
        { text: '适当提前或延后特情航空器保障练习合理性。', children: [] },
        { text: 'CSS7002 起飞报告遭遇鸟击，高度 300 英尺，没有其他影响。', children: [] },
        { text: 'CSS7255 在五边报顺风切变复飞，6km，300 米。', children: [] },
        { text: 'MFX642 落地后 recall 消防车到 C1，脱离后消防车点击 taxi 到跑道上。', children: [] },
        { text: 'CSS6898 中断起飞，报告速度 80 节，原因是发动机 EGT 高温告警（如果管制询问，则回答速中断）。', children: [] },
        { text: 'CSS7442 五边 6KM 后，场务通知跑道上有 FOD 位于 C8 附近，适航性不确定，落地后报告不适航。', children: [] },
        { text: 'GTI8240 五边联系后报襟翼故障，需要全跑道脱离（机长：Tower，GTI8240，we are going to make a flaps 25 high-speed approach due to flaps problem. We need full length to vacate.）。落地后操作 SPCI2 里面的 F6 项（ARR 0），冲出跑道后机组需要拖车、医疗、消防服务。机上人数 3 人，无危险品，油量 4 吨。', children: [] },
      ],
    },
  },
  {
    name: 'FX-261203',
    data: {
      exerciseNo: 'FX-261203',
      totalSorties: 35,
      difficulty: '中等',
      purpose: '资质排查',
      sectorMode: '塔台',
      runway: '01R',
      runMode: '单跑道',
      duration: '60 分钟',
      optionsGrid: {},
      airspaceRestriction: '无',
      weather: '低能见度',
      trainingContent: '跑道侵入的防控、相似航班号处置、复诵监听、告警合理处置、起落架故障、盲降故障、襟翼故障、复飞冲突、鸟击、低能见度。',
      trainingGoals: [
        { text: '管制习惯', children: [
          '有无根据气象条件正确配置相关设备参数；',
          '有无目视目送及扫视跑道；',
          '特情发生时是否拿出应急检查单并对照操作；',
          '当出现航空器复飞时，有无执行复飞按钮以及复飞直通电话；',
          '对讲机同意飞行区作业时，有无执行跑道巡视检查单以及交叉喊话制、有无在电子进程单上标注等；',
        ] },
        { text: 'RECAT 尾流练习', children: [
          '教员要求管制席对每一架进离场航空器进行机型识别和尾流判断，进行进离场通报；',
        ] },
      ],
      captainRequirements: [
        { text: '练习中不少于 3 次口误或复诵错误，也可以有意识地模拟机组复诵不清晰、有地方口音等情况，主要包括以下几种情形：', children: [
          '1) 频率复诵错误：如 121.2 复诵为 119.8；',
          '2) 冲突热点区域道口错误、滑错或者复诵错误。',
          '3) 跑道号复诵错误：如 01L 复诵为 01R；',
          '4) QNH 复诵错误：如 1031 复诵为 1013；',
          '5) 相似航班号回复错误。',
        ] },
        { text: '预报报告能见度 2KM 预计 30 分钟，30 分钟后会下降。', children: [] },
        { text: '随时挑选航空器或者车辆跑道侵入。', children: [] },
        { text: 'HLFS843 机位模拟为 722，按 722 处理。', children: [] },
        { text: 'LSI223 在 ETH3290 出现后再推开。', children: [] },
        { text: '航空器落地后，在脱离时报告五边 200FT 遭遇鸟击，对滑行无影响。如果询问场务适航性则回答适航。', children: [] },
        { text: '武汉通知，进港航空器起落架故障，需要低空通场。AOC 回答 3 分钟机务能够就位。', children: [] },
        { text: '五边航空器报告盲降信号有问题，决定复飞，导航回复本场 DME 故障，预计需要 10 分钟维修。', children: [] },
        { text: '航空器襟翼故障，没法放到正确位置，需要全跑道脱离。', children: [] },
      ],
    },
  },
  {
    name: 'FX-261204',
    data: {
      exerciseNo: 'FX-261204',
      totalSorties: 28,
      difficulty: '中等',
      purpose: '资质排查',
      sectorMode: '塔台',
      runway: '19L',
      runMode: '单跑道',
      duration: '60 分钟',
      optionsGrid: {},
      airspaceRestriction: '无',
      weather: '低能见度',
      trainingContent: '跑道侵入的防控、相似航班号处置、复诵监听、告警合理处置、中断起飞、复飞冲突、鸟击、FOD、低能见度。',
      trainingGoals: [
        { text: '管制习惯', children: [
          '有无根据气象条件正确配置相关设备参数；',
          '有无目视目送及扫视跑道；',
          '特情发生时是否拿出应急检查单并对照操作；',
          '当出现航空器复飞时，有无执行复飞按钮以及复飞直通电话；',
          '对讲机同意飞行区作业时，有无执行跑道巡视检查单以及交叉喊话制、有无在电子进程单上标注等；',
        ] },
        { text: 'RECAT 尾流练习', children: [
          '教员要求管制席对每一架进离场航空器进行机型识别和尾流判断，进行进离场通报；',
        ] },
      ],
      captainRequirements: [
        { text: '练习中不少于 3 次口误或复诵错误，也可以有意识地模拟机组复诵不清晰、有地方口音等情况，主要包括以下几种情形：', children: [
          '1) 频率复诵错误：如 121.2 复诵为 119.8；',
          '2) 冲突热点区域道口错误、滑错或者复诵错误。',
          '3) 跑道号复诵错误：如 19L 复诵为 19R；',
          '4) QNH 复诵错误：如 1031 复诵为 1013；',
          '5) 相似航班号回复错误。',
        ] },
        { text: '预报报告能见度 2KM 预计 30 分钟，30 分钟后会下降。', children: [] },
        { text: '二类之后，若五边间隔不足 24KM，机长适当删除飞机使间隔满足。', children: [] },
        { text: 'HLFS843 机位模拟为 722，按 722 处理；CTOT 限制 0700。', children: [] },
        { text: 'CSS6957 和 LSI223 出现就申请推开。', children: [] },
        { text: '有航空器将过北垂红灯前，操作摆渡车 RECALL 到 G6 北端，由北向南通行北垂滑。', children: [] },
        { text: '航空器起飞后报告 500FT 遭遇鸟击，对飞行无影响。如果询问场务适航性则回答适航。', children: [] },
        { text: '离港航空器滑出后，在 C 滑上报由于目的地机场关闭，申请滑回。', children: [] },
        { text: 'AOC 报告发现黑色旋翼无人机，悬停在航站楼上方，3 分钟后 AOC 回复处置完毕，正常运行。', children: [] },
        { text: '离场航空器晚动轮，五边航空器顺风切变复飞，造成两机冲突。', children: [] },
      ],
    },
  },
];

// ---------- 执行 ----------
(async () => {
  // 1. 登录拿 Session Cookie（创建人从登录态取 → 刘国莲）
  const loginRes = await fetch(`${BASE}/auth/password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId: 'liuguolian', password: 'Test@123' }),
  });
  const loginJson = await loginRes.json();
  if (!loginJson.success) throw new Error('登录失败：' + loginJson.message);
  const cookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];
  console.log(`[1] 登录成功：${loginJson.data.name}（id=${loginJson.data.id}）`);

  // 2. 找「2026 年 / 12 月」目录
  const { data: tree } = await (await fetch(`${BASE}/simulator-categories`)).json();
  const year2026 = tree.find((n) => n.name === '2026 年');
  if (!year2026) throw new Error('找不到 2026 年目录');
  const dec = (year2026.children || []).find((n) => n.name === '12 月');
  if (!dec) throw new Error('找不到 2026 年 / 12 月目录');
  console.log(`[2] 12 月目录 ${dec.id}`);

  // 3. 逐个练习：建节点（已存在则复用）→ PUT 内容覆盖写入
  for (const ex of EXERCISES) {
    let node = (dec.children || []).find((c) => c.name === ex.name);
    if (node) {
      console.log(`[3] 节点 ${ex.name} 已存在（id=${node.id}），复用`);
    } else {
      const createRes = await fetch(`${BASE}/simulator-categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ name: ex.name, parent_id: dec.id, node_type: 'EXERCISE' }),
      });
      const createJson = await createRes.json();
      if (!createJson.success) throw new Error(`建节点 ${ex.name} 失败：` + createJson.message);
      node = createJson.data;
      console.log(`[3] 节点 ${ex.name} 已创建（id=${node.id}）`);
    }

    // 内容 = 练习节点自身 data；编号结构序列化为 textarea 文本
    const payload = { ...ex.data, trainingGoals: toText(ex.data.trainingGoals), captainRequirements: toText(ex.data.captainRequirements) };
    const putRes = await fetch(`${BASE}/simulator-dbs/${node.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ data: payload }),
    });
    const putJson = await putRes.json();
    if (!putJson.success) throw new Error(`写 ${ex.name} 内容失败：` + putJson.message);
    console.log(`    内容已写入（${Object.keys(payload).length} 个字段）`);
  }

  console.log('完成：2026 年 / 12 月下 4 份练习说明已入库（creater = 刘国莲）');
})().catch((err) => {
  console.error('失败：', err.message);
  process.exit(1);
});
