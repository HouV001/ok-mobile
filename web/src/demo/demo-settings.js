// What the PC says about the tasks of a few projects, for the demo. The part for 鸣潮 is what OK-WW itself answers, shortened.
const page = (id, name, more = {}) => ({ id, name, about: null, group: null, general: false, trigger: false, on: null, settings: [], ...more });
const setting = (key, label, kind, value, more = {}) => ({ key, label, about: null, kind, value, default: value, min: null, max: null, options: null, when: null, ...more });
const options = list => list.map(o => typeof o === 'string' ? { key: o, label: o } : { key: o[0], label: o[1] });

export const DEMO_PAGES = {
  okww: [
    page("DailyTask", "每日任务", { about: "启动游戏, 登录, 领月卡, 刷声骸, 领日常任务奖励, 领邮件", group: "日常活动", settings: [
      setting("Claim Version Rewards", "领取版本奖励", 'switch', true, { about: "每次开始日常任务时，检查并领取签到等活动赠礼和全部邮件附件。" }),
      setting("Which to Farm", "刷什么", 'choice', "Tacet Suppression", { about: "培养目标按索拉指南中的培养目标和“刷共鸣者材料”任务设置刷取（简体中文，16:9）。", options: options([["Tacet Suppression", "无音区"], ["Forgery Challenge", "凝素领域"], ["Simulation Challenge", "模拟领域"], ["Cultivation Target", "培养目标"]]) }),
      setting("Which Tacet Suppression to Farm", "刷第几个无音区(F2列表)", 'whole', 1, { about: "F2列表中第几个无音区", when: [{"key": "Which to Farm", "any": ["Tacet Suppression"]}] }),
      setting("Which Forgery Challenge to Farm", "刷第几个凝素领域(F2列表)", 'whole', 1, { about: "F2列表中第几个凝素领域", when: [{"key": "Which to Farm", "any": ["Forgery Challenge"]}] }),
      setting("Material Selection", "材料选择", 'choice', "Shell Credit", { about: "共鸣者经验 / 武器经验 / 贝币", options: options([["Resonator EXP", "共鸣者经验"], ["Weapon EXP", "武器经验"], ["Shell Credit", "贝币"]]), when: [{"key": "Which to Farm", "any": ["Simulation Challenge"]}] }),
      setting("Farm Nightmare Nest for Daily Echo", "使用梦魇巢穴获取日常声骸", 'switch', true, { about: "必要时，前往梦魇巢穴获取声骸完成日常" }),
      setting("Use Echo Box for Daily Echo", "使用声骸箱子获取日常声骸", 'switch', false, { about: "必要时，使用背包中的声骸箱子获取声骸完成日常" })
    ] }),
    page("FarmEchoTask", "副本/大世界刷4C声骸", { about: "在进入BOSS战斗后点击开始", group: "日常活动", settings: [
      setting("Teleport to Boss", "传送至Boss", 'choice', "No", { about: "在F2菜单中传送至Boss", options: options([["No", "否"], ["Weekly Challenge", "战歌重奏"], ["Boss Challenge", "讨伐强敌"], ["Special Nightmare", "特异梦魇"]]) }),
      setting("Boss Level", "Boss等级", 'choice', "80", { about: "选择会掉落声骸的最低等级", options: options(["50", "60", "70", "80", "90"]), when: [{"key": "Teleport to Boss", "any": ["Weekly Challenge", "Boss Challenge", "Special Nightmare"]}] }),
      setting("Boss", "Boss", 'choice', "Other", { about: "选择Boss配置 (已包含战斗开始前等待时间)", options: options([["Other", "其它"], ["Hyvatia", "海维夏"], ["Fallacy of No Return", "无归的谬误"], ["Sentry Construct", "异构武装"], ["Lorelei", "罗蕾莱"], ["Lioness of Glory", "荣耀狮像"], ["Nightmare: Hecate", "梦魇·赫卡忒"], ["Fenrico", "芬莱克"], ["Nameless Explorer", "无铭探索者"]]) }),
      setting("Repeat Farm Count", "刷多少次", 'whole', 10000),
      setting("Combat Wait Time", "战斗开始前等待时间(秒)", 'whole', 0, { about: "若设定大于0则覆盖Boss配置" }),
      setting("Echo Pickup Method", "搜索声骸方法", 'choice', "Walk", { options: options([["Yolo", "Yolo模型"], ["Run in Circle", "转圈奔跑"], ["Walk", "后退再前进"]]) }),
      setting("Use Liberation", "使用共鸣解放", 'switch', true, { about: "高练度情况下, 不使用共鸣解放以节约时间" })
    ] }),
    page("TacetTask", "无音区", { about: "刷选定的无音区, 直到没有体力, 需要可传送", group: "日常活动", settings: [
      setting("Which Tacet Suppression to Farm", "刷第几个无音区(F2列表)", 'whole', 1, { about: "F2列表中第几个无音区" })
    ] }),
    page("NightmareNestTask", "噩梦巢穴任务", { about: "自动刷所有梦魇巢穴", group: "日常活动", settings: [
      setting("Which to Farm", "刷什么", 'choices', ["Nightmare Purification", "Tacet Discord Nest"], { options: options([["Nightmare Purification", "梦魇拔除"], ["Tacet Discord Nest", "残像聚落"]]) })
    ] }),
    page("EnhanceEchoTask", "批量强化声骸（游戏与okww语言必须为简体/繁体中文）", { about: "点击B进入背包，在过滤器中选择需要强化的声骸，并按等级从0开始排序后运行。", group: "声骸管理", settings: [
      setting("必须有双爆", "必须有双爆", 'switch', true, { about: "如果开启，声骸最终必须同时拥有暴击和暴击伤害。如果剩余孔位不足以凑齐双爆，则丢弃" }),
      setting("双爆出现之前必须全有效词条", "双爆出现之前必须全有效词条", 'switch', true, { about: "开启后，在暴击或暴击伤害词条出现之前，前面的所有词条必须都在有效词条列表中" }),
      setting("双爆总计>=", "双爆总计>=", 'number', 13.8, { about: "当声骸同时存在暴击和爆伤时，需要满足 暴击 + (爆伤/2) >= 此数值" }),
      setting("首条双爆>=", "首条双爆>=", 'number', 6.9, { about: "仅检查第一条出现的暴击或暴击伤害是否满足条件, 爆伤/2" }),
      setting("有效词条>=", "有效词条>=", 'whole', 3, { about: "声骸满级时需达到的有效词条数量，若剩余孔位无法凑齐该数量，则停止强化并丢弃" }),
      setting("第一条必须为有效词条", "第一条必须为有效词条", 'switch', true, { about: "如果开启，第一个副词条必须在有效词条列表中且符合数值要求，否则直接丢弃" }),
      setting("有效词条", "有效词条", 'choices', ["暴击", "暴击伤害", "攻击百分比"], { about: "定义哪些属性被视为有效", options: options(["暴击伤害", "暴击", "攻击百分比", "生命百分比", "防御百分比", "攻击", "生命", "防御", "共鸣效率", "普攻伤害加成", "重击伤害加成", "共鸣解放伤害加成"]) })
    ] }),
    page("MergeEchoTask", "合成弃置声骸", { about: "运行前必须有1000个已弃置声骸，每批融合100个。", group: "声骸管理" }),
    page("AutoCombatTask", "自动战斗", { about: "在大世界,深渊,无音区等开启自动战斗", trigger: true, on: true, settings: [
      setting("Auto Target", "自动选取敌人", 'switch', true, { about: "关闭时仅在手动鼠标中键选取敌人后才会自动战斗" }),
      setting("Use Liberation", "使用共鸣解放", 'switch', true, { about: "在大世界中, 不使用共鸣解放以节约时间" }),
      setting("Check Levitator", "检查探索工具是否为控物", 'switch', true, { about: "在秘境中自动战斗时切换控物以判断角色是否处于空中" }),
      setting("Switch to Healer before and after Combat", "战斗前后切换到治疗角色", 'switch', true, { about: "提高角色生存率" })
    ] }),
    page("AutoPickTask", "自动拾取", { about: "大世界自动拾取", trigger: true, on: true, settings: [
      setting("Pick Up White List", "拾取白名单", 'list', ["吸收", "Absorb"]),
      setting("Pick Up Black List", "拾取黑名单", 'list', ["开始合成", "领取奖励", "Claim", "合成台", "开始烹饪"])
    ] }),
    page("AutoLoginTask", "自动登录", { about: "游戏启动后自动登录游戏", trigger: true, on: true }),
    page("Game Hotkey", "游戏快捷键", { about: "声骸, 共鸣技能, 共鸣解放", general: true, settings: [
      setting("Echo Key", "声骸按键(默认q)", 'text', "q"),
      setting("Liberation Key", "共鸣解放快捷键(默认r)", 'text', "r"),
      setting("Resonance Key", "共鸣技能快捷键(默认e)", 'text', "e"),
      setting("Tool Key", "探索工具快捷键", 'text', "t"),
      setting("Jump Key", "跳跃键", 'text', "space"),
      setting("Dodge Key", "闪避键", 'text', "lshift"),
      setting("Wheel Key", "轮盘键", 'text', "tab")
    ] })
  ],
  bettergi: [
    page('instance:daily', '日常', { settings: [
      ...['领取邮件', '合成树脂', '自动秘境', '领取每日奖励', '领取尘歌壶奖励'].map((name, i) => setting(`step:${i}`, name, 'switch', name !== '领取尘歌壶奖励')),
      setting('CompletionAction', '跑完以后', 'choice', '关闭游戏和软件', { options: options(['无', '关闭游戏', '关闭软件', '关闭游戏和软件', '关机']) }),
      setting('PartyName', '刷秘境的队伍', 'text', '日常队'),
      setting('DomainName', '刷哪个秘境', 'text', '忘却之峡', { about: '写 BetterGI 里显示的名称。' }),
      setting('AdventurersGuildCountry', '去哪里的冒险家协会', 'choice', '枫丹', { options: options(['挪德卡莱', '枫丹', '稻妻', '璃月', '蒙德']) }),
      setting('MinResinToKeep', '合成后留下多少原粹树脂', 'whole', 0, { min: 0, max: 200 })
    ] }),
    page('instance:weekly', '周常', { settings: [setting('step:0', '自动首领讨伐', 'switch', true), setting('CompletionAction', '跑完以后', 'choice', '关闭游戏', { options: options(['无', '关闭游戏', '关闭软件', '关闭游戏和软件', '关机']) })] })
  ],
  'ok-sp-xicheng-z': [
    page('DailyUnifiedTask', '一键日常', { about: '勾上的按顺序做完。', settings: [
      ...['城市地产', '邮件', '声望奖励', '成就奖励', '城中漫游/足迹', '侦探行令'].map(name => setting(name, name, 'switch', true)),
      setting('自动历练', '自动历练', 'switch', false),
      setting('历练目标', '历练目标', 'choice', '日常筹备', { options: options(['日常筹备', '潜质探索', '行装整顿', '手法积累']), when: [{ key: '自动历练', any: [true] }] }),
      setting('预留精力（0不预留）', '预留精力（0不预留）', 'whole', 0, { min: 0, max: 240, when: [{ key: '自动历练', any: [true] }] })
    ] }),
    page('TrainingTask', '自动历练', { about: '按目标刷材料。', settings: [setting('历练目标', '历练目标', 'choice', '日常筹备', { options: options(['日常筹备', '潜质探索', '行装整顿', '手法积累']) })] }),
    page('CoffeeTask', '咖啡工坊', { about: '自动制作咖啡。' })
  ]
};
