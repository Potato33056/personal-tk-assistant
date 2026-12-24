# TK 运营中心全量盘点与执行顺序

<a id="ops-tabless-live-1223"></a>

## 2026-12-23 · 第八阶段，关页同步已部署

广州服务已升级至 `8adb8d3`，完整扩展 0.2.118.41 已交付，未代装。已核实来源的有效商家会话可按计划在关页后同步。只将已确认全店范围且新鲜的正数计入未读待办。详见[上线和回退](operations-same-account-handoff.md#ops-tabless-live-1223)及[待实测范围](ui-acceptance-checklist.md#ops-tabless-live-1223)。

<a id="ops-tabless-recheck-1223"></a>

## 2026-12-23 · 第七阶段资金与经营复测

[两项复测](operations-same-account-handoff.md#ops-tabless-recheck-1223)在泰国跨境测试店通过。明确空调整记零，普通缺项保留未知。批量筛选失效时按同店完整分页匹配目录。未扩大到全店上报、多店、多角色或消息正值验收。

<a id="ops-tabless-field-1223"></a>

## 2026-12-23 · 无商家页同步第七阶段，泰国跨境测试店抽查

[关页实测](operations-same-account-handoff.md#ops-tabless-field-1223)已完成单店两次零未读与部分业务核对。调整汇总缺失、经营查询返回样本外商品，未通过整体验收。待核清空记录、筛选及分页语义后再复测。未进入广州升级。

<a id="ops-tabless-integration-1223"></a>

## 2026-12-23 · 无商家页同步第六阶段

[本地综合模拟](operations-same-account-handoff.md#ops-tabless-integration-1223)已覆盖多配置、关页、多站点、迟到的回执、权限变动及未读筛选。已修复 .40 原址覆盖后旧后台误放行登录。重载前提示、重载后放行、冷启动和回退均已复核。没有改变线上版本或交付计数。

<a id="ops-tabless-products-1223"></a>

## 2026-12-23 · 无商家页同步第五阶段

[关页商品目录与商品经营](operations-same-account-handoff.md#ops-tabless-products-1223)已接入本地调度与服务。沿用现有权限、接口和存储，新增目录序号校验及多配置数量复查。没有新增开关或依赖。尚未进行综合验收、实店长测或交付。

<a id="ops-tabless-finance-1223"></a>

## 2026-12-23 · 无商家页同步第四阶段

[本地关页读取与分项处理](operations-same-account-handoff.md#ops-tabless-finance-1223)覆盖健康明细、店铺资料、SPS、成长、限单、二审、跨境保证金、账单与回款。沿用原商家权限和服务接口，未新增依赖。商品目录与商品经营仍需页面。未改变上线版本或交付计数。

<a id="ops-unread-local-1223"></a>

## 2026-12-23 · 无商家页同步第三阶段

[客户未读与提醒](operations-same-account-handoff.md#ops-unread-local-1223)已接入本地扩展、模拟服务、大盘和店铺管理。独立于待回复差评、健康和商品开关。复用原有权限、接口和存储，无新增依赖。未打包或上线，不增加交付计数。

<a id="ops-tabless-scheduling-1223"></a>

## 2026-12-23 · 无商家页同步第二阶段

[本地调度与授权](operations-same-account-handoff.md#ops-tabless-scheduling-1223)已覆盖登录首轮、分站核验、重复触发合并、断网补查和短任务优先。保持现有开关及普通成功间隔。未增加已交付功能计数。未读接入、其他模块的关页采集和真实环境验收另列。

<a id="ops-deposit-type-live-1223"></a>

## 2026-12-23 · 店型补报已部署广州，完整扩展 .40 已交付

服务和扩展均来自 `6005ccd`。店型补报、待确认及错误分流已通过隔离模拟。线上已核对本土免缴和历史失败的并存情况，未按国家直接改写历史。新扩展正式店铺的上报结果待核。见[交付](operations-same-account-handoff.md#ops-deposit-type-live-1223)与[验收](ui-acceptance-checklist.md#ops-deposit-type-live-1223)。

<a id="ops-deposit-type-receipt-1223"></a>

## 2026-12-23 · .39 店型补报（仅本地）

保证金按已确认本土、店铺类型待确认、权限不足、请求失败分开展示。本土和待确认店铺保留列表，排除旧余额、标记、补缴及失败提醒。资金与回款独立处理。见[回执与重试](operations-same-account-handoff.md#ops-deposit-type-receipt-1223)和[模拟验收](ui-acceptance-checklist.md#ops-deposit-type-receipt-1223)。已交付包和广州环境未更新。

<a id="ops-local-deposit-live-1223"></a>

## 2026-12-23 · 广州上线与 .39 交付

第 130～133 项按店型处理保证金的服务已升级。完整扩展 0.2.118.39 预设广州地址，权限与 .38 一致。已绑定店铺在新版插件核对商家身份后才会更新店型，网页刷新只重新读取现有记录。未按国家或历史失败推断店型。见[升级与回退](operations-same-account-handoff.md#ops-local-deposit-live-1223)和[验收范围](ui-acceptance-checklist.md#ops-local-deposit-live-1223)。

<a id="ops-local-deposit-1222"></a>

## 2026-12-22 · 第 130～133 项及相关展示、统计与提醒（本地）

星轨按用户确认的规则对已识别的本土店显示「本土店无需缴纳保证金」。保证金管理、店铺管理、店铺详情与导出保留店铺，不把免缴写成余额为零、未开户或未同步。保证金汇总、币种分组、补缴和提取筛选、异常提醒及部分同步判定排除本土店的保证金，其他资金和经营指标仍按原口径统计。跨境店保留原有采集、分页、标记、明细、部分失败重试和提醒。历史店铺无明确类型时不能仅凭墨西哥站点判为本土。见[身份核对与兼容](operations-same-account-handoff.md#ops-local-deposit-1222)。

<a id="ops-health-followup-1222"></a>

## 2026-12-22 · 健康同步回执与资金、保证金、经营指标分开显示（本地）

绑定只确认店铺授权，第一批回执只反映健康数据。插件健康面板与个人中心显示本浏览器最近检查的店铺、站点和结果。资金和保证金分别显示更新或未读全。回执丢失后查到已保存，仍检查本次分项缺失、截断和读取错误。部分成功不能推断整店数据齐全。资金原币、折算及分项退避口径未变。见[调度与恢复](operations-same-account-handoff.md#ops-health-followup-1222)。

<a id="ops-fx-live-1222"></a>

## 2026-12-22 · 第 135～153 项，广州独立取价已上线

[独立任务](operations-same-account-handoff.md#ops-fx-live-1222)在广州获取公开行情。资金与保证金的人民币估值使用同一只读缓存，原币采集、店铺授权和插件不变。[线上核对](ui-acceptance-checklist.md#ops-fx-live-1222)单列接口与页面结果，参考汇率不代表实际结汇价。 正式登录后 MXN、THB 均可读取，在途及两个月回款的人民币估值核对通过。行情重复时保留有效旧价，独立任务取到更新后网页自动恢复。缺资金摘要仍独立标记。

<a id="ops-fx-worker-1222"></a>

## 2026-12-22 · 第 135～153 项，汇率缓存和估值有效期

[本地第二步](operations-same-account-handoff.md#ops-fx-worker-1222)沿用原币、倒数精度、人民币汇总和按币种舍入。报价依据 [fxapi.app 公开汇率表](https://fxapi.app/) 的行情时间，独立任务正常每 5 分钟刷新，超时 8 秒。失败后按 30、60、120、240、300 秒退避，遇到更长的 `Retry-After` 以其为准。重启会读取下次允许取价的时间。部分币种报价无效时先保存有效币种，对有问题的返回提前复查。旧行情不能覆盖新行情或延长有效期。

登录态 `GET /api/v1/finance/rates` 只读缓存。继续按币种返回 `rates`、`fetchedAt`（行情时间）和 `stale`，补充服务时钟 `asOf`、网页复查间隔 `nextCheckMs` 和可选的错误类别 `issue`。网页可见时自动复查，和外部取价分开计时。取价失败时明示原因，未满 15 分钟的旧价标明沿用。正常报价满 5 分钟标为旧价，满 15 分钟撤下。没有可用行情时保留原币，缺摘要的店铺仍独立提示。没有改变结算、采集或扩展权限。

<a id="ops-funds-fx-1222"></a>

## 2026-12-22 · 广州 .37 资金链路补验，沿用第 135～153 项

[本次升级](operations-same-account-handoff.md#ops-funds-fx-1222)不增加盘点项。已结算和调整分别读取账单订单汇总，已付款取账单详情汇总，未结算取待结算统计。四项按同币核验，回款单独读取。最近同步、在途明细与导出共用失败定位。原始响应、登录信息和错误正文不进入诊断。

登录后，保证金和在途资金页按需使用 [fxapi.app 人民币汇率表](https://fxapi.app/api/cny.json)估算人民币金额。页面可见且需要外币折算时每 5 分钟刷新，同一服务的多份浏览器配置共用报价。以来源的行情时间为准，满 5 分钟标注「沿用上次报价」，满 15 分钟停止折算。缺价或币种未知时保留原币金额，并说明未计入人民币合计的部分。

保证金、在途资金和月回款的人民币估值使用当前有效的参考汇率。已付款原币、单笔历史成交汇率及回款记录不变，实际到账以收款账户为准。演示与真实账户分开。见[验收及边界](ui-acceptance-checklist.md#ops-funds-fx-1222)。

<a id="ops-auto-eight-1222"></a>

## 2026-12-22 · 广州自动同步发布范围

[日用服务和 .36 完整扩展](operations-same-account-handoff.md#ops-auto-eight-1222)已按顺序完成[发布及复核](ui-acceptance-checklist.md#ops-auto-eight-1222)。广州是唯一云端入口。每份浏览器配置只需一份完整扩展。未远程替换已安装版本。

- 登录扩展后检查当前配置中已绑定、会话有效的商家店铺，按权限、开关和各项到期时间采集。网页单独登录不会触发插件登录或自动绑定。浏览器停用时，云端无法代替商家后台采集。
- .35 保留原接口兼容，但不参与新调度。同店多个配置尽量统一升级，过渡期避免旧版手动同步与新版同时进行。待核提交先查结果。
- 线上验证限于在用服务、原库副本、资源和鉴权。模拟数据只进入隔离的本地服务。自用 185/206、原版核对 147/206 不变。原 14 项外部依赖、7 项实体机长测仍未销项。

<a id="ops-auto-seven-1222"></a>

## 2026-12-22 · 自动同步第七阶段的覆盖范围

[本地模拟结果](ui-acceptance-checklist.md#ops-auto-seven-1222)和[升级注意事项](operations-same-account-handoff.md#ops-auto-seven-1222)。数据来源、授权范围和各模块同步周期均未扩大。自用 185/206、原版核对 147/206 不变，14 项外部依赖和 7 项实体机长测未销项。

| 条件 | 实际行为 |
| --- | --- |
| 两份配置登录同一店 | 两边各自验证身份。服务只给一份配置本轮采集授权。另一份到期再查。 |
| 普通商家后台首页 | 已绑定且权限有效时，无需进入商品管理。关闭商品和健康同步后，仍可独立读取获准的经营摘要、保证金、账单和回款。 |
| 网络恢复或后台重启 | 先检查原任务结果再申请新任务。5 分钟重试只恢复检查，不缩短正常采集周期。 |
| 快速切店、账号变更或撤权 | 已失效的读取不能写入下一店。新页面要重新接受校验。验证码、平台限流和未授权模块均保留原停止条件。 |
| 旧版原目录升级 | 同址已标记的登录可继续使用。旧后台不能供新版界面登录。模拟覆盖了扩展原 ID，未验证卸载后重装或更换扩展 ID。 |

<a id="ops-auto-six-1222"></a>

## 2026-12-22 · 自有替换的覆盖范围

[阶段交接](operations-same-account-handoff.md#ops-auto-six-1222)与[本地模拟验收](ui-acceptance-checklist.md#ops-auto-six-1222)。自用 185/206、原版核对 147/206 不变。原专项 14 项外部依赖和 7 项实体机长测仍待单独核验。

| 场景 | 可用来源和限制 |
| --- | --- |
| 选品与货源 | 星轨选品按当前账号、自备清单、站点及已有报价查看和收藏。普通配置不内嵌第三方榜单。商家后台热卖榜工具与 1688 国内同款按需使用，不能据此声称已取得全市场榜单。 |
| 图像与视频 | 星轨图片工作台支持商品套图、A+ 详情、爆款图复制、批量套图、六宫格和精修。视频生成、视频智能体及视频转提示词均未接通。 |
| 第三方搜图 | 经用户确认保留 `www.temaishuju.com` 的 1688 以图搜款。商品主图会离开本机。须在对应单条操作或本批次明确确认，图搜服务与妙手均依赖外部可用性。不能把这项能力计为星轨自建服务。 |
| 其他工具 | 达人邀约仅核对店铺身份。妙手修图记录、商机历史、标题历史仍按浏览器配置保存。商品侵权初筛由扩展发起，网站查看已同步的结果。普通读取不产生付费模型调用。 |
| 升级与历史 | 旧地址只出现在运行时拒绝规则里。保留内部兼容键、历史资料及来源和许可记录。新活动、排期、提报去重与用户已有设置分开验证。旧版外站功能没有迁入或仿造数据。 |

<a id="ops-auto-five-1222"></a>

## 2026-12-22 · 商品经营与相关来源 D13～D24

本地[自动采集和显示范围](operations-same-account-handoff.md#ops-auto-five-1222)与[验收记录](ui-acceptance-checklist.md#ops-auto-five-1222)。原自用 185/206、原版核对 147/206 不变。14 项外部依赖、7 项实体机长测继续保留。

| 编号 | 来源和本阶段边界 |
| --- | --- |
| D13 | 商家商品列表和商品经营分析。完整目录关联库存、促销、总体 5 项、视频 8 项、商品卡 9 项、加购 1 项，按站点、商品、日期范围、时区和采集时间核对。订单数不等于订单明细。 |
| D14 | 目录沿用已有关键词、品牌词、违规证据和自有初筛结果的关联。登录不会运行付费检测。没有证据的商品不能推定安全。 |
| D15 | 星轨自备清单、收藏、词库、报价及工单按原账户范围读取。此次未核实广州清单配置。 |
| D16 | 商品状态取自目录。编辑资料、图片、资质及类目要求仍由原工具按需读取，不能推算全量审核工单。 |
| D17 | 商机数据依赖当前类目、商品、关键词和已选候选。没有完整云端来源。登录不自动提报或重放。 |
| D18 | 商家热卖榜沿用真实商家页面和有效上下文，缺少地区时不再跳往美国商品页。自店销量和市场榜分开。外站嵌入留在第六阶段。 |
| D19 | 只同步商品列表实际返回的促销关联。独立活动排期仍依赖营销页面，不触发创建、续场或结束活动。 |
| D20 | 工作台本机任务、机型资料、SHEIN 与妙手采集箱维持原触发和待核记录。登录不自动认领、推送或发布。 |
| D21 | 多鸿 ERP、图库和美客多依赖另行授权。未据此取得 TK 全量订单、履约、退货及售后。 |
| D22 | 达人、公开商品、FastMoss、联盟和视频依赖各自页面。未接完整 CRM，不自动下载、导出或邀约。 |
| D23 | 自有模型和参考汇率仍按原操作使用。未调用付费模型，不上传密钥，不用参考汇率折算 GMV。 |
| D24 | 广告、GMV Max、自动规则、BC 和发布能力仍有本机模拟或外部依赖，未接入日用真实全量数据，不自动投放。 |

**2026-12-21 · 自动同步第四阶段。** [经营、保证金、账单和回款独立采集](operations-same-account-handoff.md#ops-auto-four-1221)已完成[本地模拟](ui-acceptance-checklist.md#ops-auto-four-1221)。商品数量仍只取真实商品响应。自用 185/206、原版核对 147/206 不变，14 项外部依赖和 7 项实体机长测保持待核。

**2026-12-21 · 自动同步第三阶段。** [账号和卖家页触发、授权与跨配置调度](operations-same-account-handoff.md#ops-auto-three-1221)在本地完成。[离线验收](ui-acceptance-checklist.md#ops-auto-three-1221)不代替真实店铺或实体双机验证。自用 185/206、原版核对 147/206 不变。14 项外部依赖、7 项实体机长测留待后续。

**2026-12-21 · 自动同步第二阶段。** [待办判定、统计口径、金额和数据完整性](operations-same-account-handoff.md#ops-auto-two-1221)已做本地修正。[模拟验收 T01～T15](ui-acceptance-checklist.md#ops-auto-two-1221)不计作真店或线上验收。自用 185/206、原版核对 147/206 不变，14 项外部依赖和 7 项实体机长测继续保留。

**2026-12-21 · 广州网页。** [第 38、86 项首次使用与访客演示](ui-acceptance-checklist.md#ops-guest-1221)按自用要求调整。只有访客可看示例，登录后不展示演示店。自用 185/206、原版核对 147/206 及待验范围维持原统计。

**2026-12-21 · 广州阶段七。** [完整扩展已交付](operations-same-account-handoff.md#ops-gz-seven-1221)。[成品验包与模拟升级](ui-acceptance-checklist.md#ops-gz-seven-1221)单独记录。自用 185/206、原版核对 147/206 不变。14 项外部依赖和 7 项实体机长测仍保留。未操作比特或真店。

**2026-12-21 · 广州阶段六。** [原 HTTPS 入口与完整扩展](ui-acceptance-checklist.md#ops-gz-six-1221)在临时库通过两店模拟短测。自用 185/206、原版核对 147/206 不变。两份浏览器配置运行在同一台电脑，14 项外部依赖和最后 7 项实体机长测仍保留。未操作真店或比特。

**2026-12-21 · 广州日用服务。** [原址切换及验证](operations-same-account-handoff.md#ops-gz-live-1221)完成。自用 185/206、原版核对 147/206 保持原口径。此次验证覆盖云端版本、登录和页面，未逐项验收真实平台能力。14 项外部依赖和 7 项长测仍待核实。

2026-12-15，初始盘点基线为星轨开发提交 `0a3c518`。对照极光插件 v3.3.2、官网公开演示与[分产品更新日志](https://www.91jiguang.com/changelog)。[可筛选的 206 项总表](operations-inventory.xlsx)汇合[一期 01～95 的逐项进度](operations-phase1-progress.md#逐项进度)和[增补 96～206](operations-inventory-items.md)。[原始五表工作簿](operations-phase1-95.xlsx)按原样保留，R4 当时的建议与当前执行状态分列。项目进度总表仍使用独立的 [01～36 编号](project-progress.md)。

**本机复核至 206**　已验[店铺摘要](operations-same-account-handoff.md#ops-shop-summary)、[资金读取与网页](operations-same-account-handoff.md#ops-finance)、[大盘和原五页](operations-same-account-handoff.md#ops-dashboard)、[商品、风控和选品入口](operations-same-account-handoff.md#ops-products)及[登录后的菜单和个人词库导入](operations-same-account-handoff.md#ops-auth-pages)。[模拟验收](ui-acceptance-checklist.md#ops-auth-pages)仅覆盖各项明确列出的行为。广州和比特 R5 保持原状。

## 先看结论

**2026-12-21 · 部署准备单列。** [广州 R5 本地整合与模拟回退](operations-same-account-handoff.md#ops-gz-r5-local)通过。自用 185/206、原版核对 147/206 不变。保留 14 项外部依赖，03、09、10、40、41、43、128 的实体长测仍放最后。

**第一百二十八批，2026-12-19。** [第 200 项本机试听与混音](operations-same-account-handoff.md#ops-local-15)通过自用验收，支持本人选片、选音频、取消及导出混音 WebM，已核对音画轨和二次调音。自用 185/206，剩余 14 项外部依赖，另留 7 项长测。新增[本人表格读入](operations-owner-data.md#本机表格)，修复断开广告户后的试运行记录范围和跨到期时间的排期取消。平台曲库和成片仍待核，原版进度 147/206。

**第一百二十七批，2026-12-19。** [本人 AI 初筛](operations-ai-check.md)覆盖自用第 159、166、167 项。插件在确认后使用本人文字模型。只把已核对的图文结果摘要回传同店。运营中心仅归集在售且图文相符的记录，满 15 天失效。自用 184/206，原版仍为 147/206，原模型与线上效果未核。

**第一百二十六批，2026-12-19。** [自用执行表](operations-personal.md)复核 52 项。34 项达到当前内部使用标准，8 项支持自备资料，7 项含模拟环节，3 项需外部接入。第 80 项普通服务可重绑，原版口径转为部分实现。原版 147/206，另有 7 项长测尚未执行。见[开发记录](operations-same-account-handoff.md#ops-personal-52)。

**第一百二十五批，2026-12-19。** [不登录原站的复核](operations-same-account-handoff.md#ops-offline-verification)覆盖全部 59 项。12 项更新店铺摘要、重复记录、筛选提示或模拟发布，余下 40 项缺少后续依据，7 项实体机长测暂缓。没有把模拟结果计为原站验收。

**第一百二十四批，2026-12-19。** [选品和判罚来源](operations-same-account-handoff.md#ops-choice-proofs)复核 163、164、172、176。网页和插件共用本页取消勾选，工单和品牌词可同看，缺标题单独说明。原站导出和云端样本继续待核。

**第一百二十三批，2026-12-19。** [模拟规则冲突](operations-same-account-handoff.md#ops-rule-conflicts)复核 190、193，关联 191。同一计划按视频去重后核对各条规则的最低保留数。未推定原站执行顺序。

**第一百二十二批，2026-12-19。** [词库证据](operations-same-account-handoff.md#ops-library-evidence)复核 164、169、170、173。保留模拟审核说明与判罚发生国家。缺少范围不再给其他站点标风险。仍需核实真实词库的权限、提取和比对规则。

**第一百二十一批，2026-12-19。** [第 86 项](operations-same-account-handoff.md#ops-first-use-complete)按一期网页要求验到首家模拟店。完成 147 项，未结 59 项。[正式安装与人工授权](ui-acceptance-checklist.md#ops-install-release)仍待发布前核验。

**第一百二十批，2026-12-19。** [商品同步预检](operations-same-account-handoff.md#ops-preflight-timing)复核 156、158。原包与本机对照 11 组返回或异常情况。核对手动记录期间更换身份不会继续原预检。真实服务授权和预检返回待核。

**第一百一十九批，2026-12-19。** [商品风险提示](operations-same-account-handoff.md#ops-badge-readback)复核 155、159、160。对照原包校正已过天数和复查时间。星轨另处理存储不足、迟到的写入。线上检测来源及返回时间仍待核。

**第一百一十八批，2026-12-19。** [退款和回款](operations-same-account-handoff.md#ops-finance-coverage)复核 94、133、140、145、152、154。原函数对照与星轨本地留存分开验收。极光服务的历史合并、保留和汇率来源仍待核。

**第一百一十七批，2026-12-19。** [本店判罚与图文](operations-same-account-handoff.md#ops-penalty-list)补齐 73、125、163、172。在本机提供清单后，工单与商品的对应关系不再等待图片、标题或全店同步。原站生成清单的规则未确认。

**第一百一十六批，2026-12-19。** [工单与商品双向核对](operations-same-account-handoff.md#ops-read-evidence)复核 73、89、90、92、93、125、163、172、204。近四批覆盖未结项中的 19 项，另核 184、187～189。完成 146 项，未结 60 项，其中 7 项实体机联测留到最后。

**第一百一十五批，2026-12-19。** [多窗口发布记录和排期](operations-same-account-handoff.md#ops-publish-history)复核 194、197、203、206。旧窗口刷新时不再显示已断开账号名称，删除和取消后不返回变更前的列表。完成 146 项，未结 60 项。

**第一百一十四批，2026-12-19。** [广告计划和素材的修改记录](operations-same-account-handoff.md#ops-ad-history)复核 182、184、187～190、193、206。补回单建、批建、编辑、视频授权和挂商品等模拟变更。真实审批、规则顺序和回执待核。完成 146 项，未结 60 项。

**第一百一十三批，2026-12-19。** [店铺搁置与解绑核对](operations-same-account-handoff.md#ops-grant-receipt)复查 79、80、83、90、206。核对多端反复改变授权、读到旧列表、模拟解绑与同名重登。实店重绑、历史及退出联动未核。完成 146 项，未结 60 项。

**第一百一十二批，2026-12-18。** [插件销量榜与网页选品](operations-same-account-handoff.md#ops-ranking-panel)复核 175、176、179。已验本机登录、九站手动查询、收藏冲突、商品和报价预览。真实数据、费用与导出待核。完成 146 项，未结 60 项。

**第一百一十一批，2026-12-18。** [资金分页和明细](operations-same-account-handoff.md#ops-finance-pages)复核 94、133、137、140、141、152、154。修复重复页覆盖、单笔汇率丢失和旧页误标。原服务留存、冻结来源、标记与本人换汇待核。完成 146 项，未结 60 项。

**R33 交付，2026-12-18。** [核对包内资料与使用步骤](operations-portable-kit.md#r33-extension)。扩展含商品工作台当前页匹配、备注筛选及旧回执校验，配套离线版含运营网页。包内 206 项对照来自运营提交 `36abbce`。保持完成 146、未结 60，交付不增加完成项。

**第一百一十批，2026-12-18。** [旧检测和品牌词](operations-same-account-handoff.md#ops-risk-task-scope)复核 159、164、166～168、173。修复旧任务错店传播、无效主图误认和全局标记显示不一致。实际检测回流、线上样本、判同和品牌提取仍待核。完成 146 项，未结 60 项。

**第一百零九批，2026-12-18。** [选品类目与使用次数](operations-same-account-handoff.md#ops-selection-countries)核对 176、204。逐站核对官网九站三级菜单。星轨本机模拟选品与本机助手不计次。线上收藏、原版勾选导出和真实读取授权未证实。完成 146 项，未结 60 项。

**第一百零八批，2026-12-18。** [同站判罚商品](operations-same-account-handoff.md#ops-penalty-links-check)复核 73、93、125、163、172。商品反查可用当前工单自己的商品号，补查图文只挂到同站唯一工单。93、142、153 的官网空账号导出均只弹引导。完成 146 项，未结 60 项。

**第一百零七批，2026-12-18。** [健康卡片与明细](operations-same-account-handoff.md#ops-health-link-scope)保留已生效的店铺范围，按用户决定单列与官网演示的差异。复核 79、89、90、92、93。单店 1 条、严重分组待处理 7 条、跨页 21 条均已通过模拟样表验证。完成 146 项，未结 60 项。

**第一百零六批，2026-12-18。** [跨机分项写入](operations-same-account-handoff.md#ops-metrics-observed)确认 129。完成 146 项，未结 60 项。用户已将全部长测移至[最终验收](ui-acceptance-checklist.md#ops-metrics-observed)。09、10、40、41、43、128 仍待验证。原私服的历史留存和换汇规则继续列在 94、154。

[R32 模拟体验](operations-portable-kit.md#r32)使用运营提交 `f3e28fc` 的进度快照，完成 145 项、未结 61 项。商品工作台变动和交付工具独立记录。之后的跨机结果以仓库中[当前未结清单](operations-open.md)为准。

[R31 入口修订](operations-same-account-handoff.md#ops-preview-navigation)核对本机体验工作台直达大盘和商品页。进度页增加 R31，重建旧版对照时只列当时的历史。此次保持完成 145 项、未结 61 项。

[R31 离线包](operations-portable-kit.md)同时带有运营中心、独立测试浏览器、插件和旧订单三步图解。工作台修正按原项目总表记录，未重复计算到运营中心 206 项。此包进度快照为 145 项完成、61 项未结。

[R30 源码核对](operations-same-account-handoff.md#ops-r30-source)补充新旧商品工作台的提交关系及双机首轮进度。进度页可查看 R29 到 R30 的 3 项变化。

**R30 整合交付，2026-12-18。** [同一插件、两个模块](operations-integrated-kit.md)使用运营中心 2f35fe9 和商品工作台 5075e9f。15 个网页入口共用本机模拟账号。交付与升级验收不增加专项完成数，沿用双机第一轮的 145/206，后续按原编号更新。

**第一百零五批，2026-12-18。** [双机模拟验收](ui-acceptance-checklist.md#ops-two-hosts)通过 44、45、87。完成 145 项，未结 61 项。两台实体电脑覆盖五个站点。03 要求五台电脑，09、10、40、41、43 的自然计时和 128、129 的独立周期另列。

**R29 本机模拟更新。** [构建和升级](operations-same-account-handoff.md#ops-r29-local)基于 6652986。包内进度为当时的 142 项完成、64 项未结，后续验收继续按原编号记入本表。

[13 项原版依据与缺口](operations-original-evidence.md)按编号列明证据。181 复核 3.3.2 商城采集导出，区分原插件本地文件与榜单内嵌页。82～84 补充插件日志和官网会话说明。

**第一百零三批，2026-12-18。** [单独查看未结 64 项](operations-open.md)。保留 206 项中的原编号，列出本机已验范围和每项缺口。[断开账号时的读取](operations-same-account-handoff.md#ops-disconnect-reads)关联 182、190、193、194、201、206。完成 142 项，未结 64 项。

**第一百零二批，2026-12-18。** [同店多工单与退款金额](operations-same-account-handoff.md#ops-penalty-refund)。修复剩余工单入口消失和退款金额、币种错配。冻结时间按已存独立记录核对。涉及 73、125、133、137、140、142、163、172。完成 142 项，未结 64 项。

**第一百零一批，2026-12-18。** [同机双配置计时复验](operations-same-account-handoff.md#ops-observed-17-20)。R17、R18、R20 均通过 6 小时开关和 15 小时自动读取检查。R20 从个人中心实际登录 4 次。完成 142 项，未结 64 项。实体双机仍需另验。

**R28 本机测试更新，2026-12-18。** [解压和使用](operations-same-account-handoff.md#ops-r28-local)。按 7b9f20c 构建，较 R27 复核 13 个未结项和 2 个已完成项。完成 142 项，未结 64 项。原版 CSV 的列及范围仍未核实。

**第一百批，2026-12-18。** [窄屏登录菜单](operations-same-account-handoff.md#ops-signed-menu)复核 95、205。官网已登录演示与星轨的 15 个站内页面入口及独立货盘相符。员工账号与实际店铺范围未核。完成 142 项，未结 64 项。

**第九十九批，2026-12-18。** [本机只读助手](operations-same-account-handoff.md#ops-read-input)核对 204。修正空筛选和编号校验，保留既有模拟店。实际账号授权及返回原件仍待核。完成 142 项，未结 64 项。

**第九十八批，2026-12-18。** [分项同步](operations-same-account-handoff.md#ops-metric-backoff)复核 128、129。模拟两路登录和双标签页。重试只影响原店已到期的分项。实体机待验。完成 142 项，未结 64 项。

**第九十七批，2026-12-18。** [保证金、发布账号及单向交接](operations-same-account-handoff.md#ops-final-marker-session)。复核 37、82～85、141、194、197、198、203。星轨到期保护已验，原站登录期限与平台权限仍待核。完成 142 项，未结 64 项。

**R27 本机测试更新，2026-12-18。** [解压和使用](operations-same-account-handoff.md#ops-r27-local)。按 57517c8 构建，较 R26 复核 19 个未结项及 8 个已完成项。完成 142 项，未结 64 项。第九十七批起的改动另计。

**第九十六批，2026-12-18。** [在途资金、回款和样表](operations-same-account-handoff.md#ops-transit-values)复验 147～151、153、154。完成 142 项，未结 64 项。原站历史取价、修正及 CSV 列和范围待核。

**第九十五批，2026-12-18。** [广告户确认与素材接收](operations-same-account-handoff.md#ops-sample-grants)复核 84、182、193、196、199。原站登录期限、授权、平台回执和媒体清理待核，完成 142 项，未结 64 项。

**第九十四批，2026-12-18。** [处罚商品补查](operations-same-account-handoff.md#ops-penalty-login)。复验 73、125、163、172。模拟服务在原设备登录到期后不再返回工单或保存半批商品。完成 142 项，未结 64 项。

**第九十三批，2026-12-18。** [选品报价和分站收藏](operations-same-account-handoff.md#ops-selection-quotes)。复验 175～179。真实选品查询、外部价格与收费导出未接。仍完成 142 项、未结 64 项。

**R26 本机更新，12 月 17 日打包，12 月 18 日复验。** [本机使用和版本范围](operations-same-account-handoff.md#ops-r26-local)。构建点 63c04c6 较 R25 复核 16 个未结项和 9 个已完成项。完成 142 项，未结 64 项。第九十一批及以后的修正另计。

**第九十二批，2026-12-18。** [93、142、153 的下载核对](operations-same-account-handoff.md#ops-sample-download)。三种星轨样表先加载生成组件，再核对同一登录和列表。未新增导出入口。原 CSV 未取得，仍完成 142 项、未结 64 项。

**第九十一批，2026-12-17。** [同款提示与归属](operations-same-account-handoff.md#ops-linked-product-warning)。更新 159、163、166～168、172。站点或商品编号冲突时不沿用检测记录。保留单独核实的本店判罚与标题命中。仍为 142 项完成、64 项未结。

**第九十批，2026-12-17。** [04、38、41、43、83～85、129、155、156、158、170](operations-same-account-handoff.md#ops-late-shop-changes)核对登录到期和提交先后。完成 142 项，未结 64 项。模拟事务验证不能证明原站有效期及跨机同步。

**第八十九批，2026-12-17。** [03、04、81～85、140、152、159](operations-same-account-handoff.md#ops-detail-session)补证本机登录期间的明细保护。保留登录时限和旧回执。原站的免登、退出联动和续期规则仍待核。

**第八十八批，2026-12-17。** [94、133、137、140、145、154](operations-same-account-handoff.md#ops-refund-fields)用原包和模拟库复核退款字段及旧凭证。其他退款标识、本人汇率与历史修正仍待核。本批没有新增完成项。

**第八十七批，2026-12-17。** [99 与 86、91](operations-same-account-handoff.md#ops-intro-demos)按公开功能介绍重验三主题。补互动和窄屏演示，仍按原编号计。安装地址与人工授权未结。

**R25 本机更新，2026-12-17。** [使用与验收](operations-same-account-handoff.md#ops-r25-local)。从 3daab7c 打包，较 R24 复核 14 个未结项和 9 个已完成项。R8 剩下的 104 项中，40 项完成、15 项状态前进、其余 49 项补充证据或限制。仍有 64 项未结。

**第八十六批，2026-12-17。** [手动同步与回执](operations-same-account-handoff.md#ops-manual-sync-receipt)复核 04、08、12、40、44、61、65、94。确认单次和分批保存后掉线均不自动重发，手机宽度及桌面已验。实体跨机和原站留存待核。142 项完成，64 项未结。

**第八十五批，2026-12-17。** [多端列表与会话有效期](operations-same-account-handoff.md#ops-overview-session)复核 03、81～85。已验网页和插件到期前后、读取中途退出与同设备重登。原站期限和授权数据范围仍待核。142 项完成，64 项未结。

**第八十四批，2026-12-17。** [窄屏导航和待办](operations-same-account-handoff.md#ops-mobile-menu)复核 86、95～98、100 和 205。官网访客 1024 与 1025 像素分界已核，星轨宽窄入口统一。尚未据此确认员工权限。142 项完成，64 项未结。

**R24 本机更新，2026-12-17。** [使用与验收](operations-same-account-handoff.md#ops-r24-local)。源提交 192d570，包含第七十五至八十二批。较 R23 有 14 个未结项和 17 个已完成项更新验收记录，完成数未变。从 R8 当时剩下的 104 项看，40 项完成、55 项推进、9 项表内记录未动。第八十三批对 74 的复核在此包之后。

**第八十三批，2026-12-17。** [旧评价回包与共享导出](operations-same-account-handoff.md#ops-review-sharing)修正 74、75、94 的旧记录兼容边界。模拟旧库、旧服务和共享导出复测通过。原站遮盖、上传和留存仍待核，完成数不变。

**第八十二批，2026-12-17。** [资金明细及店名菜单](operations-phase1-progress.md#review-finance-detail-columns)复核 67、115、137、140、152。保证金、回款表的金额靠右，状态分开，六页店名菜单按已核顺序显示五项跨页入口。完成 142，未结 64。

**第八十一批，2026-12-17。** [多店回款](operations-phase1-progress.md#review-funds-expanded)复核 151、152、153。筛选暂时隐藏店铺后回到全部币种，恢复已核明细。只在原列表内沿用，失效会话清空。已完成 142，未结 64。

**第八十批，2026-12-17。** [长表分页](operations-phase1-progress.md#review-list-pages)核对 67、93、113、142、153。五页的分页跟随表格下缘，低矮横屏正常滚动。三份星轨样表继续按已应用的条件导出，原文件范围待核。已完成 142，未结 64。

**第七十九批，2026-12-17。** [健康详情双栏](operations-phase1-progress.md#review-health-columns)复核 67、123、124。用原站公开演示核实 1024 与 1025 像素两侧布局和右侧评价抽屉。保留星轨深浅色、状态文字和明细操作。完成 142，未结 64。

**第七十八批，2026-12-17。** [演示评价](operations-phase1-progress.md#review-example-days)复核 75、89、104、123、124。七店合计 40 条，筛到有未回复的六店后为 39 条，其中未回复 18 条。本人账号跨日和服务端保存范围仍待核。完成 142，未结 64。

**第七十七批，2026-12-17。** [申诉截止](operations-phase1-progress.md#review-demo-deadlines)复核 70、88、93、101、110、125、126。演示临期四条的日期随重开时刻变化，待处理 15 条中有 3 条正在审核。完成 142，未结 64。

**第七十六批，2026-12-17。** [风险卡和近七天](operations-phase1-progress.md#review-home-risk)复核 105、106、110、159、163、167。官网的近七天数随访客示例时间变化，已核 13、12、11 三种结果。登录页只汇总已取得的站点数据。完成 142，未结 64。

**R23 本机更新，2026-12-17。** [使用和验收](operations-same-account-handoff.md#ops-r23-local)。对应第七十至七十四批。随包进度对照页从 R22 至 aa0f617 有 9 个未结项和 16 个已完成项更新验收记录，完成数未变。从 R8 开始的 104 个未结项里，40 个完成，55 个推进，9 个记录不变。

**第七十五批，2026-12-17。** [发布账号变更和带图导出](operations-phase1-progress.md#review-publishing-scope)复查 182、194、201、203、206。模拟读数不混用旧账号，导出前复核全部页。真实授权与远端删除待核。完成 142，未结 64。

**第七十四批，2026-12-17。** [健康与评价](operations-phase1-progress.md#review-health-list)核对七店、六店、严重三店、单店和空组。未回复店的评价详情仍从差评开始。89 的原站本人账号跨日边界未核。完成 142，未结 64。

**第七十三批，2026-12-17。** [店铺主表与筛选](operations-phase1-progress.md#review-store-list)对照官网公开演示。补齐搁置和还原引导、独立的保证金同步时间与 SPS 颜色。117、121 的字段来源仍待核，完成 142，未结 64。

**第七十二批，2026-12-17。** [三份星轨样表](operations-phase1-progress.md#review-sample-freshness)在本机模拟店分别核对每页 20、50、100 条的导出范围。资金分项失败和沿用的数据与网页一致。93、142、153 仍缺极光原件，完成 142，未结 64。

**第七十一批，2026-12-17。** [词库与判罚库](operations-phase1-progress.md#review-keyword-drafts)核对 169～171、174，关联 162、172、173。判罚库支持每页 200 个，保留每页 20 个的星轨旧链接。本人标志与删除权限分别核对。全局审核与撤销仍待核，完成 142，未结 64。

**R22 本机更新，2026-12-17。** [使用和验收](operations-same-account-handoff.md#ops-r22-local)。构建点 628a3dc。R8 的 104 个未结项中，40 项完成，55 项状态或验收说明有变化，9 项记录不变。R21 至 R22 有 8 个未结项和 9 个已完成项的验收记录更新。仍为 142 项完成、64 项未结。原版 CSV 与云端检测继续待核。

**第七十批，2026-12-17。** [在途与月回款](operations-same-account-handoff.md#ops-funds-card-rates)更新 135、148～150、152、154，核对 85 笔与 3 种搁置范围。仅演示使用样例时点和汇率。第 154 项未取得原服务取价与留存依据，保持 142 项完成、64 项未结。

**第六十九批，2026-12-17。** [主图指纹](operations-same-account-handoff.md#ops-fingerprint-status)更新 158、159、161、162、164。官网在架 208、下架 11 件，已逐行核对。未改检测口径和判同规则。完成 142 项，未结 64 项。

**第六十八批，2026-12-17。** [品牌词范围与判罚来源](operations-same-account-handoff.md#ops-brand-proof)更新 163～165、172、173。5 件商品有 12 张品牌来源工单。原版云样本、判同阈值及提取规则仍待核。完成 142 项，未结 64 项。

**R15 解压副本，2026-12-17。** [两组 15 小时复验](operations-same-account-handoff.md#ops-r15-timed)补充 09、10、40、41、43、128、129。未覆盖实体机或 R15 商品 20 小时更新。仍为 142 项完成、64 项未结。

**第六十七批，2026-12-17。** [按店名查违规](operations-same-account-handoff.md#ops-violation-shop-search)复核 93、115、117、126。六个页面各自跳转另外五页，保留本页按店筛选。完成 142 项，未结 64 项。93 原站导出和 117 地区字段用途待核。

**R21 本机更新，2026-12-17。** [使用和复验](operations-same-account-handoff.md#ops-r21-local)。构建点 76d1f89 包含第六十三至六十五批。206 项完成 142、未结 64。R8 起的 104 项中，40 项完成、53 项进展有变化、11 项记录未变。三张模拟店 CSV 已验，原版列和范围另核。

**第六十六批，2026-12-17。** [违规详情与申诉原值](operations-same-account-handoff.md#ops-violation-advice)对应 50、72、88、125、126，关联 73、93、172。两站同号工单已验，原版补查清单与更多代码组合仍待核。125 保留部分实现。完成 142，未结 64。

**第六十五批，2026-12-17。** [资金排序和店铺识别](operations-same-account-handoff.md#ops-finance-order)对应 112、136、137、140、141、152。实测排序不会清除另一张表的选择，分别恢复默认顺序。店铺标记的线上权限、本人冻结时间与极光导出文件仍待核。

**第六十四批，2026-12-17。** [模拟店星轨样表](operations-same-account-handoff.md#ops-sample-sheets)对应 93、142、153。用户许可范围为本机预设模拟店。样表验证当前页以外的匹配数据、币种和排序，不能作为极光导出内容的证据。

**第六十三批，2026-12-17。** [页码跳转](operations-same-account-handoff.md#ops-list-numbers)复核 93、113、142、153、162。公开演示核到 42 条违规和 208 件商品的翻页、页长、焦点与省略规则。原文件范围另核。

**R20 本机更新，2026-12-17。** [整包与验收](operations-same-account-handoff.md#ops-r20-local)。进度页现在有 16 个区间。自 R8 的 104 个未结项中，40 个已完成，53 个有状态或记录变化，11 个记录未变。与 R19 相比仅更新 36、37、83、86 的核对结果。完成 142，未结 64。

**第六十二批，2026-12-17。** [首次登录和授权](operations-same-account-handoff.md#ops-login-access)复核 36、37、83、86。浏览器等待授权时服务未收到登录请求。模拟迟到答复未覆盖账号，未替代正式安装及原站退出联动验证。

**R19 本机更新，2026-12-17。** [构建和验收](operations-same-account-handoff.md#ops-r19-local)。与 R18 相比，197 补核本机创建和取消的结果。完成 142，未结 64。15 个对照区间可在随包进度页查阅。

**本机复查，2026-12-17。** [同一模拟账号](operations-same-account-handoff.md#ops-preview-pair)交叉核对 45、83、87、89、90。按网站备注和实际店名核对同一站点。实体机与原站结果仍待核实，计数不变。

**第六十一批，2026-12-17。** [197 模拟排期失联](operations-same-account-handoff.md#ops-time-receipts)。核对后拒绝相同编号的迟到请求。实际平台执行结果待核。完成 142 项，未结 64 项。

**R18 本机更新，2026-12-17。** [整包、验证和复现](operations-same-account-handoff.md#ops-r18-local)。完成 142 项，未结 64 项，含部分实现 38、待验证 12、缺少依据 13、尚未实现 1。自 R8 的 104 项中，40 项完成、52 项进度更新、12 项记录未变。与 R17 相比，79 和 89 改为部分实现，完成数未变。

**2026-12-17 · 逐项核验。** [64 项查看本机能复查什么](#verification)。按主要待核内容分七类，原站账号 14 项、数据来源 12 项、服务规则 12 项、实体机联测 11 项、平台授权 10 项、导出原件 4 项、安装地址 1 项。只表示主要缺口，不改变原表验收状态。

**第六十批，2026-12-17。** [204 外部 AI 只读查询](operations-same-account-handoff.md#ops-read-todo)。按公开接入指南补大盘待办和分项时间，复核临期、补缴排序、模拟授权和限流。真实返回字段、签发和撤销时点另核。完成 142 项，未结 64 项。

**第五十九批，2026-12-17。** [115、137、138、141、151、152、154 资金页按店直达](operations-same-account-handoff.md#ops-funds-shop-links)。公开演示已核英国搁置店的提取状态及 11 笔回款。本人取价时点、冻结来源以及历史修正规则尚未核实。完成 142 项，未结 64 项。

**第五十八批，2026-12-17。** [75、76、89、123、124 评价统计与展示](operations-same-account-handoff.md#ops-review-replies)。89 由缺少依据改为部分实现。完成 142 项，未结 64 项含部分实现 38、待验证 12、缺少依据 13、尚未实现 1。

**第五十七批，2026-12-17。** [156～158 商品分页](operations-same-account-handoff.md#ops-silent-pages)。原包条件已在两家模拟店用实际计时复验。156 仍为部分实现。完成 142 项，余 64 项。

**第五十六批，2026-12-17。** [79、87、121 店铺管理](operations-same-account-handoff.md#ops-shelf-indicators)。79 从缺少依据改为部分实现。完成 142 项，未结 64 项含部分实现 37、待验证 12、缺少依据 14、尚未实现 1。

**R17 本机更新，2026-12-17。** [构建、复现和验证](operations-same-account-handoff.md#ops-r17-local)。206 项中完成 142、部分实现 36、待验证 12、缺少依据 15、尚未实现 1。自 R8 的 104 项中，已完成 40 项，另有 50 项取得新进展，14 项记录未变。R16 至 R17 期间未新增整项完成。

**第五十五批，2026-12-17。** [93、142、153 申诉期限和导出](operations-same-account-handoff.md#ops-csv-scope)。已核三个网页下载条件，未从原站请求文件。93 由缺少依据转为部分实现。完成 142 项，未结 64 项含部分实现 36、待验证 12、缺少依据 15、尚未实现 1。

**第五十四批，2026-12-17。** [194、197、201～203 发布确认与记录](operations-same-account-handoff.md#ops-publishing-receipts)。本机可查回直发、草稿与删除结果。203 转为部分实现。完成 142 项，余 64 项含部分实现 35、待验证 12、缺少依据 16、尚未实现 1。

**第五十三批，2026-12-17。** [182、184、191、193 广告修改记录](operations-same-account-handoff.md#ops-ad-receipt-history)。已验模拟手动调整前后值、原编号回查、规则展示记录 30 天上限。193 转为部分实现。累计 142 项完成，余 64 项含 34 项部分实现、12 项待验证、17 项缺少依据、1 项尚未实现。

**第五十二批，2026-12-17。** [173、174 品牌词显示范围](operations-same-account-handoff.md#ops-brand-scope)。复核 30 行、全局及分国覆盖、手工词次数空值与 12 行多国提示。173 的线上提取仍待核。累计完成 142 项，剩 64 项。

**第五十一批，2026-12-17。** [169～171 词库预览与状态](operations-same-account-handoff.md#ops-keyword-import-preview)。已验七种分隔符、引号、两种文件编码、前 50 条预览和已知失败明细。个人词与全局词分开，外部审核及撤销待核。累计完成 142 项，余 64 项。

**第五十批，2026-12-17。** [133、140 退款读取与明细](operations-same-account-handoff.md#ops-refund-order-keys)。原包与星轨同样本复核六种编号选择，受理有明确用途的订单字段。133 保留其他原始字段及留存待核。累计 142 项完成，余 64 项。

**本机 R16，2026-12-17。** [测试包及升级验证](operations-same-account-handoff.md#ops-r16-local)基于 `568a00b`，142 项完成、64 项未结。与 R8 比，新增完成 40 项，另有 10 项状态变化、37 项记录更新，17 项记录不变。封包本身不增加完成数。

**第四十九批，2026-12-17。** [店铺最近同步与排序](operations-same-account-handoff.md#ops-shop-sync-times)。92、112、118、122 核对官网演示和本机模拟。七店三项时间、八种排序、跨页及两类提醒已验。92 部分实现，实际账号仍待核。累计完成 142 项，另有 33 项部分实现、12 项待验证、18 项缺少依据和 1 项尚未实现。

**第四十八批，2026-12-17。** [违规和评价分批](operations-same-account-handoff.md#ops-health-batch)已验 61、65、73、75、94 的本机配对。第 75 项改为部分实现。累计 142 项完成，64 项未结，其中 32 项部分实现、12 项待验证、19 项缺少依据、1 项尚未实现。

**第四十七批，2026-12-17。** [近 30 天普通差评率](operations-same-account-handoff.md#ops-window-rates)。核对原包计数和官网公开演示计算方式。68、77、104、123 通过本机模拟。完整记录可给出普通率，缺失或失败时保留明细。累计 142 项完成、64 项未结。

**第四十六批，2026-12-17。** [资金页核对](operations-same-account-handoff.md#ops-money-rates)。135、149～151 按公开演示的网页范围完成。已验有汇率的部分合计、全缺、月度回款、排序和三种补缴条件。完成 138 项，剩 68 项。实际取价与私服留存仍待 154 核对。

**第四十五批，2026-12-17。** [开发期自然计时和 R15 配套复验](operations-same-account-handoff.md#ops-natural-time)。11 项补充执行记录，含同机健康 15 小时、商品 20 小时增量、公开保证金跨日和旧版回执保护。保留 134 项完成、72 项未结。

**本机 R15，2026-12-17。** [第 42～44 批和离线对照页](operations-same-account-handoff.md#ops-r15-local)基于 `333253a`，完成 134，剩 72。[解压件与九版更新](ui-acceptance-checklist.md#ops-r15-local)均用本机临时副本验证。

**逐版复算，2026-12-17。** [离线进度页](operations-same-account-handoff.md#ops-progress-audit)核对了 10 个版本、11 个对比区间。R8 的 104 项未结至 `a5f774b` 分为新完成 32、转为部分实现 8、状态不变但进度记录更新 35、记录未变 29。复验、打包与文档不重复计数。

**第四十四批，2026-12-17。** [166 旧任务和 159、167 的区别](operations-same-account-handoff.md#ops-check-recovery)。同一编号查询一次。隔离样本 6 件中 3 件仍待确认，旧记录保留。真实检测和模型未接。完成 134，剩 72。

**第四十三批，2026-12-17。** [45、79、80、83、90、94](operations-same-account-handoff.md#ops-ignore-verification)复验混选、超时和过期写入，未增加整项。完成 134 项，剩 72 项。

**第四十二批，2026-12-17。** [166～168](operations-same-account-handoff.md#ops-infringement-scope)复验单次检测的筛选、回执和跨站提示。真实模型和判同依据仍缺。未增加整项，完成 134 项，剩 72 项。

**本机 R14，2026-12-17。** [第 40、41 批测试包](operations-same-account-handoff.md#ops-r14-local)和[解压验收](ui-acceptance-checklist.md#ops-r14-local)。177、178 按本机范围完成，179 仍部分实现，未接真实榜单、1688 或付费导出。完成 134，剩 72。

**第四十一批，2026-12-17。** [179、181](operations-same-account-handoff.md#ops-selection-sources)核对了官网公开四图及本机报价明细。真实图搜、费用和异常价算法仍无依据。本批未新增整项，已完成 134，剩 72。

**第四十批，2026-12-17。** [177、178](operations-same-account-handoff.md#ops-selection-list)按本机给定样本范围完成，累计 134，剩 72。未接真实来源、八站类目、线上收藏和导出，见 175、176、179、181。

**本机 R13，2026-12-17。** [第 36～39 批测试包](operations-same-account-handoff.md#ops-r13-local)和[解压验收](ui-acceptance-checklist.md#ops-r13-local)。195 选片按本机范围完成，73、182、194 保持部分实现。完成 132，剩 74。未部署，也未接真实授权。

**第三十九批，2026-12-17。** [第 195 项](operations-same-account-handoff.md#ops-video-sources)按本机三种来源选片与预览完成，关联 196、199、203。完成 132，剩 74。未接云端素材与真实投递。

**第三十八批，2026-12-17。** [第 182 项及关联项](operations-same-account-handoff.md#ops-ad-connections)已验模拟广告账户连接、单户断开与重连。完成 131，剩 75。第 80 项正式解绑尚未实现。

**第三十七批，2026-12-17。** [第 194 项及发布关联项](operations-same-account-handoff.md#ops-publisher-connections)已验模拟账号的连接、重连、断开与历史保护。完成 131，剩 75，其中 2 项尚未实现。

**第三十六批，2026-12-17。** [第 73、125、163、172 项](operations-same-account-handoff.md#ops-penalty-flow)用给定清单补回处罚时的商品标题，区分同商品的多个工单。73 从尚未实现转入部分实现。合计完成 131 项，剩 75 项，其中 3 项尚未实现。

**本机 R12，2026-12-16。** 按 `ab4ceb3` 制作[更新包](operations-same-account-handoff.md#ops-r12-local)，含第 33～35 批。116 与 124 已完成，204 仍为部分实现。合计 131，余 75。[三个入口和六版升级验收](ui-acceptance-checklist.md#ops-r12-local)。

**第三十五批，2026-12-16。** [第 204 项](operations-same-account-handoff.md#ops-read-tools)按[公开参数](https://vi.91jiguang.com/api/v1/openapi.json)接通八项[本机模拟查询](operations-read-sample.md)，真实响应与授权仍待核。合计 131 项，剩 75 项，尚未实现 4 项。

**第三十四批，2026-12-16。** [网页评价详情](operations-same-account-handoff.md#ops-rating-rows)完成[第 124 项](ui-acceptance-checklist.md#ops-rating-rows)，共 131 项，剩 75 项。确认单行商责率优先、窗口计数与原始总数分开。个人账号的普通差评率、待办边界与上传范围仍待核。

**第三十三批，2026-12-16。** [站点备注、头像与复制](operations-same-account-handoff.md#ops-shop-remarks)通过[网页验收](ui-acceptance-checklist.md#ops-shop-remarks)。116 按网页范围新增，累计 130 项，余 76 项。真实商家头像采集未核。

**本机 R11，2026-12-16 22:43。** [更新包](operations-same-account-handoff.md#ops-r11-local)以 `072320d` 为准，[独立解压件和五版升级](ui-acceptance-checklist.md#ops-r11-local)均通过。R10 后新增完成 183～189、191、192、202 共 10 项，合计 129，余 77 项。仅验证本机模拟范围。

**第三十二批，2026-12-16。** [本机试运行与新手模板](operations-same-account-handoff.md#ops-rules)通过[验收](ui-acceptance-checklist.md#ops-rules)。新增 191、192，累计 129 项，余 77 项。190 仅配置和预览，原站真实授权、规则执行与回执继续待核。

**第三十一批，2026-12-16。** [白号视频挂车与转广告](operations-same-account-handoff.md#ops-white-video)通过[本机验收](ui-acceptance-checklist.md#ops-white-video)，202 完成，累计 127 项，剩 79 项。203 保留缺证状态。

**第三十批，2026-12-16。** [新建计划与素材](operations-same-account-handoff.md#ops-ad-create)的[本机验收](ui-acceptance-checklist.md#ops-ad-create)完成 187～189，累计 126 项，剩 80 项。真实连接和平台执行仍未核实。

**第二十九批，2026-12-16。** 第 185 项的关系、切换和权限判断按本机模拟验收完成。累计 123 项，剩 83 项。见[实现范围](operations-same-account-handoff.md#ops-ads-bc)及[验收](ui-acceptance-checklist.md#ops-ads-bc)。

**第二十八批，2026-12-16。** 184 通过本机模拟回执验收，累计 122 项，剩 84 项。见[跨页调整和结果核对](operations-same-account-handoff.md#ops-ad-batch)、[双窗口测试](ui-acceptance-checklist.md#ops-ad-batch)。193 保留原站待证。

**第二十七批，2026-12-16。** 新增完成 183 和 186，累计 121 项，剩 85 项。见[本机模拟范围](operations-same-account-handoff.md#ops-ads-summary)和[图表及明细验收](ui-acceptance-checklist.md#ops-ads-summary)。广告户授权仍在 182，未连接真实投放。

**本机 R10，2026-12-16 20:34。** [交付和安装](operations-same-account-handoff.md#ops-r10-local)及[配套验收](ui-acceptance-checklist.md#ops-r10-local)。R9 后完成 198、199、201，累计 119 项。余 87 项含 12 项待验证、38 项部分实现、15 项尚未实现、22 项缺少依据。排期、封面和音乐仅限本机模拟，未计为真实接通。

**第二十六批，2026-12-16。** 200 转为部分实现，累计 119 项，剩 87 项，其中 15 项尚未实现。[音乐专项](ui-acceptance-checklist.md#ops-posting-music)仅用本机合成音，未验证真实授权、榜单和成片。

**第二十五批，2026-12-16。** 197 转为部分实现，203 保留待核。累计 119 项，剩 87 项，其中 16 项尚未实现。已验[本机排期与取消](ui-acceptance-checklist.md#ops-posting-time)，未接入真实发布。

**第二十四批，2026-12-16。** 201 按[本机模拟验收](ui-acceptance-checklist.md#ops-video-data)完成。单账号 11 条、全部账号 43 条，两份导出都与网页逐行核对。累计 119 项，剩 87 项。真实账号仍待 194。

**第二十三批，2026-12-16。** 第 199 项按[本机预览验收](ui-acceptance-checklist.md#ops-video-preview)完成。[195 和 196](operations-same-account-handoff.md#ops-video-preview)改为部分实现，累计完成 118 项，剩 88 项。

**第二十二批，2026-12-16。** 第 198 项按[模拟验收](ui-acceptance-checklist.md#ops-publish-groups)完成，见[发布账号分组](operations-same-account-handoff.md#ops-publish-groups)。194 的连接与撤销、203 的真实回执仍待核。合计 117 项，剩 89 项。

**第二十一批，2026-12-16。** [人工标记及撤销](operations-same-account-handoff.md#ops-deposit-marker)通过[模拟双窗口验证](ui-acceptance-checklist.md#ops-deposit-marker)。原站权限和冲突处理尚未确认。141 仍为部分实现，合计 116 项，剩 90 项。

**第二十批，2026-12-16。** 已验[搁置店的统计范围、按店历史及两种同步提醒](operations-same-account-handoff.md#ops-shelved-stats)和[同机模拟](ui-acceptance-checklist.md#ops-shelved-stats)。原站其他同步行为、恢复时点和本人完整状态仍见 79、92。累计 116 项，剩 90 项。

**本机 R9，2026-12-16 18:24。** [交付及安装](operations-same-account-handoff.md#ops-r9-local)和[配套验收](ui-acceptance-checklist.md#ops-r9-local)。从 R8 的 102 项到 R9 的 116 项，共新增 14 项，分别为 69～72、100、102、103、107、108、120、122、126、140、148。剩余 90 项包括 12 项待验证、34 项部分实现、22 项尚未实现、22 项缺少依据。

**第十九批，2026-12-16。** 完成 103，累计 116 项，剩 90 项。已核[首页和保证金页的封店金额、补缴条件、提取状态](operations-same-account-handoff.md#ops-deposit-fields)及[模拟验收](ui-acceptance-checklist.md#ops-deposit-fields)。133 的其他标识、137 的本人冻结时间仍待核对。

**第十八批，2026-12-16。** 新增完成 107、108、126。已核[五类违规和十一类处罚](operations-same-account-handoff.md#ops-violation-groups)，核对七站 127 种组合的图表与列表。见[模拟验收](ui-acceptance-checklist.md#ops-violation-groups)。当批完成 115 项，剩 91 项。

**第十七批，2026-12-16。** 本批完成 70、71、100、102、120、122。[健康和经营标签依据](operations-same-account-handoff.md#ops-health-flags)及[验收记录](ui-acceptance-checklist.md#ops-health-flags)已更新。当批完成 112 项，剩 94 项。第 121 项缺本人账号 ACCU 字段，继续按部分实现计。

**2026-12-16 · 第十六批**　[完成 69、72、140、148](operations-phase1-progress.md#review-public-status)。七站申诉映射、普通差评率默认排序、保证金抽屉和月回款已验，合计 106 / 206。参看[未完成编号](#remaining)、[原始依据](operations-same-account-handoff.md#ops-public-status)和[验收](ui-acceptance-checklist.md#ops-public-status)。

**2026-12-16 CSV 复核**　[一期 93](operations-phase1-progress.md#review-csv-scope)及 142、153 已验证三页的两种演示提示。实际表格列名、跨页、金额格式与权限未核实，仍不生成文件。见[交接](operations-same-account-handoff.md#ops-csv-scope)和[验收](ui-acceptance-checklist.md#ops-csv-scope)。

**2026-12-16 R8 交付**　基于 `a08d080`。见[实际变化及具体缺口](#r8-progress)、[本机使用说明](operations-same-account-handoff.md#ops-r8-local)与[解压验收](ui-acceptance-checklist.md#ops-r8-local)。R7 到 R8 期间没有新增整项完成。

**2026-12-16 三页概览**　[一期 68、77、89](operations-phase1-progress.md#review-health-display)与[增补 104、122～123、126](operations-inventory-items.md)已复验店铺、健康和违规页的四、六、四张概览卡。演示数据与账号统计分开，保留未知比率和待核状态。见[交接](operations-same-account-handoff.md#ops-health-display)和[验收](ui-acceptance-checklist.md#ops-health-display)。

**2026-12-16 资金页面复验**　[135～141、149～150](operations-inventory-items.md)核过四卡、八币种、八家店十一笔流水和一笔退款。演示店七个标记入口，已提取的英国店无入口。保存、撤销、汇率、提取状态码和导出仍待核。见[交接](operations-same-account-handoff.md#ops-deposit-day)与[验收](ui-acceptance-checklist.md#ops-deposit-day)。

**2026-12-16 安装引导**　[第十三批](operations-phase1-progress.md#review-install)复核 86、98。访客演示与空账号可打开已配置的独立安装页，缺省仍停用。星轨正式地址待验。见[交接](operations-same-account-handoff.md#ops-first-install)与[验收](ui-acceptance-checklist.md#ops-first-install)。

**2026-12-16 资金演示复查**　136、138、148 已验封店和搁置对两张表的不同影响。仅完整演示的美元冻结合计显示 90，可查看明细合计 120。两次演示的上月回款差额与英国单笔一致。见[逐项说明](operations-inventory-items.md)、[交接](operations-same-account-handoff.md#ops-freeze-view)和[验收](ui-acceptance-checklist.md#ops-freeze-view)。账户计价与付款状态仍待核。

**2026-12-16 商品预检**　155、156、158 已区分原包设置、账号授权、完整缓存和预检时间。独立模拟服务按实际 60 秒验收一次，辅助边界用离线时钟。见[交接](operations-same-account-handoff.md#ops-product-preflight)与[验收](ui-acceptance-checklist.md#ops-product-preflight)。156 仍为部分实现，未启用商家页的自动读取。

**2026-12-16 同机并发及自然计时**　[第十二批](operations-phase1-progress.md#review-five)复核 03、09、43、45、87 和增补 128、129、132、143、159。五份配置独立，健康开关、风险缓存和限流分别计时。见[交接](operations-same-account-handoff.md#ops-paired-checks)和[验收](ui-acceptance-checklist.md#ops-paired-checks)。未用同机结果替代实体机验证。

**2026-12-16 资金分项与 R7**　模拟两店验证 103、129、132、133、140、146、149、152。新余额和旧明细可同时存在。未取得摘要时仍显示已读回款。见[交接和使用说明](operations-same-account-handoff.md#ops-money-partial)与[解压验收](ui-acceptance-checklist.md#ops-money-partial)。下方[未完成事项索引](#remaining)按证据需要列出各项，保留原编号与分类。

**2026-12-16 单次检测结果**　已复核 166～168 的回执、标题作废和跨店同款提示。原包只作单次任务及缓存依据，网站后续公告单列。见[交接](operations-same-account-handoff.md#ops-check-receipts)和[验收](ui-acceptance-checklist.md#ops-check-receipts)。实时识别未接，分类不变。

**2026-12-16 商品页风险徽标**　已复核 155、159、160 的同账号设置、同号商品跨站、停用与模拟撤权，见[交接](operations-same-account-handoff.md#ops-badge-clock)和[验收](ui-acceptance-checklist.md#ops-badge-clock)。星轨只显示已有检测证据。原版授权加载模式、实时检测源继续单列。

**2026-12-16 违规筛选和截止**　已验 108、125、126 与[一期第十一批](operations-phase1-progress.md#review-violations)。保留两档待办的截止排序，列表只勾临期保持违规时间顺序。42 行演示区分处罚标签和原文，见[交接](operations-same-account-handoff.md#ops-violation-list)与[验收](ui-acceptance-checklist.md#ops-violation-list)。跨站代码、补查和 CSV 仍待核。

**2026-12-16 侵权商品和判罚**　复核 125、161～163、165、172～174。按店切换统计和列表，商品可查同站历次判罚，品牌词可追溯来源。7 件商品共对应 9 张工单。见[交接](operations-same-account-handoff.md#ops-risk-view)及[验收](ui-acceptance-checklist.md#ops-risk-view)。未把演示命中、品牌提取或平台判罚当成真实服务能力。

**2026-12-16 健康和评价**　复核 123、124 和[一期第十批](operations-phase1-progress.md#review-photos)。按筛选切店，详情取最近五条，全部记录另查，评价图可放大后原位返回。见[交接](operations-same-account-handoff.md#ops-health-detail)与[验收](ui-acceptance-checklist.md#ops-health-detail)。共享字段与进度分类不变。

**2026-12-16 资金页**　复核 135～138、140、147～154。按店查看在途四项及摘要原时间。演示 8 店、8 币种、85 笔回款，详见[交接](operations-same-account-handoff.md#ops-money-view)和[验收](ui-acceptance-checklist.md#ops-money-view)。WD 逐店冻结与币种汇总差 30 美元，真实算法待证。更新 Excel 及逐项说明，未改变完成分类。

**2026-12-16 选店和统计**　已复核 100、102、103、105、107、108、110、113～116、118～123、126。原站演示的全店汇总、筛选结果和演示行分别核实，见[交接](operations-same-account-handoff.md#ops-shop-scope)和[验收](ui-acceptance-checklist.md#ops-shop-scope)。已同步 206 项 Excel。演示数字只校准样本，原包字段和账号规则各自留证。

**2026-12-16 读取中断**　128、158 已核对商品到期时找回旧回执、分批中断和人工验证叠加上报失败。见[交接](operations-same-account-handoff.md#ops-sync-receipts)和[隔离验收](ui-acceptance-checklist.md#ops-sync-receipts)。仅修复本机星轨插件，原分类不变。

**2026-12-16 选品**　176、178 已补泰国三级选择、父子勾选、同名区分和开启白牌时的涨量降序指示。见[开发交接](operations-same-account-handoff.md#ops-selection-tree)和[本机验收](ui-acceptance-checklist.md#ops-selection-tree)。不消耗原站查询或导出额度。

**2026-12-16 判罚商品**　125、163、172 已核对违规详情和商品的双向查看，支持多件与未做整店同步的已知记录。见[开发交接](operations-same-account-handoff.md#ops-penalty-link)和[本机验收](ui-acceptance-checklist.md#ops-penalty-link)。原服务待补清单未知，保留一期 73 和三项的原分类。

**2026-12-16 配套复验**　[第九批](operations-phase1-progress.md#review-paired)在两个独立本机扩展配置和无插件浏览器复验一期 13 项。另完成 113 长表滚动，复核 87 统计、商品、保证金、在途资金及个人词库的跨站点数据。见[配套交接](operations-same-account-handoff.md#ops-paired-local)和[本机验收](ui-acceptance-checklist.md#ops-paired-local)。选品滚动只验布局，云榜和实际翻页仍见 175～181。

**资金复核**　2026-12-15 在已有依据下修正同币排序、逐月覆盖、保证金历史流水与店铺筛选。详见[交接](operations-same-account-handoff.md#ops-funds-review)和[隔离验收](ui-acceptance-checklist.md#ops-funds-review)。此次没有新增第三方权限或原版凭据，进度分类不变。

星轨开发版已按官网区分访客 13 个、登录后 15 个站内入口，两种菜单都保留独立货盘外链。访客可查看 10 页演示或介绍。登录后可以填写截流选品条件，查看广告、规则、发布和商务中心的未连接提示。云榜查询、真实授权、执行、导出及角色权限仍待核实。**206 是可独立检查的事项数，含保护措施、证据问题和官网后续变化，不能当成极光功能数或开发工时比例。**

| 范围 | 已完成 | 待验证 | 部分实现 | 尚未实现 | 缺少原版依据 | 合计 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 一期 01～95 | 72 | 6 | 7 | 0 | 10 | 95 |
| 增补 96～206 | 75 | 1 | 32 | 0 | 3 | 111 |
| 全部 | 147 | 7 | 39 | 0 | 13 | 206 |

- 一期沿用原验收条件。第 91 项覆盖五页直达及一期菜单，第 95 项仍需按角色补证。第 73 项已支持自备清单，第 80 项普通服务可解绑和重绑。个人使用另见[自用 52 项](operations-personal.md)。
- 增补的主要依据为原包 24 项、截至网站 2.6 的公告 17 项、当前演示 46 项、后续官网 19 项、待证 5 项。按主要依据单列一次。已知入口而未见完整流程的，逐行写明可验证范围。部分实现指其中一段可用，尚未实现按目标流程判断，已有基础字段、外链或本地工具会单独注明。
- 插件 v3.3.2 与网站 v2.6 均发布于 12 月 7 日。官网另有 v2.7～3.5 的更新，截至本次所见最新一条为 12 月 13 日。当前演示只说明当日页面，不能倒推 12 月 7 日的版式。后续项先列差异，未擅自列为 v3.3.2 必做。

<a id="r8-progress"></a>

## 206 项从建表到 R8 的变化

按北京时间和各次本地 Git 提交回看两个逐项表。每个编号只计算一次。这里保留交付时的历史，下方另有[按模块列出的待办](#remaining)。

| 时间和版本 | 已完成 | 未完成 | 这次新增完成 | 对应原编号 |
| --- | ---: | ---: | ---: | --- |
| 12 月 15 日 17:22　`6f58241` | 49 | 157 | 初始盘点 | 一期原有 49 项 |
| 17:53　`d0e46e8` | 52 | 154 | 3 | 118、119、127 的商品总数、SPS 和首屏绑定校验 |
| 18:30　`b2f8e21` | 65 | 141 | 13 | 130～132、134、136、138～139、143～147、152 的保证金和在途 |
| 18:54　`ed4371f` | 75 | 131 | 10 | 96、97、99、101、106、109～112、114 的大盘、导航、图表、排序和选店 |
| 19:47　`6903602` | 87 | 119 | 12 | 105、115、155、157～158、160～162、165、171、174、180 的商品风控与跨页入口 |
| 22:31　`c0f5747` | 88 | 118 | 1 | 98 访客演示 |
| 12 月 16 日 09:34　`59ff74c` | 102 | 104 | 14 | 38～39、47～57 的配套复验和 113 长表滚动 |
| 14:23　R7 `b36d8e9` | 102 | 104 | 0 | 补齐八站资金明细、看图、工单反查、违规筛选、同步与回执异常处理 |
| 16:16　R8 `a08d080` | 102 | 104 | 0 | 商品预检、首用引导、冻结时间和合计、健康页分组差评率及三页概览 |

相对建表时，新完成的 53 项来自原来尚未实现的 29 项、部分实现的 11 项和待验证的 13 项。原有 84 项尚未实现中，另有 30 项进入部分实现、3 项进入待验证，仍有 22 项尚未实现。另有 1 项由缺依据进入部分实现。

从 09:34 到 R8，104 条未完成记录中有 52 条更新了执行进度，其中 33 条部分实现、9 条待验证、9 条缺依据、1 条尚未实现。R7 到 R8 单独比较为 26 条更新，两段时间重叠。更新过说明、复验过已有能力或核实了演示页面，均不自动改变状态。后续按新增完成编号、已做但仍缺什么、受限于什么证据分别记录。

### 12 月 16 日这 6 小时 42 分做了哪些工作

从 `59ff74c` 之后到 `a08d080` 共 19 次提交。按提交类型归类，增加功能 7 次、修正 9 次、测试 1 次、文档 2 次。下表时间为北京时间的提交时刻，不能据此拆算各功能耗时。两段分别修改 39 和 26 条未结记录，去掉[重合的 13 项](operations-same-account-handoff.md#ops-progress-audit)后是 52 项。两次打包使用的源码均为完成 102、剩余 104。

| 提交时间 | 具体变化 | 当时还缺什么 | 本地提交号 |
| --- | --- | --- | --- |
| 09:56、10:25、10:44 | 按站点补查判罚商品，补泰国类目和涨量排序。到期读取先核对商品旧回执，遇平台验证中止 | 线上判罚清单、其余站点类目和授权读取 | `d79c9aa`、`555ea43`、`2425ba1` |
| 11:38、12:07、12:22 | 店铺筛选、七店大盘、八站在途原币明细、评价看图与完整列表 | 真实取价及换算、本人评价范围 | `22bc87e`、`b52f785`、`cefe526` |
| 12:59、13:22、13:43 | 模拟 7 件商品关联 9 张工单。按违规条件和期限筛选，跨窗口清理旧风险提示 | 真实判罚清单、原站检测来源 | `175a595`、`484c312`、`dede604` |
| 13:57、14:08、14:23 | 同机五配置、两类资金限流，核对检测结果归属及读取失败后的余额、结算和回款 | 实体跨机、真实检测与资金历史 | `6ff913a`、`7407eda`、`b36d8e9` |
| 14:36、14:49、15:00 | 记录 R7、失败重试和健康开关的验收。商品预检让位于手动读取和未确认任务 | 授权自动读取、实体机自然计时 | `f0d6a02`、`014f396`、`dd0bb84` |
| 15:13、15:29、15:58、16:16 | 冻结合计和跨月回款、首次安装引导、刷新时保留保证金事件时间。区分健康页汇总和店铺行的差评率 | 本人首次冻结、正式安装地址、普通差评率分母 | `ebb7c32`、`f2ea881`、`2318c4a`、`a08d080` |

复查提交可运行 `git log --reverse --oneline 59ff74c..a08d080`。逐项复查可在离线对照页选「12 月 16 日 09:34 至 R8」，再选「进度说明更新」。

### R8 之后的源码变化

| 批次 | 完成 | 剩余 | 本批新增完成 | 核验依据 |
| --- | ---: | ---: | ---: | --- |
| [第十五批](operations-phase1-progress.md#review-csv-scope) | 102 | 104 | 0 | 已区分演示状态下的两种导出引导，未核实实际 CSV。 |
| [第十六批](operations-phase1-progress.md#review-public-status) | 106 | 100 | 4 | 69 普通率排序、72 申诉码、140 资金抽屉和 148 月回款。 |
| [第十七批](operations-phase1-progress.md#review-health-flags) | 112 | 94 | 6 | 70 待处理、71 风险、100 五行待办、102 盘面、120 成长和限单、122 店铺管理。 |
| [第十八批](operations-phase1-progress.md#review-groups) | 115 | 91 | 3 | 107 违规大类、108 处罚分布、126 工单标签与截止展示。 |
| [第十九批](operations-phase1-progress.md#review-deposit-fields) | 116 | 90 | 1 | 103 首页资金表。同步更正余额、待缴、冻结和提取判定，补退款金额读取。 |
| [第二十批](operations-phase1-progress.md#review-shelved-stats) | 116 | 90 | 0 | 已修搁置店统计，补两种同步提醒。79、92 的原站账号证据仍不全。 |
| [第二十一批](operations-phase1-progress.md#review-deposit-marker) | 116 | 90 | 0 | 141 本机模拟可标记及撤销。原站权限、冲突和后续自动提取顺序未核。 |
| [第二十二批](operations-phase1-progress.md#review-publish-groups) | 117 | 89 | 1 | 198 按原定模拟用例验证分组与选账号。194 的真实授权仍未接。 |
| [第二十三批](operations-phase1-progress.md#review-video-preview) | 118 | 88 | 1 | 199 已验标题、话题和三种封面。195、196 只验证了本机文件与模拟传输。 |
| [第二十四批](operations-phase1-progress.md#review-video-data) | 119 | 87 | 1 | 201 已在本机核过视频统计与带图导出。正式账号授权归 194。 |
| [第二十五批](operations-phase1-progress.md#review-posting-time) | 119 | 87 | 0 | 197 部分实现，203 仍待原始回执。模拟排期不对外发布。 |
| [第二十六批](operations-phase1-progress.md#review-posting-music) | 119 | 87 | 0 | 200 部分实现。只用本机合成音测试试听和音量，未接真实曲库。 |
| [第二十七批](operations-phase1-progress.md#review-ads-summary) | 121 | 85 | 2 | 183、186 的多店计划、概览及每日走势与明细通过本机模拟验收。 |
| [第二十八批](operations-phase1-progress.md#review-ad-batch) | 122 | 84 | 1 | 184 本机已验批量开关、预算和 ROI 调整。193 平台回执仍待核。 |
| [第二十九批](operations-phase1-progress.md#review-ads-bc) | 123 | 83 | 1 | 185 商务中心的关系、切换和可挂车判断已在本机模拟验证。 |
| [第三十批](operations-phase1-progress.md#review-ad-create) | 126 | 80 | 3 | 187～189 本机模拟建计划、修改、视频选择与授权、素材移除加回。 |
| [第三十一批](operations-phase1-progress.md#review-white-video) | 127 | 79 | 1 | 202 本机验已发视频转新建计划与挂商品。203 保留未核。 |
| [第三十二批](operations-phase1-progress.md#review-rules) | 129 | 77 | 2 | 191、192 本机试跑日志、新手模板和生成器。190 部分，193 缺据。 |
| [第三十三批](operations-phase1-progress.md#review-shop-remarks) | 130 | 76 | 1 | 116 网页按站点备注、头像显示、回退和复制。真实采集来源另核。 |
| [第三十四批](operations-phase1-progress.md#review-rating-rows) | 131 | 75 | 1 | 124 商品优先、看图及独立翻页。补本人去重计数和单行展示，普通率另核。 |
| [第三十五批](operations-phase1-progress.md#review-read-tools) | 131 | 75 | 0 | 204 增加八项本机只读查询，已验站点隔离与模拟撤销，真实授权待核。 |
| [第三十六批](operations-phase1-progress.md#review-penalty-flow) | 131 | 75 | 0 | 73 转为部分实现。给定模拟清单后补回被罚商品，核对 125、163、172。真实清单来源待核。 |
| [第三十七批](operations-phase1-progress.md#review-publisher-connections) | 131 | 75 | 0 | 194 转为部分实现。本机验证断开、重连与资料清理。未连接真实 TikTok 账号。 |
| [第三十八批](operations-phase1-progress.md#review-ad-connections) | 131 | 75 | 0 | 182 转为部分实现。已验模拟账户的选择、断开和重连，未接真实广告账户。 |
| [第三十九批](operations-phase1-progress.md#review-video-sources) | 132 | 74 | 1 | 195 本机三种来源选片和预览。真实上传、云端资产及发布未接入。 |
| [第四十批](operations-phase1-progress.md#review-selection-list) | 134 | 72 | 2 | 177、178 本机选品翻页、双币、白牌及涨量。无真实云榜和选中导出。 |
| [第四十一批](operations-phase1-progress.md#review-selection-sources) | 134 | 72 | 0 | 179 本机货源、明细和收益门槛。未接真实搜图和各站成本，181 仍缺依据。 |
| [第四十二批](operations-phase1-progress.md#review-infringement-scope) | 134 | 72 | 0 | 166～168 复核可检测范围和给定结果，修复编号矛盾与跨店重复提示。真实检测仍未接。 |
| [第四十三批](operations-phase1-progress.md#review-ignore-verification) | 134 | 72 | 0 | 45、79、80、83、90、94 复验忽略和恢复超时、整组保存与过期回滚。正式解绑仍未开放。 |
| [第四十四批](operations-phase1-progress.md#review-check-recovery) | 134 | 72 | 0 | 166 复验旧任务回读、停止和三路上限。159、167 独立，未接实际模型。 |
| [第四十五批](operations-phase1-progress.md#review-natural-time) | 134 | 72 | 0 | 同机 15 小时计时、20 小时增量与保证金演示跨日通过。实体机待验。 |
| [第四十六批](operations-phase1-progress.md#review-money-rates) | 138 | 68 | 4 | 135、149～151 已验跨币种估值与缺汇率处理。真实取价和私服历史见 154。 |
| [第四十七批](operations-phase1-progress.md#review-window-rates) | 142 | 64 | 4 | 68、77、104、123 验证普通率分母、插件和网页分组汇总。保留商责率。 |
| [第四十八批](operations-phase1-progress.md#review-health-batch) | 142 | 64 | 0 | 61、65、73、75、94 联动验证。每批最多 200 条，首批计数，末批生效。75 改为部分实现。 |
| [第四十九批](operations-phase1-progress.md#review-shop-sync-times) | 142 | 64 | 0 | 92、112、118、122 核对店铺同步时间、排序与筛选。92 改为部分实现。 |
| [第五十批](operations-phase1-progress.md#review-refund-order-keys) | 142 | 64 | 0 | 133、140 核退款列表、展开编号和隐藏状态。保留其他原始标识待核。 |
| [第五十一批](operations-phase1-progress.md#review-keyword-import-preview) | 142 | 64 | 0 | 169～171 核对个人词导入预览、审核筛选和回执。全局审核与撤销待核。 |
| [第五十二批](operations-phase1-progress.md#review-brand-scope) | 142 | 64 | 0 | 173、174 核对同名覆盖、判罚国家、排序与重置。品牌提取仍待核。 |
| [第五十三批](operations-phase1-progress.md#review-ad-history) | 142 | 64 | 0 | 182、184、191、193 验证广告修改前后值和记录期限。193 转为部分实现，未实投。 |
| [第五十四批](operations-phase1-progress.md#review-publishing-receipts) | 142 | 64 | 0 | 194、197、201～203 已验本机直发、草稿、查回及删除。203 转为部分实现，未向平台发布。 |
| [第五十五批](operations-phase1-progress.md#review-csv-scope) | 142 | 64 | 0 | 93、142、153 已核三页导出条件和临期筛选。93 转为部分实现，实际文件待核。 |
| [第五十六批](operations-phase1-progress.md#review-shelf-indicators) | 142 | 64 | 0 | 79 转为部分实现。已验搁置时间、独立统计、每日限单和二审工单。 |
| [第五十七批](operations-phase1-progress.md#review-silent-pages) | 142 | 64 | 0 | 156～158 本机实测静默分页、手动优先和旧回执保护。真实授权待核。 |
| [第五十八批](operations-phase1-progress.md#review-reply-states) | 142 | 64 | 0 | 89 转为部分实现，已验评价去重、空结果和八种健康排序。75 更正各星级上传范围。 |
| [第五十九批](operations-phase1-progress.md#review-funds-shop) | 142 | 64 | 0 | 资金页按店号直达已提取店，已验补缴优先、跨站隔离和英国店回款明细。 |
| [第六十批](operations-phase1-progress.md#review-read-todo) | 142 | 64 | 0 | 助手查待办与网页一致，保留旧字段。已验模拟授权、分项时间和限流。 |
| [第六十一批](operations-phase1-progress.md#review-time-receipts) | 142 | 64 | 0 | 模拟定时发布按原编号核对，阻止迟到的创建和取消。 |
| [第六十二批](operations-phase1-progress.md#review-login-access) | 142 | 64 | 0 | 首次登录等待访问权限，其他页面已登录或退出时丢弃旧请求。 |
| [第六十三批](operations-phase1-progress.md#review-list-numbers) | 142 | 64 | 0 | 八张列表补页码跳转，核实 7 页全显、8 页起省略。原 CSV 格式继续待核。 |
| [第六十四批](operations-phase1-progress.md#review-sample-sheets) | 142 | 64 | 0 | 模拟店可下载保证金、在途、违规星轨样表。原版列和导出范围仍待原件。 |
| [第六十五批](operations-phase1-progress.md#review-finance-order) | 142 | 64 | 0 | 保证金、店铺和健康表头可恢复默认顺序，流水和退款单排序分别保留。 |
| [第六十六批](operations-phase1-progress.md#review-violation-advice) | 142 | 64 | 0 | 逐行复核 42 张演示工单，区分五类处理建议、平台原文和申诉标记。 |
| [第六十七批](operations-phase1-progress.md#review-violation-shop-search) | 142 | 64 | 0 | 违规记录可查店名、备注与店铺编号。六个店名菜单各保留另外五页，样表沿用已应用的筛选。 |
| [第六十八批](operations-phase1-progress.md#review-brand-proof) | 142 | 64 | 0 | 核对 16 件风险商品和 15 份详情。全局词可有多国来源，保留未同步商品和公告限定的比对范围。 |
| [第六十九批](operations-phase1-progress.md#review-fingerprint-status) | 142 | 64 | 0 | 逐店核对 219 行的四种指纹状态。旧算法与不完整缓存按图重算，保留正常增量和旧回执。 |
| [第七十批](operations-phase1-progress.md#review-funds-card-rates) | 142 | 64 | 0 | 在途和两月回款三卡共用演示范围的汇率说明，逐笔核对 85 笔到账并修正跨月时间。 |
| [第七十一批](operations-phase1-progress.md#review-keyword-drafts) | 142 | 64 | 0 | 词库和判罚库保留未提交输入，区分本人标记与删除权限。判罚库新增每页 200 个，保留旧链接。 |
| [第七十二批](operations-phase1-progress.md#review-sample-freshness) | 142 | 64 | 0 | 三张星轨样表逐页核对 201 行。分开账户与流水、摘要与回款时间，区分跳过、失败和沿用。 |
| [第七十三批](operations-phase1-progress.md#review-store-list) | 142 | 64 | 0 | 店铺管理八列、标签、跨页筛选和访客搁置引导。星轨原有成长与同步明细保留。 |
| [第七十四批](operations-phase1-progress.md#review-health-list) | 142 | 64 | 0 | 健康页按店铺、严重和未回复联动。普通率、商责率分开。按秒显示最近违规。保留高级条件。 |
| [第七十五批](operations-phase1-progress.md#review-publishing-scope) | 142 | 64 | 0 | 断开或重连后不混算，带图导出逐页核对。复查广告历史与发布记录。 |
| [第七十六批](operations-phase1-progress.md#review-home-risk) | 142 | 64 | 0 | 大盘显示已下架和已检测，保留在售中的判罚数。核实演示近七天的两个分界，跳转明细一致。 |
| [第七十七批](operations-phase1-progress.md#review-demo-deadlines) | 142 | 64 | 0 | 逐条对照 42 条演示截止日期，复核四条临期、七天筛选和跨日刷新。保留账号时间精度。 |
| [第七十八批](operations-phase1-progress.md#review-example-days) | 142 | 64 | 0 | 核对 40 条演示差评的日期、星级和回复。保留本页同店的评价分类，换店查看或离页后重置。 |
| [第七十九批](operations-phase1-progress.md#review-health-columns) | 142 | 64 | 0 | 健康详情居中显示，宽屏并排查看最近违规和差评。全部评价保留在右侧，补齐状态与键盘验收。 |
| [第八十批](operations-phase1-progress.md#review-list-pages) | 142 | 64 | 0 | 店铺、健康、违规、保证金和在途分页贴底。窄屏修正排序按钮和最后一行被遮挡的问题。 |
| [第八十一批](operations-phase1-progress.md#review-funds-expanded) | 142 | 64 | 0 | 在途资金可同时展开多家店。调整排序、筛选和页长时保留已核明细，刷新后收起。 |
| [第八十二批](operations-phase1-progress.md#review-finance-detail-columns) | 142 | 64 | 0 | 保证金流水、退款和回款分列状态，金额靠右。逐页核对店名菜单的五个去向，保留本页按店筛选。 |
| [第八十三批](operations-phase1-progress.md#review-legacy-fields) | 142 | 64 | 0 | 旧库、旧服务与共享导出沿用评价上传范围，本店保留原有查看与导出 |
| [第八十四批](operations-phase1-progress.md#review-mobile-menu) | 142 | 64 | 0 | 窄屏从左侧展开菜单，大盘五行待办收紧间距。保留外观和桌面布局，员工权限待核 |
| [第八十五批](operations-phase1-progress.md#review-session-overview) | 142 | 64 | 0 | 核对同账号多端和无插件登录。查询期间原会话退出、到期或被替换时不再交付旧列表 |
| [第八十六批](operations-phase1-progress.md#review-manual-receipt) | 142 | 64 | 0 | 绑定和同步分开提示。已验数据库保存后丢回执，刷新可核对结果，未重复提交 |
| [第八十七批](operations-phase1-progress.md#review-intro-demos) | 142 | 64 | 0 | 按官网复核介绍页。补七个地球视角、四项安全检查和三币种示例，保留绑定指引 |
| [第八十八批](operations-phase1-progress.md#review-refund-fields) | 142 | 64 | 0 | 退款单的金额、币种、时间与单号同取原包前 60 个值。旧库仅返回已核资金字段 |
| [第八十九批](operations-phase1-progress.md#review-detail-session) | 142 | 64 | 0 | 读取资金、商品和授权时退出、过期或重登，原请求不再返回数据。其他会话独立 |
| [第九十批](operations-phase1-progress.md#review-shop-changes) | 142 | 64 | 0 | 提交前退出或到期，撤回未提交的绑定、开关、指标、商品和个人词变更，保留已有任务 |
| [第九十一批](operations-phase1-progress.md#review-linked-product-warning) | 142 | 64 | 0 | 同款标「AI检测」并说明来自其他店，错误归属不传播，已核实的本店判罚保留 |
| [第九十二批](operations-phase1-progress.md#review-sample-download) | 142 | 64 | 0 | 首次生成星轨样表前复核登录和模拟店铺，拦截账号或列表变化后的旧文件 |
| [第九十三批](operations-phase1-progress.md#review-selection-quotes) | 142 | 64 | 0 | 选品按当前商品和售价核对旧报价。模拟收藏过期回滚，跨站记录保持原状 |
| [第九十四批](operations-phase1-progress.md#review-penalty-login) | 142 | 64 | 0 | 补查工单与多件处罚商品逐次核对设备登录，过期整批撤回。真实清单待核 |
| [第九十五批](operations-phase1-progress.md#review-sample-grants) | 142 | 64 | 0 | 模拟广告连接超时、断开时登录到期保留原账户。视频和封面传完后复核登录 |
| [第九十六批](operations-phase1-progress.md#review-transit-values) | 142 | 64 | 0 | 单店在途估值直接折算到分，核 8 店 3 种排序、回款归月和模拟样表原币 |
| [第九十七批](operations-phase1-progress.md#review-final-marker-session) | 142 | 64 | 0 | 到期保留原保证金标记、账号分组、发布与排期记录。网页登录交接核对两个期限 |
| [第九十八批](operations-phase1-progress.md#review-metric-backoff) | 142 | 64 | 0 | 原店读取遇限流，另一端先存或同浏览器刷新都保留等待时间。未核实的成功不记为完成 |
| [第九十九批](operations-phase1-progress.md#review-read-input) | 142 | 64 | 0 | 8 个工具核对 57 个查询参数。拒绝显式空筛选和格式错误的编号，保留模拟店用法 |
| [第一百批](operations-phase1-progress.md#review-signed-menu) | 142 | 64 | 0 | 官网原登录账号窄屏复核 15 页与独立货盘，访客 13 页。补齐星轨两种外观的逐项比较 |
| [第一百零一批](operations-phase1-progress.md#review-observed-17-20) | 142 | 64 | 0 | R17、R18、R20 实等 6 和 15 小时。重开不重发，身份变化保留原店数据，R20 另验分站缓存和限流 |
| [第一百零二批](operations-phase1-progress.md#review-penalty-refund) | 142 | 64 | 0 | 主工单移出仍可看同店违规。退款保留展开金额与原币种，冻结时间不取扣款时间 |
| [第一百零三批](operations-phase1-progress.md#review-disconnect-reads) | 142 | 64 | 0 | 列出未结 64 项。广告户或发布账号断开后，原请求不再返回该范围的报表和视频 |
| [第一百零四批](operations-phase1-progress.md#review-original-evidence) | 142 | 64 | 0 | 列明 13 项已证事实与待核内容，区分本地采集模板和云端榜单 |
| [第一百零五批](operations-phase1-progress.md#review-two-hosts) | 145 | 61 | 3 | 44、45、87 经双机模拟店和界面复核通过，03 仍缺五台实体电脑。长时间定时另列 |
| [第一百零六批](operations-phase1-progress.md#review-metrics-observed) | 146 | 60 | 1 | 129 跨机复核同轮观察时间与保存顺序。128 已验三档重试和泰国店限流恢复，最后一档另记 |
| [第一百零七批](operations-phase1-progress.md#review-health-link-scope) | 146 | 60 | 0 | 用户确认健康卡保留筛选。已验封店和搁置历史，单店 1 条、分组 7 条、跨页 21 条。原版文件仍待核 |
| [第一百零八批](operations-phase1-progress.md#review-penalty-links-check) | 146 | 60 | 0 | 原单离开后保留同站工单商品号入口，隔离错站补查。三处 CSV 均只见空账号引导 |
| [第一百零九批](operations-phase1-progress.md#review-selection-countries) | 146 | 60 | 0 | 核对九站类目。选品与本机只读助手不设次数，原站规则单独记录 |
| [第一百一十批](operations-phase1-progress.md#review-risk-task-scope) | 146 | 60 | 0 | 复核旧检测的店铺和商品，修复无效主图误判，统一品牌词全局范围 |
| [第一百一十一批](operations-phase1-progress.md#review-finance-pages) | 146 | 60 | 0 | 退款按原始条数停止，保留单笔汇率，拦下同一毫秒换款后的旧操作 |
| [第一百一十二批](operations-phase1-progress.md#review-ranking-panel) | 146 | 60 | 0 | 175、176、179。插件和网页共用模拟榜单、分站收藏及本机货源。原站收藏与导出待核。 |
| [第一百一十三批](operations-phase1-progress.md#review-grant-receipt) | 146 | 60 | 0 | 79、80、83、206。搁置与还原防止误认其他窗口的结果。模拟解绑失联只读核对本次回执。 |
| [第一百一十四批](operations-phase1-progress.md#review-ad-history) | 146 | 60 | 0 | 182、184、187～190、193、206。模拟计划的不同入口共用修改记录。素材受理与实际变更分开。 |
| [第一百一十五批](operations-phase1-progress.md#review-publish-history) | 146 | 60 | 0 | 194、197、203、206。删除模拟记录或改变排期后拦截旧列表，旧窗口不能沿用重连前的取消操作。 |
| [第一百一十六批](operations-phase1-progress.md#review-read-evidence) | 146 | 60 | 0 | 73、89、90、92、93、125、163、172、204。工单和商品双向核对，健康排序、待办和只读查询共用同一范围。 |
| [第一百一十七至一百二十批](operations-phase1-progress.md#review-penalty-list) | 146 | 60 | 0 | 复核自店判罚、退款和回款分页、商品检测缓存及预检。 |
| [第一百二十一批](operations-phase1-progress.md#review-first-use-complete) | 147 | 59 | 1 | 86 按原始网页验收项完成。首绑前后在同一窗口核对。[正式安装地址、人工授权](ui-acceptance-checklist.md#ops-install-release)仍需实测。 |
| [第一百二十二批](operations-phase1-progress.md#review-library-evidence) | 147 | 59 | 0 | 164、169、170、173 保留模拟审核说明和判罚国家。无范围的词不再遮挡同名分国词。 |
| [第一百二十三批](operations-phase1-progress.md#review-rule-conflicts) | 147 | 59 | 0 | 190、193 预览与模拟试运行识别多条规则合计剔除后可用视频不足的情况。 |
| [第一百二十四批](operations-phase1-progress.md#review-choice-proofs) | 147 | 59 | 0 | 163、164、172、176 同时展示工单与品牌词来源，取消本页选择后保留筛选、排序和收藏。 |
| [第一百二十五批](operations-phase1-progress.md#review-offline-verification) | 147 | 59 | 0 | 复核未结 59 项。12 项补齐旧摘要过滤、工单和评价去重、筛选提示或模拟草稿校验，未确认外部行为。 |

<a id="remaining"></a>

## 还有哪些事项未结案

2026-12-19 按原编号复核，**一期 23 项，增补 36 项，共 59 项**。包含已经有部分功能、还缺验证或原版依据的事项。其中 1 项尚未实现目标流程。以下按主要依赖分组，每个编号只出现一次。逐项证据和原分类见[一期](operations-phase1-progress.md#逐项进度)、[增补](operations-inventory-items.md)及[工作簿](operations-inventory.xlsx)。

| 范围 | 项数 | 未结案编号 | 还需核对或实现 |
| --- | ---: | --- | --- |
| 同账号和定时同步 | 7 | 03、09、10、40、41、43、128 | 两台已验手动操作、观察时间和分项保存。五机并发、健康检查与自动读取、最后一档重试待验。 |
| 大盘、店铺、健康、评价和违规 | 10 | 74～76、89、90、92、93、117、121、125 | 评价信息与记录返回范围、未回复时间边界、忽略影响、本人同步分类、CSV 列及返回范围、地区和 ACCU 来源、被罚商品补查。已验额度、二审工单、申诉期限、评价空结果和八种健康排序。 |
| 保证金和在途资金 | 6 | 133、137、141、142、153、154 | 已验店号直达、已提取店流水和退款、回款明细、折算、缺价及两页导出筛选。首次冻结、其他退款标识及留存、标记权限和冲突、原文件内容及范围、本人汇率待核。 |
| 商品和风控 | 12 | 73、156、159、163、164、166～170、172、173 | 线上判罚清单、授权静默同步、真实检测和同款判定、品牌提取、全局词审核与撤销。已验模拟静默分页、手动优先、补查、旧任务、跨店提示、词库导入失联、品牌范围和判罚国家。 |
| 截流选品和货源 | 4 | 175、176、179、181 | 已逐站核对九站类目，已验本机筛选与货源明细。云榜和插件联动、线上收藏、真实搜图与各站费用、导出列及跨页范围待核。 |
| 广告和自动规则 | 3 | 182、190、193 | 真实广告户授权与撤销、规则执行顺序、冲突及线上回执。已验本机连接、计划、素材、模板、试运行、修改前后值和模拟记录到期。 |
| 视频和发布 | 5 | 194、196、197、200、203 | 已验本机直发、草稿和排期。失联可核对原编号，核对先到会阻止迟到的创建或取消。真实授权及撤销、远端上传、平台排期、商用曲库与回传待核。 |
| 授权、历史和只读查询 | 12 | 79～85、94、95、204～206 | 已验搁置时间、撤销回滚、还原、跨页登录和助手查待办。搁置期间其他同步、正式解绑、重绑、退出影响、留存、员工权限和外部 AI 授权待核。 |

**仅看尚未实现的流程**　一期为 80。增补没有尚未实现项。广告、视频和自动规则中含极光插件 v3.3.2 发布之后的网站更新，详细日期与版本按下方证据索引核对。

## 菜单逐页查验

先在独立浏览器核对未登录顶部四组和侧栏，再用 Ego 已登录的原账号核对同日菜单、选品筛选、词库表单和未授权页面。10 个站内页面能看到演示或公开介绍，另外 3 个访客入口停在登录提示。表中“登录后新增”表示该账号菜单多出的入口。已恢复原大盘，星轨仅在本地模拟环境验收。

| 证据 | 分组 | 官网入口 | 可见范围 | 星轨 | 关联项 | 核对结果 |
| --- | --- | --- | --- | --- | --- | --- |
| W0 | 首页 | [数据大盘](https://vi.91jiguang.com/tk) | 公开演示 | 已有 | 96～98、100～111 | 公开有独立待办、四卡、资金、差评、风险、四图及最近违规 |
| WI | 首页 | [功能介绍](https://vi.91jiguang.com/tk/intro) | 公开页面 | 已有 | 99 | 可旋转地球、分主题示例与页面跳转 |
| WS | 店铺 | [店铺管理](https://vi.91jiguang.com/tk/shops) | 公开演示 | 已有 | 115～122 | 在用7店、搁置1店，链接、SPS和需关注标签 |
| WH | 店铺 | [健康与评价](https://vi.91jiguang.com/tk/health) | 公开演示 | 已有 | 123、124 | 严重违规、差评率、未回复、最近五条、切店及评价图片 |
| WD | 店铺 | [保证金管理](https://vi.91jiguang.com/tk/deposits) | 公开演示 | 已有 | 130～142 | 切换提取状态，展开两家店的流水与退款 |
| WF | 店铺 | [在途资金](https://vi.91jiguang.com/tk/funds) | 公开演示 | 已有 | 143～154 | 核对两类金额提示、按币种和逐店表、行内回款 |
| WV | 风控 | [违规记录](https://vi.91jiguang.com/tk/violations) | 公开演示 | 已有 | 125、126 | 全部与严重、期限、处罚标签、详情和CSV入口 |
| WP | 风控 | [侵权商品](https://vi.91jiguang.com/tk/products) | 公开演示 | 已有 | 155～168 | 侵权与全部商品，筛选、工单和外跳 |
| WK | 风控 | [侵权词库](https://vi.91jiguang.com/tk/keywords) | 演示及登录 | 已有 | 169～171 | 个人与全局范围、审核，登录后新增和导入表单 |
| WB | 风控 | [判罚库与品牌词](https://vi.91jiguang.com/tk/penalty-library) | 公开演示 | 已有 | 172～174 | 国家、来源、出现次数、证据与忽略状态 |
| WX | 选品与货源 | [TK截流选品](https://vi.91jiguang.com/tk/selection) | 需要登录 | 已登录可见 | 175～179、181 | 九站可见的三级类目、多选和空表。未点击查询、白牌、收藏或导出 |
| G2 | 选品与货源 | [极光货盘](https://huopan.91jiguang.com/) | 外链 | 已有外链 | 180 | 独立选品与供应商站点，不计站内页 |
| WA | 广告与视频 | [TikTok 广告](https://vi.91jiguang.com/tk/ads) | 内测登录 | 已登录可见 | 182～189、193 | 未连接广告户，核对操作影响提示 |
| WR | 广告与视频 | [自动规则](https://vi.91jiguang.com/tk/ads/rules) | 需要登录 | 已登录可见 | 190～193 | 未连接广告户，先试运行说明和广告页入口 |
| WU | 广告与视频 | [发布到 TikTok](https://vi.91jiguang.com/tk/ads/publish) | 账号未连接 | 登录后新增 | 194～203 | 发视频、视频数据、账号三页签，独立授权提示 |
| WC | 广告与视频 | [商务中心](https://vi.91jiguang.com/tk/ads/bc) | 广告户未连接 | 登录后新增 | 185、205 | 刷新、去连接广告户，转到广告页 |

页头另见 AI 创作与插件官网，均为跨站入口。访客分组显示“广告”，已有账号登录后为“广告与视频”，并多出发布与商务中心。该账号下保证金管理、在途资金和侵权商品带“新”标记。只核到一个账号，本次未确认角色差异或后两页的官网访客直达行为。AI 创作平台、货盘站和插件内其他工具独立计数。

## 先做什么

| 顺序 | 范围 | 主编号 | 进入下一步前的核对 |
| --- | --- | --- | --- |
| 1 | 同步基础 | 117～120、127～129 | 已验首屏、七组摘要、失败隔离及跨机回款写入。第四档到期移到最终验收，成长码待核 |
| 2 | 保证金和回款 | 130～154、103，联动100 | 已验账户、流水、回款、待办和两页。换汇、人工标记和导出仍待核 |
| 3 | 大盘和原五页 | 96～102、104～116、121～126 | 已验日期筛选、二审、每日额度、评价回复状态和健康排序。跨日、ACCU 与线上补查待核 |
| 4 | 商品和风控 | 155～174、原73 | 已验模拟静默分页、手动优先、徽标、词库、工单和检测旧任务。授权、线上清单、模型与同款规则待核 |
| 5 | 选品及外链 | 175～181 | 核对九站类目、本机翻页、双币、涨量与货源。原站云榜、收藏、费用及导出待核 |
| 6 | 广告和视频 | 182～203 | 已验模拟直发、草稿、排期核对、调整历史与规则到期。真实授权、执行和传输待核 |
| 7 | 权限和历史 | 204～206、原79～85、94～95 | 已验搁置时刻与还原、跨页登录、模拟撤销、助手待办与回款明细同步时间。正式解绑、留存和外部授权待核 |

前两批已在隔离模拟环境验证七组读取与保存、保证金、回款明细和两页操作。演示汇率与本人数据隔离，缺汇率仅列原币。尚无依据的 154、181、193、203、206 独立补证。205 已核到登录菜单，角色仍待核。同一事项只按主编号跟踪。

原有[实体设备与自然计时待办](operations-phase1-progress.md#review-95)独立保留，尤其是 03、09、10、40、41 和 45～52。比特端 R5、广州模拟服务和本地开发版分开记录。原站复核沿用已有登录，未访问真店，未提交查询或词库内容，未执行导出、发布、标记、删除或广告授权。

<a id="verification"></a>

## 未结项还缺什么

从[业务分组](#remaining)找到编号后，在下表查看可用模拟数据复查的范围，以及仍需哪项依据。每个编号按主要缺口列一次。各项证据可以同时涉及多个方面。原版行为仍以原包或官网已核结果为准，不能用星轨本地模拟推断真实权限或服务行为。

| 编号 | 主要待核内容 | 本机可复查 | 还需核实 |
| --- | --- | --- | --- |
| 03 | 实体机联测 | R29 两台实体电脑共五个独立配置，单端退出和重新登录后另一端仍可访问四份绑定、五站数据。 | 原专项要求的五台实体电脑并发及相互影响。 |
| 09 | 实体机联测 | R17、R18、R20 复核关页后到期、重新打开、读取失败时保留旧记录。 | 新版分布在不同电脑时的自动读取与重复触发。 |
| 10 | 实体机联测 | 三个版本均实测 15 小时。R20 两个配置各在个人中心重登后仍保留原间隔。 | 不同电脑对同一授权记录的时钟和下次同步时间。 |
| 40 | 实体机联测 | 两配置检查 900 分钟定时器，重登保持起点。已读后回执丢失保留间隔，成功时间保持不变。 | 新版跨电脑、同授权多站点的触发顺序及重复提交情况。 |
| 41 | 实体机联测 | 关闭页面、更换卖家身份、恢复后补读。核对已忽略店铺的过期同步不会新增关联。 | 两台电脑分别在关页和身份变化时到期的结果。 |
| 43 | 实体机联测 | 另一台关闭统计后主机重新开启，双方刷新一致。未读取的配置先保留旧检查时间。 | 新版双机满 6 小时的实际重查时间和已保存记录。 |
| 73 | 数据来源 | 按明确的同站清单复核工单与商品号。模拟末批只补查一次。普通服务可导出本人配对表、读回已核实的商品号。分批工单详情只补同一配对缺少的图文。 | 原服务实际下发的待补商品、关联工单和指纹条件。 |
| 74 | 服务规则 | 模拟旧库和旧服务复核当前店、共享列表与导出。店铺摘要、字段时间和二审工单都剔除额外买家字段。 | 原站跨店展示的遮盖规则、最小必要字段与授权范围。 |
| 75 | 服务规则 | 核每批 200 条和违规优先，检查星级数量与共享差评。网页、插件和本地导出按店去重，异常计数不用作分母。 | 原服务接收各星级记录后保留和展示哪些内容。 |
| 76 | 服务规则 | 模拟 81 店、51 条记录与网页翻页，验证不会静默截短。 | 原服务实际返回条数和后续分页。请求中的 80、50 不能证明结果上限。 |
| 79 | 服务规则 | 核对站点和保证金同步。多端还原又搁置、授权变化时不认旧结果。区分没有搁置店与筛选无匹配。 | 原站搁置期间其余同步范围及还原后恢复时点。 |
| 80 | 服务规则 | 普通服务按原授权解绑，支持失联查回。重绑时确认恢复站点数量、原忽略设置与历史。用本机模拟库验证。 | 极光原服务的重绑条件和历史保留规则。 |
| 81 | 原站账号 | 用无插件浏览器登录星轨，查同账号模拟店。查询未结束时退出，原请求拿不到明细。 | 极光本人有授权店铺时，不装插件能读到的范围。 |
| 82 | 原站账号 | 在插件已登录而网页没有会话时打开运营中心。 | 原插件登录后，新网页会话能否免登，哪些条件会失效。 |
| 83 | 原站账号 | 两端分别退出并刷新旧页面。旧申请失效，统计开关不被旧请求修改，同名重登不能沿用旧解绑确认。 | 极光网页与插件分别退出后对另一端和已开页面的影响。 |
| 84 | 原站账号 | 星轨网页 24 小时，读取不续期。资金、文件、广告、视频和交接到期即停。交接过期保留原同步。 | 极光网页会话有效期、续期与失效条件。 |
| 85 | 原站账号 | 验证星轨插件直接登录和交接登录的 7 天边界。到期事务回滚，进行中的任务保留。 | 极光插件两种登录方式的真实期限与续期条件。 |
| 89 | 原站账号 | 未回复六店 18 条、严重三店 13 条。模拟跨日核对分组。同店同号只计一次，跨店同号保留。旧记录缺回复状态不计未回复。 | 本人账号跨日时未回复待办的统计窗口和截止边界。 |
| 90 | 原站账号 | 对照忽略、搁置和恢复前后的星轨网页及只读待办，保留历史。 | 极光原站忽略店铺后是否排除各类网页待办。 |
| 92 | 原站账号 | 商品和指标时间分开。核对超过 30 天和从未同步，按店筛选与只读待办一致。 | 本人账号的完整同步状态、刷新和服务端写入条件。 |
| 93 | 导出原件 | 同站商品反查不匹配冲突图文。样表按生效条件导出，已验单店临期 1 条、严重分组待处理 7 条和跨页 21 条。星轨普通服务支持跨页勾选和导出全部筛选页。 | 原站违规文件的实际列、条数和跨页范围。 |
| 94 | 服务规则 | 两轮同毫秒金额不同，旧明细失效。退款末页缺总数且有重单时保留上批及时间，流水独立更新。 | 极光服务的覆盖、追加、修正和保留周期。 |
| 95 | 原站账号 | 官网 390 像素宽核访客和已登录菜单。星轨另核 1024 与 1025 像素宽的入口和选中页面。 | 原站员工身份与不同账号角色能访问的页面和数据。 |
| 117 | 数据来源 | 核对店码、名称及经营状态。两项地区仅在模拟服务成对复核，普通端和旧服务接收处均不透传。 | 地区与受益人地区的用途、最小必要范围和授权，暂不上报。 |
| 121 | 数据来源 | 比较限额和二审工单、撤销状态及经营标签。读取旧摘要时仅保留已核工单字段，信息不全不判正常。 | ACCU 的实际取值来源及判定条件。 |
| 125 | 数据来源 | 健康页按工单去重。抽屉保留商品号，标题和主图分别提示缺失，取得同单信息后补齐。没有图时不显示放大按钮。自备资料和当前目录分列。 | 原站提供的补查清单及当时的标题和主图来源。 |
| 128 | 实体机联测 | 双机已验 5、15、30 分钟后重试，四次提前刷新未重读。泰国店限流满一小时只补三组。 | 美国店表现分第四次失败后，满 60 分钟重试和清除失败状态的实体机回执。 |
| 133 | 数据来源 | 核十页、九种单号与前 60 个值。明确单号优先，不受无关长编号影响。按收到条数停页，核对重单。 | 原始退款记录中其他标识的对应关系和留存范围。 |
| 137 | 数据来源 | 分开 20:06 的冻结和 20:39 的扣款。相同时间更换余额后先刷新再看明细。 | 本人店铺首次冻结的独立时间来源，不能拿扣款时间代替。 |
| 141 | 原站账号 | 模拟标记、撤销、冲突、失联和过期。同毫秒余额变化须重读。仅因提取状态隐藏所有匹配店时提示切换到全部状态。普通服务可标记和撤销，不改账。 | 原站标记权限、同时修改和撤销后的确切结果。 |
| 142 | 导出原件 | 模拟样表按筛选和排序跨页导出，冻结时间逐店取值。官网明确为空账号演示时只出现引导。普通服务按已选或全部筛选页导出。 | 原站保证金文件的表头、金额格式、记录条数及范围。 |
| 153 | 导出原件 | 星轨样表跨页保留原币、负号和四位精度，首载时退出即停。官网空账号只出现引导。普通服务支持跨页勾选及全筛选页导出。 | 原站在途文件的列、单位、记录范围与跨页行为。 |
| 154 | 服务规则 | 对照原包核单笔汇率和 500 笔回款。末页缺发起时间时，覆盖范围止于最近读到的有效页尾。 | 本人数据的取价时点、历史覆盖、修正和去重。演示时点不能推定原服务规则。 |
| 156 | 平台授权 | 模拟 60 秒触发、双路分页和手动优先。原包对照 11 组预检，空响应与异常分开核对。换账号、换店或换授权会终止旧检查。 | 获准同步时的原服务授权与预检响应。 |
| 159 | 数据来源 | 原包核对 15 分钟、1 小时和跨日摘要。模拟重登、换站、旧任务冲突和写满后旧提示均不再误报。自备回执和本人 AI 结果满 15 天失效。可单独补传摘要。 | 极光原服务实际检测结果回流来源、复查状态及更新时间。 |
| 163 | 数据来源 | 两件商品、两张单，交叉关联共三组。补图前后均显示两件。未同步时明确提示缺标题，未知是否在售时不计入在售。普通服务可按自备清单关联工单。 | 实际服务纳入自有判罚商品的清单和更新方式。 |
| 164 | 服务规则 | 复算主图指纹并核三类判罚。缺图不判同。国家不明确的词不跨站触发风险。工单和品牌词同现时标明两种来源。增加星轨主图指纹和规范化标题一致提示。 | 原服务主图、标题的比较阈值和云端比对样本。 |
| 166 | 平台授权 | 复查旧任务、跨页范围、15 天缓存、停止与回读。本人配置支持手动图文和仅标题初筛，已验模拟接口、失联防重与筛选。 | 极光原检测服务权限及响应。本人模型实际能力另验。 |
| 167 | 数据来源 | 已核在售归集。明确的账号、图文、国家、商品号或店铺冲突时不计旧检测，独立判罚仍保留。自用 AI 和自备回执标明来源。 | 极光模型判定、地区品牌和图中文字的实际来源与返回结构。 |
| 168 | 服务规则 | 浏览器中把美国任务放在泰国店，结果与同款均为零。换回有效任务可见两行，撤回和去重已验。不同地址同指纹和同标题只提示核对。 | 原服务怎样认定两件商品主图和标题相同。 |
| 169 | 原站账号 | 复核 14 条模拟词，个人即时生效。本人全局词按当前审核状态显示审核人或拒绝说明。星轨自建全局词立即生效。 | 原站全局词审核权限、状态变化和实际生效范围。 |
| 170 | 原站账号 | 复查个人词导入、去重、预览和超时回滚。旧记录明确非本人且无删除权限时隐藏删除。自建全局词可由本人操作，坏行独立提示。 | 原站全局词的删除、撤销权限和生效时点。 |
| 172 | 数据来源 | 仅有编号可反查，一单多件按各单图文查看。按钮和弹窗区分本人判罚、判罚库工单和品牌词来源。自备图文按单归属。 | 原站补查清单、主图来源与判罚证据保存范围。 |
| 173 | 服务规则 | 新模拟库保留判罚国家，与生效范围分开。缺少范围不覆盖分国词，全局和分国同名时工单显示「范围待核」。品牌词统一大小写、全半角及空白后匹配。 | 原站从判罚标题提取品牌的具体规则。 |
| 175 | 数据来源 | 原站嵌入、超时、外跳仍在。已开启联动的本机服务在插件和网页使用同一榜单。默认泰国，带日本地区时选中日本。已验双端下载，冲突只阻止单件重复提交。 | 线上榜单数据来源和原站插件与网页之间的实际联动。 |
| 176 | 原站账号 | 已核九站类目。两端取消勾选不重查，保留分页、排序、筛选和收藏。切站清空，旧页冲突须重查，登录到期保留原版本。 | 原站有数据时的收藏、选中导出和跨页范围，在线类目编号及查询约定。 |
| 179 | 数据来源 | 核对模拟同款数、中位价、利润双门槛和改价后重查。只登录插件也能查看商品和货源预览。自备报价按站点与商品号读表，用实际成本试算，缺项留空。 | 真实搜图、货源报价和各站运费及费用来源。 |
| 181 | 导出原件 | 用两件模拟商品核对原插件的本地采集普通表和四个模板。官网指南另列销量榜勾选导出。自备榜单支持按勾选或全部筛选页导出星轨 CSV，并可读回编号、涨量和总成本。 | 云端榜单和 POD 的原始文件与选中范围，还缺采集周期、异常价与费用算法。 |
| 182 | 平台授权 | 模拟单户断开后隐藏该户手动记录，重连后可查原币、计划与素材的原结果。即便立刻重连也不返回旧报表。 | 真实广告账户的授权范围和撤销结果，共用授权的处理。 |
| 190 | 服务规则 | 核对每日、约 8 分钟检查和一次性锁定的官网提示。按不同视频合计核对保留数，未执行广告修改。星轨试算按计划取最高保留要求，按列表顺序解决冲突。 | 实际检查时点、跨日与解锁行为、执行顺序和多条规则冲突时的处理。 |
| 193 | 平台授权 | 模拟预览、试运行回执与日志均提示保留数冲突。无管理权限时跳过并写明原因，不读该计划素材。星轨试算分列命中、采纳和跳过。断开广告户后隐藏该户试算历史，重连恢复未过期记录。 | 线上广告权限、审批、冲突优先级及正式执行回执。 |
| 194 | 平台授权 | 模拟断开后，刷新历史、排期和删除确认均隐藏账号名。重连保留原排期，清除上一连接的时长条件。 | 两种授权的实际授予范围、撤销生效和远端排期结果。 |
| 196 | 平台授权 | 三种视频格式、大小、取消、重试、库内复用和传完复核登录已验。草稿取消换片仍能核对原片，换片成功可核对新片。 | 获准的远端上传流程、失败后取消和临时文件清理。 |
| 197 | 平台授权 | 模拟直发和 18 时区排期。切换账号核对明确的时长，服务端复查。创建或取消后不认旧列表，重连拦旧取消，失联可查回。取消写入期间到点，回滚这次取消及回执。 | 平台接收排期、执行及结果回传的实际状态。 |
| 200 | 平台授权 | 用本机合成音验证换曲、试听、双音量和全静音拦截。普通服务可用本地音频合并试听、取消混音、生成并回放 WebM，已解码核对两路音量。 | 实际商用曲库、地区许可与发布成片的混音效果。 |
| 203 | 平台授权 | 模拟草稿、直发和 AI 标记已核。时长条件不影响旧回执。删除成功后旧列表不能再带出发布号与视频号，失败仍可查回。 | 平台真实标识、任务结果及删除和注销时的实际清理范围。 |
| 204 | 平台授权 | 八项工具 57 个参数。星轨本机不计次，连续读取 605 次通过。复核待办、工单商品归属和主图，过滤签名链接。新增回环只读服务和独立授权文件，已验撤销与轮换。 | 真实账号授权、返回字段及撤销的生效时点。 |
| 205 | 原站账号 | 官网一位已登录用户在窄屏也有 15 页和货盘。星轨复核全部名称、顺序、链接、角标与末项可达。 | 原站其他角色的菜单、模块权限和店铺数据范围。 |
| 206 | 服务规则 | 模拟解绑后禁止直达和迟到写入。发布删除后旧列表失效。广告规则日志满 30 天清理，手动变更仍可核对。普通服务重绑原授权后恢复原站点和历史。 | 原站店铺逐项删除、财务和商品留存、重绑后能否查看及平台清理时点。 |

## 大盘还原与验收

**U1 同宽对照。** 2026-12-15 未登录演示，测量待办容器在浏览器内的位置。1280 宽顶部导航下为 x≈20、宽≈1230。2560 宽顶部布局为 x≈463、宽≈1624，侧栏布局为 x≈579、宽≈1624。用户提供的 2560 宽星轨图中主体 x≈674、宽≈1392，和 `web.css` 的 1440 上限及双侧 24 留白一致。原版大屏也留白。验收要同时核对版心、分区顺序和可操作内容，不把单次量测写成固定宽度。

| 顺序 | 原版公开演示 | 星轨现状及复核路径 |
| --- | --- | --- |
| 顶部 | 分组导航、同步解释、主题与布局切换，未登录有演示提示 | 顶栏和侧栏可切换，支持收起、未登录演示与主动登录，保留三种主题和两档密度 |
| 待办 | 30 天申诉含 3 天提醒、封店、保证金补缴、未回复、限单与新手期 | 前两档不能累加。核 `dueDays`、`tag=banned`、`issue=due`、`unreplied=1`、`tag=order_limited` 目标及返回筛选 |
| 店铺 | 在用、正常、二审、低分四卡 | 演示值 7、4、1、3 及跳转已验。低分按升序。实际缺二审标签时不确认正常 |
| 资金和差评 | 资金表和近 30 天评价并排，资金按原币分行 | 已接并排布局。原版演示单店的展示率与件数直接相除并不总一致，68、77 不据此结案 |
| 风险及趋势 | 四个风险入口，下方依次为新增趋势、大类占比、处罚分布、国家分布与最近违规 | 趋势缺页留空，处罚分项跳转，最近违规按店铺站点及记录号定位。保留多店表，侵权在售及其中平台判罚按可见证据汇总 |
| 同步状态 | 已核从未同步及超过 30 天没更新，入口分别为 `sync=never` 和 `sync=stale` | 店铺最近成功时间与违规、差评状态分开，保留失败子项和旧值。原站本人完整分类仍见 92 |

已在隔离浏览器按 U1 复测，1280 宽顶部导航下主体 x=20、宽 1240，2560 宽顶部 x=468、侧栏 x=584、收起 x=502，宽均为 1624。允许不同平台滚动条占用略有差异。保留多店概览、手动读取、忽略恢复、双表导出或旧任务待核对记录。详见[视觉规范](ui-design-system.md)、[交互规范](ui-interaction-guidelines.md)、[页面模板](ui-page-templates.md)、[组件清单](ui-component-library.md)和[验收记录](ui-acceptance-checklist.md#ops-dashboard)。

## 证据定位

P 代表本地 `tk-aurora-3.3.2-audit/recovered/` 中的原包恢复代码。B 代表 `readable/static/background/index.js`，C 代表 `readable/chance.c38897cc.js`。S 为星轨仓库的相对路径。W 和 G2 对应上方菜单，L 后两位为运营中心官网版本，例如 L26 指网站 2.6。原 95 项的原包 A～G 和登录记录沿用原 Excel 的“验收与依据”。

| 索引 | 来源 | 主题或版本 | 核对位置或可确认事项 |
| --- | --- | --- | --- |
| P1 | 原包 | 店铺指标 | project/common/pluginShopSummary__background__bK9pW.js 28～65。商品数量、SPS、成长与身份 |
| P2 | 原包 | 分项触发 | B 70791～71010、71626～71655、72329～72356。C 138314～138364、139169～139230、228545～228567 |
| P3 | 原包 | 保证金 | B 7877～8020、72329。project/components/AccountPage__chance__agbwf.js 123 提到搁置后继续同步 |
| P4 | 原包 | 在途和回款 | B 8022～8120、72329。结算四项、付款记录、覆盖起点与失败处理 |
| P5 | 原包 | 自动商品同步 | modules/59afaef6fe178633bd75.js 13～56、c4028dd37307f5893aa3.js 13～88、e41b3b615418a0b9c2ec.js 238～288、ce4c9004861198d78044.js 58～182。原模式见[商品适配](product-adapter.md#极光-v332-批量下架与后台同步边界) |
| P6 | 原包 | 商品风险 | project/hooks/useProductRiskBadges__chance__8IbbL.js 18～141、project/common/productRiskCache__background__ba1Sk.js 10～124、modules/5e7daeaaf4ec56ee6d22.js 17～67、modules/53bf21c4bce1fcb47985.js 62～158 |
| P7 | 原包 | 榜单嵌入 | modules/dd488c22b60832cbf13f.js 1305、1395，80b9e075cf8a4784337d.js 43～167。选品面板和外跳 |
| P8 | 原包 | 国内同款 | C 136733～136748、148248～148333、149676～149694、156520～156552、159354～159363。图片和抽屉 |
| P9 | 原包 | 检测与指纹 | project/common/productFingerprint__background__1PSGG.js、project/api/checkInfringement__background__91Cfn.js 97～221、project/common/infringementCache__chance__lCpjs.js 10～80、project/common/infringementRequest__chance__iGfHI.js 57～72、93～189 |
| P10 | 原包 | 判罚补查 | modules/a62d50a33ea1f5199b52.js、55da78b6d76e1a48c301.js 与 project/common/tiktokRequestPacing__background__atc4f.js。核顺序、退避及让位 |
| P11 | 原包 | 本地采集导出 | project/pages/exportTools__chance__2clbN.js 28～31、64～110 和 project/common/exportPlus__chance__lKgjT.js 229～299。只核对本地采集表，不推断 P7 内嵌网页的导出 |
| S1 | 星轨 | 读写范围 | src/operations-summary-sync.js、operations-summary-read.js、operations-bridge.js 和 operations-service/ 下 server.mjs、shop-summary.mjs |
| S2 | 星轨 | 五页呈现 | operations-service/ 下 web-dashboard.js、web-details.js、web-filters.js、web-metrics.js、web-violation-groups.js、web.css |
| S3 | 星轨 | 独立功能 | src/pending-pages.js 14～25、src/operations-penalty-details.js、src/app.js 890～894。项目进度总表 14、17、18、24、29、30、32、33、35、36 |
| U1 | 实测 | 布局 | 2026-12-15 公开页量测与用户提供的星轨大盘截图。只记录分区与宽度，不保存店铺标识 |
| G1 | 指南 | [截流选品](https://www.91jiguang.com/guides/tiktok-white-label-1688-sourcing) | 极光官方白牌及国内货源指南。当前网站行为，后续功能按网站2.9单列 |
| G3 | 平台声明 | [授权范围](https://vi.91jiguang.com/privacy-policy) | 隐私说明第 1、4、5、6 节。声明不证明某个角色具备写权限 |
| G4 | 指南 | [选品采集](https://www.91jiguang.com/guides/tk-jiguang-creator-outreach-sourcing) | 销量榜勾选、热卖榜 Excel 与商城店铺模板分开列明 |
| G5 | 插件日志 | [插件 2.5.0](https://www.91jiguang.com/changelog?product=plugin) | 网页已登录可带入插件，主动退出后不自动登回。反向免登和退出范围另核 |
| G6 | 指南 | [多店运营](https://www.91jiguang.com/guides/tk-operations-center-multi-shop) | 多店数据来源和常用入口。本人账号与员工权限另核 |
| L12 L13 | 网站日志 | [1.2、1.3](https://www.91jiguang.com/changelog) | 判罚商品关联、图文比对、自店判罚纳入 |
| L21 L22 | 网站日志 | [2.1、2.2](https://www.91jiguang.com/changelog) | 体验、比对、保证金折算、跨页联动和吸顶 |
| L23 L24 | 网站日志 | [2.3、2.4](https://www.91jiguang.com/changelog) | 在途及回款、店名信息、表头排序和只读AI接入 |
| L25 L26 | 网站日志 | [2.5、2.6](https://www.91jiguang.com/changelog) | 广告内测、自动规则、详情抽屉、店铺搜索和比对范围 |
| L27 L28 | 后续官网 | [2.7、2.8](https://www.91jiguang.com/changelog) | 广告计划和素材、账号与发布、商务中心和每日趋势 |
| L29 | 后续官网 | [2.9](https://www.91jiguang.com/changelog) | 英国站、白牌、近期涨量及国内有货 |
| L30 L31 L35 | 后续官网 | [3.0、3.1、3.5](https://www.91jiguang.com/changelog) | 在售检出回流、跨店同款、识别范围调整 |
| L32 L33 L34 | 后续官网 | [3.2、3.3、3.4](https://www.91jiguang.com/changelog) | 账号分组、编辑排期、规则模板和本地上传 |

## 原包和网站的约束

### 127～154　资金读数

1. **触发。** 商家商品列表首屏成功并登记数量后，原包触发指标读取。网站桥接中部分路径显式关闭计数上报。先查账号、绑定、卖家、地区和请求代次，逐项再校验。身份、SPS、成长、保证金、在途、健康、违规各有 15 小时间隔，和健康页的定时检查分开。各项共用该轮观察时间，各自报告成功或失败。退避为 5、15、30、60 分钟，抛至外层的 429 使本项及后续项暂停一小时。
2. **保证金。** 账户主体和站点卖家号不可替用。未开户时原包余额为零并跳过明细。已开户读 `available_balance` 和币种，保留应缴、可提、冻结分项及 `enough`。两种流水分组分页，任一失败则整组流水不随成功数据上传。退款另组，原包保留退款号与有限原始字段，含义仍需核实。明细子请求 429 也可能由分组错误处理，不能一概视为全轮失败。
3. **官网验收。** 保证金演示含搁置，总览 8 店。默认列表仅未提取和部分提取共 7 店，切全部状态为 8 店。下拉另有已提取及人工标记。核过两家店的抽屉，能区分成功与失败流水、空退款和有退款的时间、单号、金额及更新时间。提示要求退款取回后再人工标记。未见可从运营中心直接补缴、提现或发起退款的依据。
4. **在途公式。** 官网资金卡悬停说明与原包的四项分别对应。原币在途 = 已结算 `settled_amount` + 调整 `adjustment_amount` − 已付款 `paid_amount` + 未结算 `unsettled_amount`。回款卡只统计已到账记录，按到账时刻归入北京时间自然月。两处人民币换算都是估算，页面说明使用 TikTok 汇率，来源接口、汇率时点与舍入仍需核实。介绍页的分币种说明、首页原币分行与明细页人民币总计同时保留。
5. **回溯。** 原包按付款**发起**时间倒查至北京时间上月首日前 7 天。短页、明确无更多、跨该界限时，以该边界为覆盖起点。十页仍未覆盖则取有效末笔发起时间。这个起点与按**到账**时间算月回款是两个概念。官网实际展开了回款记录，有付款单号、状态、到账与结算金额、汇率和同步时间。两页的 CSV 均只核到入口。
6. **模拟验收示例。** 同币种已结算 100、调整 −5、已付款 70、未结算 20，预期在途 45。另一笔 11 月发起、北京时间 12 月 1 日零时到账，只进 12 月。未到账不计。遇币种冲突、超页、退款组失败、关页或旧回执，保留来源、上次时间和已核实部分，严禁自行补零、套用健康同步开关或写回其他站点。示例不代表真实样本。

2026-12-15 复核 WD 与 WF。WD 默认包含搁置，按余额从高到低。只有搁置过滤影响概览，店铺、币种、提取及封店条件仅过滤下表。`issue=due` 默认排除搁置并查看全部状态，优先显示平台明确不足额的店。WF 按在途估算额降序，另有升序和本月回款降序。两个公开页点导出均要求登录，未取得文件，不能确定导出列、排序或页范围。

### 155～206　商品、选品和账户

- `project/background/shopHealth__background__TBfBl.js` 58～85 分别控制健康、徽标及商品同步。`modules/be82cd4e40ea18ff6f83.js` 34～95、`c4028dd37307f5893aa3.js` 23～87 区分首屏计数与完整提交。星轨仅提交已绑定、同站点、同轮次且完整的手动读取结果。私有检测、徽标、判罚补查和后续网站同款提示分别核验。
- WP 默认未违规且未下架，交叉筛选会重新统计另一组数量。演示在售风险 12 件，其中平台判罚 7 件，已下架 4 件，已检测 219 件中在售 208 件。WK 的审核通过不含个人直接生效。WB 按国家筛选不含全局。公开入口不证明有公共审核或修改权。星轨新增及移除只操作本人词。
- 原包销量榜嵌入面板处理地区与超时外跳。官方 12 月 11 日指南列美国、日本、泰国、新加坡、马来西亚、菲律宾、越南、墨西哥、英国。白牌筛选还涉及涨量、销量 10～3000、评分为 0 或不低于 4.2 及排除项。货源估算涉及图搜候选、去离群、中位价与站点费用。未证站点费表、异常值算法及完整导出范围不猜。商家原生榜、1688 内嵌页、独立极光货盘和云榜分开验收。
- 网站 2.5 的内测广告管理与 2.7 后的建计划、视频和规则模板分开。登录页只证明需登录，公告不能证明个人账号有权限。平台隐私说明列出 TikTok 账号连接、草稿、直发与撤销，不可据此推导广告授权，也不能把 AI 创作平台的主子账号能力当成运营中心员工角色。自动规则、视频发布、公共词审核和删除均未实操。

<a id="ops-auth-pages"></a>
### 2026-12-15　已有账号下的官网复核

- WD、WF 登录后仍有演示标记。保证金默认列表可见 7 个标记已提取入口和 CSV 按钮。未执行标记或下载，不能由这次登录推断本人汇率、导出列或标记回执。
- WK 登录后的新增表单为关键词及可选原因，未见范围选择。导入表单可选一个 TXT 或 CSV，也可粘贴，每行一个词，可用 `词｜原因` 或 `词,原因`。表单提示去重、每批上限 1,000 条及自动分批。只打开空表单核对后关闭。个人词读写仅在星轨模拟环境测试。
- WX 默认泰国。12 月 16 日曾核到泰国 26 个一级类目。12 月 18 日逐站展开，九站各有 28 个一级、213 个二级、2,033 个末级类目，重新打开泰国页复核一致。七个条件、收藏、白牌和国内有货开关保留。初始按销量降序，每页 10 或 20 条。星轨空表不填原站总数，本机样例支持筛选与分站收藏。真实榜单、线上收藏和勾选导出待核。
- WA、WR、WC 依赖广告户。WC 去连接广告户转到 WA，WR 提示新规则先试运行。WU 依赖单独的 TikTok 发布账号，发视频为默认页，视频数据和账号分别用 `?tab=data` 与 `?tab=accounts`。未发起授权，未选择视频。只核到未连接页面及文件类型，不能确认已连接后的数据范围或执行结果。

## 后续维护

原 01～95 按一期进度页续写。新增项按增补清单原编号更新三端现状和验收证据，新增从 207 起，改动后同步 Excel 与汇总。证据若相互矛盾，分别保留版本、身份和实测日期，记录差异再调整。开发前先复看对应原包和已核实页面，未证字段不造值。验收区分本机模拟、双机、真实样本及部署状态。
