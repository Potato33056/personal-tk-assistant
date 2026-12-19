# 星轨 TK 运营中心一期 · 95 项执行进度

**范围更新。** 本页保留一期的验收口径。请从[全量盘点](operations-inventory.md)和[206 项总表](operations-inventory.xlsx)查看所有检查点。第 91 项仅覆盖一期五页，第 95 项的公开菜单已有新证据，登录角色仍待核。原版保证金、在途资金与其他遗漏单列在[新增 96～206](operations-inventory-items.md)，不改本页编号和历史结论。

[原始对照表（Excel，含五张工作表）](operations-phase1-95.xlsx)保存 2026-12-15 的极光 v3.3.2 与星轨 0.2.118 R4 对照结果、登录与授权专题、待核清单及验收依据。按「逐项对照」的编号查原包位置和 R4 现状。原表建议共保留 45 项、修改 22 项、缺失 6 项、建议移除 5 项、待核实 17 项。

本页跟踪后续执行。每轮更新原行的进度和下方批次证据，关联项只做一次。原表建议和验收边界保留原文，进度以本页为准。「沿用」表示保留已有行为。独立的[项目总表](project-progress.md)仍按 01～36 跟踪业务验收，运营中心双机联测关联总表 02、07。

## 批次和证据

| 顺序 | 原编号 | 开发及验收 |
| --- | --- | --- |
| 1　账号与入口 | 35～38，关联 53、54、57 | 本地提交 `2fbf7de`。入口、个人中心、单向登录、健康引导已做[本地模拟验收](ui-acceptance-checklist.md#ops-35-38)。[原版待核与配套更新](operations-same-account-handoff.md#ops-35-38)继续跟踪。 |
| 2　启用与同步 | 39～44，关联 55、56 | 本地提交 `1a6ce7e`。[本地模拟已通过](ui-acceptance-checklist.md#ops-39-44)。已核对进入健康页、定时身份和 15 小时间隔、两类缓存、手动回执和切回标签。见[依据及配套更新](operations-same-account-handoff.md#ops-39-44)。 |
| 3　店铺与记录 | 45～52，关联 13～34、42、44、58～65、67 | 本地提交 `57a8bed`。[本地模拟通过](ui-acceptance-checklist.md#ops-45-52)。复验混选和恢复、分组与筛选、地区及同步时间、建议弹窗、双表顺序、主请求及可选数据异常、限流和身份保护。见[原包依据和保留项](operations-same-account-handoff.md#ops-45-52)。 |
| 4　网页分区 | 86～93，关联 13～15、17～29、32、35～38、48～50、61～62、65、67～77、79、94～95 | 本地提交 `12c0e7e`。[本地模拟通过](ui-acceptance-checklist.md#ops-86-93)。86～89、91、93 已做首次引导、四卡、按页筛选和分层详情。90、92 沿用星轨现状，极光规则待核。[原版依据及配套更新](operations-same-account-handoff.md#ops-86-93)。 |
| 5　模拟验收 | 03、09～14，关联 04～08、40～46、60～62、88～90 | [本机验收和广州 R5 联测](ui-acceptance-checklist.md#ops-03-09-14)。本机双 Chrome、5 个模拟会话、旧库迁移、15 小时时钟边界通过。R5 两台实体电脑分别首绑 E、F，比特忽略 F，本机恢复并核对历史和待办。[R4 记录](operations-same-account-handoff.md#r4)保留。自然计时和五台实体机并发仍待验。 |
| 6　数据规则 | 68～77，关联 16、23～29、31～34、61～65、67、88～89、93～94 | 本地提交 `bf8b368`。[原包依据、已核官网行为和待核项](operations-same-account-handoff.md#ops-68-77) · [本机模拟验收](ui-acceptance-checklist.md#ops-68-77)。差评默认排序、风险标签、待处理统计、共享范围和跨店汇总已复验。商品补查仅做离线解析。比特 R5 及广州环境未动。 |
| 7　授权与会话 | 78～85，关联 02、04～06、13～14、35～37、87、90、94 | 本地提交 `f2e1d14`。[v3.3.2 依据、已核官网行为与待核边界](operations-same-account-handoff.md#ops-78-85) · [本机模拟验收](ui-acceptance-checklist.md#ops-78-85)。已实现授权列表、网页搁置和还原。解绑仅在模拟服务开放。81～85 已验证星轨行为，极光私服规则继续待核。 |
| 8　历史与菜单 | 94、95，关联 01、07、09、13～16、35～37、43、52～54、60～61、66、80～86、91 | [原包和官网依据](operations-same-account-handoff.md#ops-94-95) · [本机验收](ui-acceptance-checklist.md#ops-94-95)。已修复四项写入问题，复验一期菜单，按原编号审查全部 95 项。原版留存和角色规则仍待核。 |
| 9　新版配套复验 | 38～57、86～87，关联 03、09～14、35～37、79～83、88～94 | [配套环境](operations-same-account-handoff.md#ops-paired-local)与[本机验收](ui-acceptance-checklist.md#ops-paired-local)。两个本机独立扩展配置和无插件浏览器共 50 项通过。实体与自然计时证据分开记录。 |

第五批联测确认比特端刷新后 F 店重新出现，网页四店数据一致。随后在开发源码中修正列表超时的重复提示和刷新成功后的残留，见[复现和回归](ui-acceptance-checklist.md#ops-r5-timeout)。原 R5 联测包保留，修正后尚未在比特端复测。

<a id="review-95"></a>

## 第八批逐项审查 · 2026-12-15（历史基线）

按当前仍需处理的主要事项归类，每个编号只出现一次。以星轨一期目标和已留存的验收证据为准。模拟解绑不代表普通服务已开放，星轨测试也无法证实极光私服行为。原表的「下一步与验收边界」保留当时的文字，最新结果看「执行进度」，例如 14 已有双机记录。

| 分类 | 项数 | 原编号 | 判定说明 |
| --- | ---: | --- | --- |
| 已完成 | 49 | 01、02、04～08、11～37、42、46、58～67、78、88、91 | 星轨一期的检查点已通过本机或既有联测，未要求重新验证线上版本。 |
| 待验证 | 24 | 03、09、10、38～41、43～45、47～57、69、86、87 | 已做本机验证或已有部分联测，仍缺配套版本、实体设备、自然计时或实际数据样本。 |
| 缺少原版依据 | 20 | 68、70～72、74～77、79、81～85、89、90、92～95 | 原表待核清单 17 项，另加 79 的同步与还原、89 的切日、93 的 CSV 范围。保留已实现部分。 |
| 尚未实现 | 2 | 73、80 | 仅指缺失的实际流程。73 已有离线解析，80 已有模拟解绑。 |

### 第八批留存的验收顺序

1. **先保留 R5 的自然计时条件。** 09、10、40、41 需核实真实经过 15 小时后的触发和去重。根据[第五批记录](operations-same-account-handoff.md#ops-03-09-14)，若 F 店期间没有其他同步，最早可于 12 月 16 日 05:00 后检查。先记录上次同步时间，不手动同步或重新首绑。
2. **另备新版模拟环境后再做跨端验收。** 38、39、43～45、47～57、86～87 按登录与引导、开关和计时、混选和导出、四项统计逐组复核。联动验证 79、80、94 时使用可丢弃的模拟库，解绑放最后。第 03 项五台实体电脑另验，不能用五个进程替代。
3. **独立收集依据。** 第 69 项等真实可核的普通差评率字段，73、80 分别等补查清单和授权规则。其余 20 项按[原表待核清单及补充记录](operations-same-account-handoff.md#ops-94-95)核实，不推定权限、留存期限或未见的接口。

<a id="review-paired"></a>

## 第九批复核 · 2026-12-16

本机使用当前源码中的插件和服务配套运行。第 38、39、47～57 项要求的配套场景已复验，合计 13 项。保留上面的第八批原判定、R4 和 R5 验收记录。

| 第九批分类 | 项数 | 原编号或依据 |
| --- | ---: | --- |
| 已完成 | 62 | 第八批的 49 项及本轮 38、39、47～57 |
| 待验证 | 11 | 03、09、10、40、41、43～45、69、86、87 |
| 部分实现 | 0 | 原编号按主要缺口归类 |
| 尚未实现 | 2 | 73、80，分别缺补查清单和实际解绑授权 |
| 缺少原版依据 | 20 | 同第八批，保留各项已能使用的部分 |

先用本机隔离配置记录健康缓存和自动同步的实际时间。03 仍需五台实体设备。09、10、40、41、43～45、87 保留实体机验证条件，R5 和广州服务保持原状。69 等可靠的普通差评率，86 等正式下载地址。其他缺证项继续按原编号收集依据。

<a id="review-photos"></a>

## 第十批复核 · 2026-12-16

复核 65、74、75、89、93，关联增补 123、124。网页版按当前筛选顺序切店，最近违规和差评各五条，全部列表不截断。主图和评价图片可放大。中好评只传数量，共享不带买家名。原站脱敏、保留规则、待办时间边界和 CSV 仍待核实，分类沿用第九批。见[交接](operations-same-account-handoff.md#ops-health-detail)与[验收](ui-acceptance-checklist.md#ops-health-detail)。

<a id="review-violations"></a>

## 第十一批复核 · 2026-12-16

复核 70、72、88、93，关联增补 108、125、126。原站 42 条中有 15 条待处理、5 条严重违规、12 条在 30 天内仍可申诉、4 条在 3 天内仍可申诉。临期和严重交集 2 条。站内勾「只看临期」保留违规时间顺序，从大盘待办进入按截止时间升序。已验证原因计数、原文、排序和截止展示，代码映射、线上补查和 CSV 保留待核。分类沿用第九批。见[交接](operations-same-account-handoff.md#ops-violation-list)与[验收](ui-acceptance-checklist.md#ops-violation-list)。

<a id="review-five"></a>

## 第十二批复核 · 2026-12-16

复核 03、09、43、45、87，关联 10、40、41、44 和增补 128、129、132、143、159。`6ff913a` 增设同机五份独立 Chrome 数据目录，各绑定一站，退出再并发登录。五个会话都能读到相同五店，泰国和马来西亚共用卖家号。另一个会话退出不影响其余四个。并发忽略和混合恢复不跨站，重新打开不提前同步。另一组本机两配置自然经过 6 小时，各自重新读取健康开关，保留原时钟与快照。详见[交接](operations-same-account-handoff.md#ops-paired-checks)和[验收](ui-acceptance-checklist.md#ops-paired-checks)。

五个配置共享一台电脑。第五批实体双机的单店联测、原始模拟会话和本批并发证据分别保留。没有用本次结果替代五台实体机、异地定时、混选、开关、手动结果或统计的验收，分类沿用第九批。

<a id="review-install"></a>

## 第十三批复核 · 2026-12-16

复核 86，关联 35、38、81、95 与增补 98。公开演示的「下载插件」打开插件官网新页。星轨开发版只读取部署时给出的公开安装页，未配置时沿用停用提示。已在独立测试浏览器复验访客、已登录演示和空账号，未访问外部安装站或下载插件。星轨正式安装页尚未发布，86 仍待验证。见[交接](operations-same-account-handoff.md#ops-first-install)和[验收](ui-acceptance-checklist.md#ops-first-install)。

<a id="review-health-display"></a>

## 第十四批复核 · 2026-12-16

复核 68、77、89，关联 69、70、72、87、93 和增补 104、122、123、126。[官网健康与评价](https://vi.91jiguang.com/tk/health)的访客演示里，选择同一家店时，顶部概览与该行差评率可能不同。美国店分别为 1.5% 和 0.9%。严重三店 6.5%，只看有未回复差评的六店 3.7%。已把已核实的样例范围、行内值和本人数据分开，不据此推断原服务的分母、时间和去重规则。分类不变。见[交接](operations-same-account-handoff.md#ops-health-display)与[验收](ui-acceptance-checklist.md#ops-health-display)。

<a id="review-csv-scope"></a>

## 第十五批复核 · 2026-12-16

93 与增补 142、153 已核对访客和已登录演示的 CSV 点击结果。原站访客提示登录，已有登录但账号尚未使用插件时改为引导安装，均未生成文件。保留正式 CSV 的字段、范围、权限和跨页待核。插件导出不变。见[交接](operations-same-account-handoff.md#ops-csv-scope)和[验收](ui-acceptance-checklist.md#ops-csv-scope)。

<a id="review-public-status"></a>

## 第十六批复核 · 2026-12-16

第 69、72 项完成。一期共 64 项完成、10 项待验证、2 项尚未实现、19 项缺少原版依据。上方第八、九批数字保留作历史对照。69 以官网七组普通率的分子分母和一个空值对照原包排序。72 已核对七站 42 条演示违规的原码和中文，同步检查申诉筛选、提示和插件双表。保留代码 0 和原有明文。

增补 140、148 同批完成。关联 23、68、70、77、88、104、123、126、137、152 更新证据。见[官网与原包依据](operations-same-account-handoff.md#ops-public-status)及[验证记录](ui-acceptance-checklist.md#ops-public-status)。[全表](operations-inventory.md#remaining)剩 100 项。未更新已交付的 R8。

<a id="review-health-flags"></a>

## 第十七批复核 · 2026-12-16

第 70、71 项完成。一期共 66 项完成、10 项待验证、2 项尚未实现、17 项缺少原版依据。第 77 项补充跨站合计和异常边界，仍缺本人普通差评率的分母。官网演示 42 条违规中待处理 15 条，30 天内到期 12 条，其中 3 天内到期 4 条。三者分别核验。

增补 100、102、120、122 同批完成，第 121 项保留账号 ACCU 依赖。见[依据](operations-same-account-handoff.md#ops-health-flags)和[验收](ui-acceptance-checklist.md#ops-health-flags)。本批结束时[全表](operations-inventory.md#remaining)累计完成 112 项，剩 94 项。之前的批次和交付包保留当时的进度。

<a id="review-groups"></a>

## 第十八批复核 · 2026-12-16

本批完成增补 107、108、126，关联一期 23、72、77、88、93。七站 42 条演示工单按类型文字归入五类。处罚分项按记录去重，保留完整原文和历史链接。一期仍为 66 项完成，未把第 93 项未验的文件导出计入本批。[全表](operations-inventory.md#remaining)累计完成 115 项，剩 91 项。见[对照说明](operations-same-account-handoff.md#ops-violation-groups)和[验收](ui-acceptance-checklist.md#ops-violation-groups)。

<a id="review-deposit-fields"></a>

## 第十九批复核 · 2026-12-16

核对[大盘和保证金的金额依据](operations-same-account-handoff.md#ops-deposit-fields)及[模拟验收](ui-acceptance-checklist.md#ops-deposit-fields)。103 已完成。大盘和币种表仅累计封店余额，店铺行区分封店和正常经营。136、138、139 沿用原状态，133、137 保留未确认部分。累计完成 116 / 206，一期 66 / 95。

<a id="review-shelved-stats"></a>

## 第二十批 · 搁置店统计和最近同步

2026-12-16 复核 79、87、90、92，关联 100、134、161、206。对照原包个人中心与[官网店铺管理](https://vi.91jiguang.com/tk/shops)的确认说明。网站在用店统计排除搁置店，店铺、违规、健康、商品、大盘及趋势同步变化。保留按站点查看历史，保证金同步和在途筛选独立。从大盘可按从未同步和超过 30 天没更新两种情况进入店铺管理，原有失败提示保留。

[交接与依据](operations-same-account-handoff.md#ops-shelved-stats) · [本机验收](ui-acceptance-checklist.md#ops-shelved-stats)。原站其他同步、还原生效时点、健康忽略及本人完整状态仍缺证据，87 新版实体跨机待验。累计 116 项，余 90 项。

<a id="review-deposit-marker"></a>

## 第二十一批 · 2026-12-16 保证金标记与撤销

[增补 136、138～141](operations-inventory-items.md)复核了[官网多店指南](https://www.91jiguang.com/guides/tk-operations-center-multi-shop)和[保证金演示](https://vi.91jiguang.com/tk/deposits)。退款不自动算作提现。未提取及部分提取可标记，人工标记可撤销，已提取无操作。两个完成状态分别筛选，按币种的已提取店数包含两者。人工标记不改变欠缴、余额、流水和退款。

仅本机模拟服务支持网页登录后保存标记。两个窗口验证旧版本被拒绝和撤销已生效但回执丢失后只读核对。原站账号权限、并发处置和后续自动提取顺序仍待证据。第 141 项保持部分实现，累计完成 116 项，剩 90 项。详见[交接](operations-same-account-handoff.md#ops-deposit-marker)与[验收](ui-acceptance-checklist.md#ops-deposit-marker)。

<a id="review-publish-groups"></a>

## 第二十二批 · 2026-12-16 发布账号分组

[增补 198](operations-inventory-items.md)在本机隔离服务按本项约定的模拟验收通过，累计完成 117 项，剩 89 项。对照[官网发布页](https://vi.91jiguang.com/tk/ads/publish)随页公开的界面和[网站更新记录](https://www.91jiguang.com/changelog?product=hub)。这是 v3.3.2 之后的网页功能。账号分组与实际授权分开计数。

核过同名账号、国家、标签、备注、批量设置、只切换筛选内的全选、取消选中和发布时挑选。后续真实连接与断开仍属 194，上传、排期、发布和结果不计入本项。见[交接](operations-same-account-handoff.md#ops-publish-groups)和[本机验收](ui-acceptance-checklist.md#ops-publish-groups)。

<a id="review-video-preview"></a>

## 第二十三批 · 2026-12-16 本机素材与封面预览

[增补 199](operations-inventory-items.md)已验标题、话题、默认首帧、影片选帧、上传图片和返回修改，累计完成 118 项，剩 88 项。195、196 改为部分实现。只在本机明确开启的发布样本中选择文件，传到回环模拟服务核对大小。素材不会写入库或交给外部服务。资产库、生成记录、远端上传和清理未接。[官网发布页](https://vi.91jiguang.com/tk/ads/publish)及[网站更新记录](https://www.91jiguang.com/changelog?product=hub)为后续网站行为，不能据此推断 v3.3.2 插件已支持发布。

见[明细](operations-same-account-handoff.md#ops-video-preview)和[浏览器验收](ui-acceptance-checklist.md#ops-video-preview)。确认预览只显示所选账号、标题、话题与封面，未生成平台发布任务。

<a id="review-video-data"></a>

## 第二十四批 · 视频数据与带图导出

2026-12-16。201 按[单项验收](ui-acceptance-checklist.md#ops-video-data)完成，累计 119 项，剩 87 项。只在本机模拟资料上验证读取与文件内容。账号授权和正式统计来源由 194 单列，未接入。没有改动 01～95 的原始范围。

- [官网发布页](https://vi.91jiguang.com/tk/ads/publish)和[后续更新](https://www.91jiguang.com/changelog?product=hub)明确跨账号统计、四个互动指标与带封面导出。限每个账号最近 2000 条，近 7 天统计使用独立的窗口数据，不能用列表累计观看量替代。
- [实现边界](operations-same-account-handoff.md#ops-video-data)保留重新连接提示和缺失值。模拟样本用本机生成封面和不可访问的示例分享链接。导出字段已核，列名、格式和缺图占位按星轨处理，未取得原站导出文件。

<a id="review-posting-time"></a>

## 第二十五批 · 发布时区与声明

2026-12-16。197 由尚未实现改为部分实现，203 仍缺足够原版依据。累计 119 项，剩 87 项。其中尚未实现的流程从 17 项降至 16 项。本机模拟排期和授权后的正式发布分别记录，不改变原 95 项进度。

- 对照[官网发布页](https://vi.91jiguang.com/tk/ads/publish)和[后续公告](https://www.91jiguang.com/changelog?product=hub)，核对 18 个时区、6 个候选时刻、当地日期、北京时间和 5 分钟至 10 天的窗口。模拟排期可在到时前取消。到期只显示未发布。
- 区分现在发、定时发和收件箱草稿。核对互动开关、推广对象和 AI 标记的本机预览。真实直发、草稿与排期回执、发布 ID 和断开后的历史仍待核。详见[交接](operations-same-account-handoff.md#ops-posting-time)和[验收](ui-acceptance-checklist.md#ops-posting-time)。

<a id="review-posting-music"></a>

## 第二十六批 · 商用音乐控件与本机试听

2026-12-16。200 改为部分实现。已完成 119 项，剩 87 项，其中 15 项尚未实现。没有把测试音当作真实曲库，也没有改变最早 95 项的范围。

- 依据[官网后续更新](https://www.91jiguang.com/changelog?product=hub)和[发布页](https://vi.91jiguang.com/tk/ads/publish)的可见控件，按国家选曲，单曲试听、换曲与移除。音乐和视频原声各为 0 至 100，均为 0 不能进入确认。
- 本机只生成模拟测试音，数值用于确认预览。真实曲目、地区授权、曲库时效和平台最终混音未核。见[实现](operations-same-account-handoff.md#ops-posting-music)与[验收](ui-acceptance-checklist.md#ops-posting-music)。

<a id="review-ads-summary"></a>

## 第二十七批 · 广告概览和日期明细

2026-12-16。183 和 186 按本机模拟验收完成，累计 121 项，剩 85 项。原 95 项的分类和待核对记录保留。

- [官网广告页](https://vi.91jiguang.com/tk/ads)和[运营中心更新](https://www.91jiguang.com/changelog?product=hub)分别核对多店 GMV Max 计划、五项指标和 v2.8 的按日走势与明细。后续官网与 v3.3.2 插件分开记录。
- 仅显式开启的本机服务可读模拟数据。四户五店共 18 个计划，支持计划筛选、排序、账户时区、跨币种显示、逐行同步时间和非 GMV Max 独立数据。真实广告户连接仍在 182，冲突及平台回执仍在 193。见[交接](operations-same-account-handoff.md#ops-ads-summary)和[验收](ui-acceptance-checklist.md#ops-ads-summary)。

<a id="review-ad-batch"></a>

## 第二十八批 · 批量调整已有广告计划

2026-12-16。184 按本机模拟回执验收完成。193 的原站授权、冲突和实际回执仍缺依据。累计完成 122 项，剩 84 项，其中 12 项尚未实现。

- [官网广告页](https://vi.91jiguang.com/tk/ads)和[运营中心 v2.5](https://www.91jiguang.com/changelog?product=hub)核对勾选计划、批量开关、日预算和 ROI 目标。一次最多改 50 个，计划详情未读、只能开关、非 ROI 出价和开关状态相同分别处理。
- 先给出本机模拟确认清单，跨页选择、取消、同号跨户、一次部分失败与结果丢失后核对均单独验证。无真实接入或投放。见[交接](operations-same-account-handoff.md#ops-ad-batch)及[验收](ui-acceptance-checklist.md#ops-ad-batch)。

<a id="review-ads-bc"></a>

## 第二十九批 · 商务中心关系

2026-12-16。185 的关系查看和权限条件通过本机模拟验收。累计 123 项，剩 83 项，部分实现 37 项。原 95 项状态未调整。

- [商务中心](https://vi.91jiguang.com/tk/ads/bc)及[官网更新 v2.8](https://www.91jiguang.com/changelog?product=hub)核对广告户、TikTok 号和店铺三个页签，区分管理员与成员。广告户按 ID 转到计划页。账号须有现有视频授权且已绑定本中心连接的广告户，才标记能挂车。
- 仅显式开启本机样例时展示关系。管理员可预览待绑定广告户，扫码和真实绑定未接入。平台授权、回执以及实际投放仍按 182、193、202 单列。见[交接](operations-same-account-handoff.md#ops-ads-bc)和[验收](ui-acceptance-checklist.md#ops-ads-bc)。

<a id="review-ad-create"></a>

## 第三十批 · 新建计划、修改、视频和素材

2026-12-16。按[网站 v2.7 更新](https://www.91jiguang.com/changelog?product=hub)与[广告页](https://vi.91jiguang.com/tk/ads)对照，187～189 通过本机模拟验收，累计 126 项，剩 80 项。原 95 项状态不变。

- 单建可选店铺、商品和投放视频，广告户按店带出。批量按每店一条、推全店商品、自动选视频，预算分别按原币填写。核对修改计划的商品范围、结束时间、其他窗口先改、回执丢失。
- 仅在显式启用的回环模拟服务验证视频授权、链接、统计和移除加回。素材提交与生效分开，20 分钟用模拟时钟核。真实连接、实际投放、平台回执仍按 182、193 核对，白号挂车与转广告另见 202。见[交接](operations-same-account-handoff.md#ops-ad-create)与[验收](ui-acceptance-checklist.md#ops-ad-create)。

<a id="review-white-video"></a>

## 第三十一批 · 白号挂商品与转广告

2026-12-16。202 从已发布视频打开新建计划、挑商品与白号视频、从已有计划添加素材均通过本机验收，累计 127 项，剩 79 项。203 更新已见的发布记录状态，不改变原分类。

- 按[官网 v2.8 更新](https://www.91jiguang.com/changelog?product=hub)、[发布页](https://vi.91jiguang.com/tk/ads/publish)和[广告页](https://vi.91jiguang.com/tk/ads)公开入口，只为具备挂车关系的已发布视频提供转入入口，收件箱草稿、传输中和失败等不开放。进入编辑、预览、取消均不创建。
- [交接](operations-same-account-handoff.md#ops-white-video)与[验收](ui-acceptance-checklist.md#ops-white-video)记录 9 条模拟历史及两种入口。真实账号、授权、挂商品回执和投放未接，真实记录的保留条件与发布 ID 仍待核。

<a id="review-rules"></a>

## 第三十二批 · 广告规则模板、试运行和记录

2026-12-16。191、192 按本机试运行与模板范围通过，累计 129 项，剩 77 项。190 已能配置条件和范围，真实执行及冲突顺序仍为部分实现。193 保留缺少原版依据。

- 按[官网规则页](https://vi.91jiguang.com/tk/ads/rules)、[广告页](https://vi.91jiguang.com/tk/ads)与[更新记录](https://www.91jiguang.com/changelog?product=hub)区分新手模板、按自己的数字生成规则和单条模板。整店与单计划按广告户和币种核对，旧户排除，大促单独选择。视频区分自动选择、手动指定、移除来源与等待生效。
- 本机不开自动检查。预览不写记录，手动试跑在同一快照独立判断，记录预计动作、失败原因和建议。保留可疑冲突与数据未知，历史示例单列，无真实回执。详见[交接](operations-same-account-handoff.md#ops-rules)及[验收](ui-acceptance-checklist.md#ops-rules)。

<a id="review-shop-remarks"></a>

## 第三十三批 · 店铺备注、头像显示和复制

2026-12-16。116 按网页显示、搜索、编辑和复制范围通过，累计 130 项，剩 76 项。见[交接](operations-same-account-handoff.md#ops-shop-remarks)及[验收](ui-acceptance-checklist.md#ops-shop-remarks)。

- 按[官网更新记录](https://www.91jiguang.com/changelog?product=hub)和[店铺管理](https://vi.91jiguang.com/tk/shops)公开表单，在星轨已明确绑定的站点旁编辑和清除备注，三项复制保留原店名和店码。已覆盖两个窗口同时保存、搁置、解约、重启和丢失回执。插件名称、快照、忽略状态不变。
- 已验网页有头像时展示，无图和坏图回退店名首字。v3.3.2 原包未见网站头像的可靠卖家来源，不上传图片、不推测接口。第 117 项仍须核实地区使用和授权。广告样例没有与本人店铺的可靠对应，不能按同名或同号串店。

<a id="review-rating-rows"></a>

## 第三十四批 · 评价明细、店铺行和汇总

2026-12-16。124 按网页商品、图片和评价抽屉范围通过，累计 131 项，剩 75 项。68、75、77、89、104、123 仅补证或补实现，未改变分类。见[交接](operations-same-account-handoff.md#ops-rating-rows)及[验收](ui-acceptance-checklist.md#ops-rating-rows)。

- [官网健康页](https://vi.91jiguang.com/tk/health)演示有一店差评 11 条、评价 184 条。「差评」和「全部评价」各显示 11 条，「未回复差评」5 条。保留中好评只传数量，不拼造明细。店铺行优先商责率，顶部单独取普通率。
- v3.3.2 的同步结果分开报告 30 天窗口内去重数和评价接口总数。星轨只在完整且可核对时附带前者。个人账号的普通差评率、服务端留存及待办时间边界仍需核实。

<a id="review-read-tools"></a>

## 第三十五批 · 运营中心的八项只读查询

2026-12-16。第 204 项从尚未实现转为部分实现。共完成 131 项，剩余 75 项，其中 4 项尚未实现。原 95 项分类未改。见[使用示例](operations-read-sample.md)、[交接](operations-same-account-handoff.md#ops-read-tools)及[验收](ui-acceptance-checklist.md#ops-read-tools)。

- 核对[公开接入指南](https://vi.91jiguang.com/api/v1/agent-guide.md)和[查询参数](https://vi.91jiguang.com/api/v1/openapi.json)，只开放本机进程内的模拟数据。数据大盘、店铺、健康、违规、商品、保证金、在途回款和判罚品牌词均可查询。
- 原站授权签发、真实账户响应和撤销时点待核。未开放网站网络接口，未使用原站密钥。

<a id="review-penalty-flow"></a>

## 第三十六批 · 有指定清单的违规商品补查

2026-12-17。73 从尚未实现改为部分实现。125、163、172 保留部分实现。累计完成 131 项，剩余 75 项，其中 3 项尚未实现。见[交接](operations-same-account-handoff.md#ops-penalty-flow)及[验收](ui-acceptance-checklist.md#ops-penalty-flow)。

- v3.3.2 以主同步确认后的服务清单为准。先处理过期、忽略、限流与身份变动，已有补查任务遇到新的健康读取要让位。只对指定模拟服务启用给定清单，未向真实商家发起详情查询。
- 用两个互相隔离的浏览器配置模拟同编号的商品和工单。网页按站点和工单展示补回的详情。一件商品对应多个工单时保留各单标题。未接原站生成清单、线上图片和服务端写回。

<a id="review-publisher-connections"></a>

## 第三十七批 · 发布账号连接、分组和旧记录

2026-12-17。194 从尚未实现转为部分实现。关联 197、198、201～203。累计完成 131，余 75，其中尚未实现 2 项。见[交接](operations-same-account-handoff.md#ops-publisher-connections)和[验收](ui-acceptance-checklist.md#ops-publisher-connections)。

- 官网发布页和[授权说明](https://vi.91jiguang.com/privacy-policy)区分发布、视频数据与广告。断开清除分组资料，已发视频保留。此处仅验证本机预设身份，不依赖卖家或广告授权。
- 两个网页同时断开，只有一个成功。重启后不会自动重连。重新连接已断开的账号没有旧备注。单独补看数据的权限不清标签。旧排期、已发布和草稿分开，未访问任何实际账号。

<a id="review-ad-connections"></a>

## 第三十八批 · 广告账户单独连接、撤销与计划隔离

2026-12-17。182 从尚未实现改为部分实现。关联 183、185、187、190、193、202。累计完成 131，余 75，其中仅 80 尚未实现。见[交接](operations-same-account-handoff.md#ops-ad-connections)和[验收](ui-acceptance-checklist.md#ops-ad-connections)。

- 依据[广告页](https://vi.91jiguang.com/tk/ads)和[授权说明](https://vi.91jiguang.com/privacy-policy)，用本机固定广告户验证一小时失效、取消、会话和选择范围。只允许单独断开选中的广告户，不推断漏选老账号会产生什么线上结果。
- 保留模拟计划和操作回执，重连不还原已作废的页面权限。断开广告户时，自动规则不再试跑该户的计划，发布账号的独立连接不变。真实授权、平台撤销和执行顺序仍未验。

<a id="review-video-sources"></a>

## 第三十九批 · 生成记录、资产库和本地文件

2026-12-17。195 按三种视频来源可选择并预览的范围完成，累计 132，余 74。196 保留部分实现，199 保留已完成，203 仍缺少原版依据。见[交接](operations-same-account-handoff.md#ops-video-sources)和[验收](ui-acceptance-checklist.md#ops-video-sources)。

- 对照[网站 2.8 发布说明](https://www.91jiguang.com/changelog?product=hub)及[发布与授权说明](https://vi.91jiguang.com/privacy-policy)。生成记录排除已删和有水印例片，标出以前发过的视频。资产库根据原始来源处理 AI 标记。个人上传由本人选择。
- 选择和核验只用本机预设记录及测试文件。保留已选视频直到新片可播放。成功换片使用新首帧，原有标题、话题不丢。未对接极光云端资产、实际生成任务、远端传输及投递。

<a id="review-selection-list"></a>

## 第四十批 · 选品列表、白牌和涨量

2026-12-17。177、178 按给定样本后的本机分页、双币及公开筛选规则完成，累计 134，余 72。175、176、179 部分实现，181 缺少依据，原 180 外链不变。见[交接](operations-same-account-handoff.md#ops-selection-list)和[验收](ui-acceptance-checklist.md#ops-selection-list)。

- 按[官网选品指南](https://www.91jiguang.com/guides/tiktok-white-label-1688-sourcing)和[运营中心 2.9](https://www.91jiguang.com/changelog?product=hub)核对九站、金额、销量差与白牌条件。九站各有 32 条本机记录，主动查询后才读。泰国可按已核类目筛选，其他站保留待接入。
- 仅在本机已登录的选品样本页展示。已验本页勾选和本机收藏，未请求真实榜单、消耗额度、查询 1688 或导出数据。真实商品跳转、品牌识别、平台汇率和收藏接口不在这两项的本机验收内。

<a id="review-selection-sources"></a>

## 第四十一批 · 国内货源与收益门槛

2026-12-17。179 保留部分实现，181 保留缺少原版依据。累计完成 134，余 72。见[货源交接](operations-same-account-handoff.md#ops-selection-sources)和[验收](ui-acceptance-checklist.md#ops-selection-sources)。

- 对照[官网选品指南](https://www.91jiguang.com/guides/tiktok-white-label-1688-sourcing)中美国站榜单、白牌、货源判断及明细四图，已验明示的前十范围、进价中位数、同款数量和收益双门槛。已知结果和手动查找均限本机预置报价。
- 不推测原站货源排序、异常价判定、运费表、税费、利润率计算及日更时刻。没有真实以图搜图、实际 1688 链接、付费查询和数据导出。

<a id="review-infringement-scope"></a>

## 第四十二批 · TK 商品页的单次检测范围和跨店提示

2026-12-17。166～168 均保留部分实现。累计完成 134，余 72。见[开发说明](operations-same-account-handoff.md#ops-infringement-scope)和[验收](ui-acceptance-checklist.md#ops-infringement-scope)。

- 无勾选时取各页的筛选结果，有勾选时只取交集。排除缺主图，保留原来的导出、下架和删除范围。已核原版历史结果和本轮成功分开，给定有效结果才可筛选。未接检测账号及配额。
- 检测证据和在售商品的编号矛盾时不产生 AI 提示。重算不重复追加同款提示，最后一个来源下架时撤掉该提示。模型、地区品牌、云端同款判定均未核，不使用模拟通过代替真实接入。

<a id="review-ignore-verification"></a>

## 第四十三批 · 忽略和移除忽略的超时核对

第 45、79、80、83、90、94 项。用户的 R5 截图里，差评管理在恢复店铺后仍显示已忽略和两处英文超时。插件现保留选择，只提示一次，并要求先刷新核对。服务对混选中缺失的店铺整组拒绝。模拟解绑、搁置和忽略在提交前会话过期时一并回滚。详见[开发交接](operations-same-account-handoff.md#ops-ignore-verification)和[验收](ui-acceptance-checklist.md#ops-ignore-verification)。

[原站更新记录](https://www.91jiguang.com/changelog)及原包可确认有自助解绑及当前商家页退出，无法确认重绑条件和保留期限。正式解绑仍未开放，待补依据的各项状态不变。已完成 134 项，剩 72 项。

<a id="review-check-recovery"></a>

## 第四十四批 · 单次检测的旧任务核对

166 按 v3.3.2 单次检测的请求号核对已有结果。隔离模拟中 6 件各查一次，安全 1、疑似违规 1、失败 1、待确认 3。再次核对只读仍待确认的 3 件。停止和会话变化不采用迟到的回执。原始待核对记录保留。与 159 的徽标复查、167 的在售归集分开。

见[回执来源与差异](operations-same-account-handoff.md#ops-check-recovery)和[验收](ui-acceptance-checklist.md#ops-check-recovery)。普通插件缺少授权与检测来源，未启用真实查询或检测。仍为 134 项完成，剩 72 项。

<a id="review-natural-time"></a>

## 第四十五批 · 自然计时和旧版升级后的回执

09、10、40、41、43 的开发期双配置在同一台电脑运行。关页满 15 小时，美国站提交一次，泰国站识别到店铺变化后保留旧记录。恢复原身份再开只更新一次。128、129 到期后七组使用同一观察时间。157、158 另等到 20 小时，泰国店首屏触发一次商品增量，再开只更新数量。未修改时钟。

R15 解压副本复验同机五配置、两类资金限流、四次评分重试与同号商品的分站提示。R6～R14 九个临时副本升级后旧任务和外观保留。137、140 另核[官网保证金演示](https://vi.91jiguang.com/tk/deposits)跨日，未据此推断本人冻结时间。详见[交接](operations-same-account-handoff.md#ops-natural-time)与[验收](ui-acceptance-checklist.md#ops-natural-time)。保留 R5 和实体跨机待办，完成 134 项，剩 72 项。

<a id="review-money-rates"></a>

## 第四十六批 · 保证金、在途与回款的估值范围

按[保证金](https://vi.91jiguang.com/tk/deposits)和[在途资金](https://vi.91jiguang.com/tk/funds)的公开演示核对。135、149～151 的网页范围已完成。按币种汇总后折算到分，显示没有汇率的币种。回款使用实际到账币种，分月标明未计入的金额范围。演示汇率仅在演示页使用。本人汇率时点和历史修正仍在 154。

另补 136～139 的折算排序、首次冻结缺值、三种补缴直达和清除筛选。137 保留本人首次冻结来源待核。详见[交接](operations-same-account-handoff.md#ops-money-rates)与[验收](ui-acceptance-checklist.md#ops-money-rates)。新增完成 4 项，累计 138 项，剩 68 项。

<a id="review-window-rates"></a>

## 第四十七批 · 近 30 天普通差评率及跨店汇总

一期 68、77 和增补 104、123 按原包及[官网健康页](https://vi.91jiguang.com/tk/health)、[大盘](https://vi.91jiguang.com/tk)的公开演示完成。本机服务读取完整的去重窗口计数，同一评价号在不同站点分别计算。分母是同一窗口全部星级的评价数。先按页面范围合计，再计算百分比。账号缺店、读取不全、计数矛盾或跨出已读窗口均不推算。没有新增买家信息或中好评正文上传。

已验证自动和手动同步后的本机读回、网页筛选、插件展示及双表导出。原站私服如何留存和处理残缺历史仍见 75、94。详见[交接](operations-same-account-handoff.md#ops-window-rates)及[验收](ui-acceptance-checklist.md#ops-window-rates)。新增 4 项，累计完成 142 项，剩 64 项。

<a id="review-health-batch"></a>

## 第四十八批 · 违规与评价共用每批 200 条上限

极光 v3.3.2 按违规优先的顺序组批，首批含分数、总数及评价窗口信息，空结果也提交一次。星轨仍按 65 仅上传中好评计数，跨店不增加买家身份和中好评正文。旧版插件或服务沿用单次提交。新版配对后只在末批通过校验时更新完整结果和触发模拟补查。

61、65 复验通过，73、75、94 的线上清单、评价必要范围、原站留存仍待核。75 改为部分实现，未新增完成项，累计完成 142 项，剩 64 项。见[交接](operations-same-account-handoff.md#ops-health-batch)和[验收](ui-acceptance-checklist.md#ops-health-batch)。

<a id="review-shop-sync-times"></a>

## 第四十九批 · 店铺最近同步、筛选和同值顺序

[官网店铺管理](https://vi.91jiguang.com/tk/shops)七家在用店的浮层逐行核对。北京时间显示最近、商品和指标三个读数，店铺取后两项中较新的时间。57 条链接的演示店没有商品同步时间。大盘和店铺筛选共用从未同步、超过 30 天的判断，独立资金时间不推进旧店。店铺排序先比较选定列，再比较最近时间、店铺和地区。保留星轨原有排序、健康状态和失败提示。

92 改为部分实现。原表要求用实际账号核对完整分类，模拟店不能证明私服何时写入指标。累计完成 142 项，剩 64 项。见[交接](operations-same-account-handoff.md#ops-shop-sync-times)和[验收](ui-acceptance-checklist.md#ops-shop-sync-times)。

<a id="review-refund-order-keys"></a>

## 第五十批 · 退款列表与订单编号

在同一份模拟响应上分别运行极光 v3.3.2 离线读取函数和星轨。优先找七种已知列表、九种明确标识，核对一层展开、六十个标量和同名候选顺序。继续只传退款所需内容。原版按 ID 结尾回退时可能拿到无关标识，星轨只接受已核实订单字段的展开或大小写形式。无法确认就保留上次退款，不清空旧记录。退款出现不等于已提取。

[保证金公开演示](https://vi.91jiguang.com/tk/deposits)的状态表为空，明细只列时间、退款单号、金额、更新时间。133 继续部分实现，140 保持已完成。累计 142 项，余 64 项。见[交接](operations-same-account-handoff.md#ops-refund-order-keys)及[验收](ui-acceptance-checklist.md#ops-refund-order-keys)。

<a id="review-keyword-import-preview"></a>

## 第五十一批 · 侵权词预览、权限和生效状态

复核[原站词库](https://vi.91jiguang.com/tk/keywords)公开演示、前端导入处理和此前普通账号表单。UTF-8 与 GBK 文件只在本地读取，可粘贴、编辑和取消。导入前显示有效、重复、跳过和分批数量，最多展开 50 条供检查。第一行表头、注释和引号内的分隔符分别处理。本人词即时生效，全局词按审核状态区分。删除由服务端再次核验。已知失败显示词条和原因，未知回执停在当批，保留后续未发数量。

169、170 的全局审核和撤销仍待核。171 的十四行顺序和筛选已复测。累计 142 项完成，64 项未结。见[交接](operations-same-account-handoff.md#ops-keyword-import-preview)及[验收](ui-acceptance-checklist.md#ops-keyword-import-preview)。

<a id="review-brand-scope"></a>

## 第五十二批 · 品牌词覆盖范围和判罚国家

按[公开判罚库](https://vi.91jiguang.com/tk/penalty-library)逐行核对 30 个词的来源、出现次数、范围和状态。先确定哪些同名分国词被全局生效词覆盖，再按国家和状态筛选。全局忽略后分国词重新可见。判罚国家与生效范围分开，已核 12 行多国提示和 3 行单国提示。重置保留排序及每页条数。星轨不根据判罚库的显示顺序改变商品风险判定。

173 的提取和线上数据仍待核。174 已复验。累计 142 项完成，64 项未结。见[交接](operations-same-account-handoff.md#ops-brand-scope)及[验收](ui-acceptance-checklist.md#ops-brand-scope)。

<a id="review-ad-history"></a>

## 第五十三批 · 广告修改历史与规则记录

按[官网授权说明](https://vi.91jiguang.com/privacy-policy)第 4、6 节和[运营中心公告](https://www.91jiguang.com/changelog?product=hub)核对。模拟计划开关、日预算、ROI 目标逐条显示原值、改后值和结果。失败与跳过另列提交值，计划随后再改也不覆盖原记录。断开期间隐藏相应广告户的历史列表，原操作编号仍可查回，重新连接能回看旧值。

规则展示记录单独按模拟时钟计时，30 天边界与历史示例分开验证。未确认操作、手动修改和规则组不按此期限清理。官网未单独列出试运行的留存期限，星轨本机试运行采用同一上限，未开启自动投放。193 从缺少依据转为部分实现，实际内测授权、冲突顺序和审批仍待核。完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-ad-receipt-history)及[验收](ui-acceptance-checklist.md#ops-ad-receipt-history)。

<a id="review-publishing-receipts"></a>

## 第五十四批 · 模拟直发和草稿记录

按[官网授权说明](https://vi.91jiguang.com/privacy-policy)第 4 节区分直发、发往收件箱与用户在 App 中发布。两种选择都需本人确认。星轨本机模拟直发区分生成视频和自选上传的 AI 标记，草稿只提示在 App 内标注。两种本机记录都有模拟发布号，只有模拟直发有模拟视频号。均未传出视频。

丢回执后按原操作编号查回，未查明前不再提交。删除单条只清除对应内容与展示编号，保留防止重放所需的操作编号。断开账号后保留历史和排期。原有可挂商品、转计划的样例另列，新建模拟记录不混入这些入口。203 从缺少依据转为部分实现。真实授权、平台返回及删除过程仍待核。完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-publishing-receipts)及[验收](ui-acceptance-checklist.md#ops-publishing-receipts)。

<a id="review-csv-scope"></a>

## 第五十五批 · 申诉期限与三页 CSV

[违规记录](https://vi.91jiguang.com/tk/violations)公开演示将临期勾选与指定截止天数分开。指定天数接受 1 至 90 天。大盘链接带截止时间排序，单独指定期限按违规时间。公开演示中 1、3、7、30、90 天依次有 1、4、10、12、12 条。保留原详情、处罚和筛选草稿。

[保证金](https://vi.91jiguang.com/tk/deposits)、[在途](https://vi.91jiguang.com/tk/funds)和违规的网页导出均传已应用的筛选与排序，不传页码或每页条数。用本机指定的无业务字段文件验证按原始字节接收、文件名、错误及失效处理。没有从原站下载文件，不据此推断列头、金额格式、行数或跨页上限。普通服务和插件导出保持原样。93 转为部分实现，142 和 153 仍为部分实现。累计完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-csv-scope)和[验收](ui-acceptance-checklist.md#ops-csv-scope)。

<a id="review-shelf-indicators"></a>

## 第五十六批 · 已搁置时间与店铺经营标签

[官网店铺演示](https://vi.91jiguang.com/tk/shops)切换「已搁置」后可查看北京时间。英国店的 133 条链接、SPS 4.3 和健康分 93 不计入在用 7 店的 265 条链接和健康统计。星轨保持同一授权下的站点一起操作，网页只显示本次搁置的实际时间。还原后清除，旧数据没有时间也能还原。第 79 项改为部分实现。保证金继续同步有官网提示，其余同步范围和恢复时点仍待核。第 87 项保留实体机待验。

第 121 项区分每日额度与违规提醒。演示中的 20 单店在限单筛选内，200 单店在正常经营内。菲律宾店的二审与限单提示均可核对工单号和申诉状态。只根据本站已核记录展示，ACCU 仍只采用演示例子。累计完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-shelf-indicators)与[验收](ui-acceptance-checklist.md#ops-shelf-indicators)。

<a id="review-silent-pages"></a>

## 第五十七批 · 预检后的商品分页与手动优先

第 156 项已用隔离浏览器和本机服务实际等待 60 秒。两次同站预检只读一份，先读首屏，再按返回页长同时读至多两页。泰国模拟店第 3 页先到，仍按 1、2、3 的顺序保存 5 件。美站读取首屏时让位给手动操作，未写数量或商品。实际商家页面仍无授权读取入口。

第 157、158 项复验空店、9,999 件整表、10,000 件只登记数量。换账号、切店、重复、断页和撤权都不能用半张表覆盖旧数据。静默流程遇到手动旧回执即停，原有手动查询和增量提交保留。完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-silent-pages)与[验收](ui-acceptance-checklist.md#ops-silent-pages)。

<a id="review-reply-states"></a>

## 第五十八批 · 未回复差评与健康页排序

第 89 项由缺少原版依据改为部分实现。官网演示可核对未回复的店数、评价明细和全部回复时的提示，尚无法确认本人数据的跨日规则。第 123、124 项补齐八种健康页排序链接。按差评数排序时，同数再看普通差评率。评价抽屉按站点内的评价编号去重，保留旧记录与原有分页。

第 75 项更正。原包提交各星级记录，原站如何保留明细尚未核实。星轨继续只共享一二星明细和各星级统计，未增加买家信息或中好评正文。第 76 项仍待原服务返回范围。累计完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-review-replies)和[验收](ui-acceptance-checklist.md#ops-review-replies)。

<a id="review-funds-shop"></a>

## 第五十九批 · 保证金直达与回款明细

复核 115、137、138、141、151、152、154。英国已搁置店从在途进入保证金，能查看两条流水与一张退款单。只带唯一店号直达时也包含已提取店铺。只带名称不选店。补缴快捷入口优先进入补缴范围，站点键和明确的提取筛选保留。回款逐笔核对到账币种和结算币种。

原站本人汇率、历史修正和冻结来源仍待核，不扩大数据范围。累计完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-funds-shop-links)和[验收](ui-acceptance-checklist.md#ops-funds-shop-links)。

<a id="review-read-todo"></a>

## 第六十批 · 助手查待办与明细

204 仍为部分实现。官网[接入指南](https://vi.91jiguang.com/api/v1/agent-guide.md)列出大盘的 `todo`。保留旧 `pending`，查违规临期和保证金补缴使用网页口径。模拟查询注明各项同步时间。模拟限流回传剩余次数与等待时间，未知参数不回显。

同时验证 89、93、123、138 和 152 对应网页与只读查询的范围。只读账户真实返回和授权撤销时点无新证据。累计完成 142 项，未结 64 项。见[使用说明](operations-read-sample.md)、[交接](operations-same-account-handoff.md#ops-read-todo)及[验收](ui-acceptance-checklist.md#ops-read-todo)。

<a id="review-time-receipts"></a>

## 第六十一批 · 模拟排期核对

197 仍为部分实现。R18 中新建排期的请求可能晚于刷新返回，仅看空列表会误判。现在用原编号核对创建和取消。核对先到时停用原编号，刷新和切换外观都不重发。保留 18 个时区、5 分钟至 10 天的原校验和已有排期。

这是星轨模拟环境的防重复保护。真实平台的排期接收、执行与回传待核，未对外上传或发布。累计完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-time-receipts)及[验收](ui-acceptance-checklist.md#ops-time-receipts)。

<a id="review-login-access"></a>

## 第六十二批 · 首次登录与跨页授权

36、37 复核已有登录与单向交接。未授权时说明需要浏览器确认，允许后才会提交。等待期间另一个页面登录或退出，本页先前的申请失效。登录请求排队时再次检查当前账号，保留先完成的登录。实际授权仍由浏览器控制。

83、86 继续待核。星轨模拟网页和插件仍可分别退出。只在本机新配置核对等待状态和无请求，允许、拒绝及晚到的授权答复使用模拟操作。未确认极光两端退出联动和星轨正式安装页。完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-login-access)与[验收](ui-acceptance-checklist.md#ops-login-access)。

<a id="review-list-numbers"></a>

## 第六十三批 · 页码跳转

93、113、142、153、162 补核八张表。店铺、健康、违规、保证金、在途、商品、关键词和品牌词可按数字跳页。公开演示的 42 条违规为 20、20、2 条，改每页 50 条回首页。208 件商品从第 1 页到第 11 页逐页核对，另筛出 112、125、147 件，确认 7 页全显，8 页起只保留首尾、当前页和相邻页。筛选、排序和历史链接继续保留。大盘与选品各用原有控件。

分页不推断导出范围。原 CSV 仍缺文件样本。完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-list-numbers)与[验收](ui-acceptance-checklist.md#ops-list-numbers)。

<a id="review-sample-sheets"></a>

## 第六十四批 · 模拟店星轨样表

用户明确允许为 93、142、153 增加星轨自定样表。仅本机预设模拟店允许下载。按钮、文件名和首列标注「星轨样表」。按页面已应用的条件和排序输出全部匹配记录，未提交的草稿不生效。末页只剩 2 条时可导出整组 42 条。保证金筛美元 6 店，在途筛美元 1 店。店铺、备注、绑定或会话变化时先停止下载。

三项均保留部分实现，不能据此推断极光导出列、金额格式或跨页规则。完成 142 项，未结 64 项。见[样表说明](operations-same-account-handoff.md#ops-sample-sheets)和[验收](ui-acceptance-checklist.md#ops-sample-sheets)。

<a id="review-finance-order"></a>

## 第六十五批 · 资金排序和店铺识别

112、136、137、140、141、152 关联一期 69、91、93。官网演示核实币种表与店铺表互不影响，保证金流水和退款单可分别排序和复位。星轨修正了重排第二张表会清掉第一张表排序的问题。收起一家回款，其他已展开店铺继续保留。已核对健康和店铺的常用列。大盘继续保留星轨原有的店铺概览。

按钮按店铺原名识别，店名和明细标题优先显示备注。冻结时间来源与原站人工标记权限仍待核，原 CSV 不据此改状态。完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-finance-order)与[验收](ui-acceptance-checklist.md#ops-finance-order)。

<a id="review-violation-advice"></a>

## 第六十六批 · 违规详情的建议与申诉标记

50、72、88、93 关联增补 125、126、172。逐条打开官网演示三页 42 条记录，核对 18 种代码对应的 5 组材料、处理方式、违规对象和可申诉标记。申诉中的 3 条显示源标记「是」，同时提示等平台结果。保留待处理 15 条、未来 30 天可申诉到期 12 条、其中 3 天内 4 条。

建议限定已核实的组合。演示样本和账号数据分开，不根据标题、对象编号或处罚猜测商品。原站补查清单待核，125 保留部分实现。完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-violation-advice)与[验收](ui-acceptance-checklist.md#ops-violation-advice)。

<a id="review-violation-shop-search"></a>

## 第六十七批 · 违规记录的店铺检索

93 关联 115、117、125、126。公开演示按备注和原名分别命中同一批记录，也能查长店铺号。ShopCode 仍用于选店。六页看店名菜单时均可跳转到其余五页。星轨原先从菜单进入本页单店的动作移至店铺信息旁。

验收覆盖同号跨站、空结果、手动改备注、浏览器回退和未提交的输入。模拟店按已提交的关键词下载全部匹配页。原 CSV 和地区字段用途仍待核。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-violation-shop-search)与[验收](ui-acceptance-checklist.md#ops-violation-shop-search)。

<a id="review-brand-proof"></a>

## 第六十八批 · 品牌词范围和判罚国家

关联 73、93、125，更新增补 163、164、165、172、173。复查官网侵权商品，9 件未违规、7 件已违规。5 件有品牌词来源，共 12 张工单。词适用的范围和工单所属国家分开显示。未做整店同步的商品保留判罚来源。

公开演示的 6 张图文比对工单中有 4 张超出 2.6 公告所列类别，仅用于访客样例。服务仍按公告三类核取已给证据，不据此猜测私服筛选、提取模型或匹配阈值。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-brand-proof)与[验收](ui-acceptance-checklist.md#ops-brand-proof)。

<a id="review-fingerprint-status"></a>

## 第六十九批 · 全部商品的主图指纹

关联 156、157、160，更新增补 158、159、161、162、164。官网公开演示在架 208 件、已下架 11 件。其中已算 186、待重算 14、未算 13、纯色图 6。按站点、上下架及店内默认顺序逐条对照。主图状态不改变风险结果或检测件数。

按 v3.3.2 原包字段和当前星轨服务接收规则核验旧缓存。算法已更换或缓存字段不完整时，在获准进行的商品同步中按图片重新计算。一张图失败不影响其他记录。真实判同阈值、云端检测和静默授权仍待核。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-fingerprint-status)与[验收](ui-acceptance-checklist.md#ops-fingerprint-status)。

<a id="review-funds-card-rates"></a>

## 第七十批 · 演示回款的到账时点与三卡汇率

更新 135、148～150、152、154，关联 137、145～147、151、153。按[官网在途资金](https://vi.91jiguang.com/tk/funds)公开页面逐店核对 85 笔金额和到账时间。包含搁置、不含搁置、只看搁置三种范围，三张卡分别列出八、七、一种参考汇率。只筛币种时卡片保持汇总口径。人民币到账值不重复折算。

原星轨样例取自多次打开的页面，分钟精度会影响月初归属。现按各笔与演示时刻的实际间隔生成，按北京时间验月初前后 1 毫秒。保证金按日变化的样例沿用原时分。本人取价、留存、修正和去重未确认，154 继续待核。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-funds-card-rates)与[验收](ui-acceptance-checklist.md#ops-funds-card-rates)。

<a id="review-keyword-drafts"></a>

## 第七十一批 · 词库和判罚库的检索、权限与页长

更新 169～171、174，关联 162、172、173。按[官网侵权词库](https://vi.91jiguang.com/tk/keywords)和[判罚库](https://vi.91jiguang.com/tk/penalty-library)核对输入后直接切换条件、回车提交和重置。切换下拉、状态、排序或每页数量时，列表使用已提交的词，草稿仍在输入框。重置清空搜索，保留页长。判罚库每页 50、100、200 个。星轨旧地址带每页 20 个时继续支持。

本人标记取自服务归属。全局词审核和撤销流程继续待核，未从演示按钮推断写权限。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-keyword-drafts)与[验收](ui-acceptance-checklist.md#ops-keyword-drafts)。

<a id="review-sample-freshness"></a>

## 第七十二批 · 星轨样表的分项时间和跨页导出

更新 93、142、153，关联 129、132、133、146、152。用户仅授权本机模拟店按当前筛选导出星轨样表。用 203 条独立样例筛出 201 条，按每页 20、50、100 条从最后一页导出。分别按三张表的顺序验证，不纳入另外两条，也不套用尚未提交的输入。

资金样表与网页共用分项状态。账户和流水各有时间，摘要和回款各有时间。只读到回款时保留已知的到账金额和回款同步时间。未读、读取失败、跳过和沿用以前的结果分别说明。保留零额、四位小数和原币。原版 CSV 仍缺原件，三项继续部分实现。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-sample-freshness)和[验收](ui-acceptance-checklist.md#ops-sample-freshness)。

<a id="review-store-list"></a>

## 第七十三批 · 店铺管理主表与筛选

更新 112、113、117、119、121、122，关联 79、87、92、118、120。按[官网店铺管理](https://vi.91jiguang.com/tk/shops)公开演示核对顺序、标签、已搁置列表、评分颜色与保证金提示时间。登录和访客默认都是八列。星轨保留「显示成长和同步明细」，展开后可查原来的六列。统计仍按在用店铺计算。

原包 v3.3.2 能核到评分范围、基础地区和受益人地区字段，未确认实际 ACCU 来源及地区数据的必要性。只在演示中显示已知示例。访客搁置和还原只显示登录引导，未执行原站写入。真实搁置期间其他同步范围、跨机覆盖数继续待核。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-store-list)和[验收](ui-acceptance-checklist.md#ops-store-list)。

<a id="review-health-list"></a>

## 第七十四批 · 健康与评价主表、筛选和明细

更新 68、77、89、104、123、124，关联 74～76、112、113。对照[官网健康与评价](https://vi.91jiguang.com/tk/health)未登录演示。严重违规、未回复和选店联动，六卡按当前组汇总。美国示例店顶部差评率 1.5%，行内 0.9%。已选未回复店时，菲律宾店详情仍先显示全部 11 条差评，可切换至 5 条未回复。选择已搁置英国示例店无匹配结果。

保持星轨登录店的历史记录、部分读取说明和买家信息限制。站点、搜索、同步状态和排序保留在「更多筛选」。原站本人账号的跨日待办边界、各星级留存、买家遮盖和实际返回上限继续待核。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-health-list)和[验收](ui-acceptance-checklist.md#ops-health-list)。

<a id="review-publishing-scope"></a>

## 第七十五批 · 断开账号后的统计和历史

复核 182、194、201、203、206，关联 184、191、193、197、198。依据[官网隐私政策第 4、6 节](https://vi.91jiguang.com/privacy-policy)区分账号资料、临时统计、历史发布记录、广告数据和自动规则日志。模拟断开泰国账号后，旧页不能用原先 4,450 名粉丝搭配余下 11 条作品。美国账号单选仍为 850 名粉丝。带图导出逐页核对，最后一页、汇总或连接变化都会停止下载。重新读取时若原选账号已断开，等待手动选择。

政策关于服务端缓存的说明不能推出浏览器页面的刷新周期。模拟统计按需生成，未接平台令牌或撤销接口。真实账号断开、排期、注销与分项删除后的历史仍待核，206 保留原状态。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-publishing-scope)和[验收](ui-acceptance-checklist.md#ops-publishing-scope)。

<a id="review-home-risk"></a>

## 第七十六批 · 风险大盘和明细

复核 105、106、110、159、163、167，关联 70、76、77、126。[官网访客大盘](https://vi.91jiguang.com/tk)与[侵权商品](https://vi.91jiguang.com/tk/products)显示在售 12 件、下架 4 件、检测 219 件，在售中判罚 7 件。星轨保留判罚数，补上另外两项。用站点内已取得的结果合计，判罚和检测分开，未知不记为零。

对照[近 7 天新增违规](https://vi.91jiguang.com/tk/violations?days=7)从大盘实际进入列表。原有 12 条是特定时段的演示值。用隔离访客页分别在北京时间 10:05:59、10:06:00、13:26:59、13:27:00 观察到 13、12、12、11 条。核对 42 条演示的发生时间与次日首条。仅访客示例使用已核实的分钟规则，登录后真实时间戳不舍入。检测服务、判罚清单和实际回流仍待核。完成 142，未结 64。详见[交接](operations-same-account-handoff.md#ops-home-risk)与[验收](ui-acceptance-checklist.md#ops-home-risk)。

<a id="review-demo-deadlines"></a>

## 第七十七批 · 违规申诉期限

复核 70、88、93、101、110、125、126。在隔离访客页重开[官网申诉清单](https://vi.91jiguang.com/tk/violations?dueDays=7&sort=deadline)，北京时间 17:59:59 与 18:00:00 的七天内结果分别为 10 和 11 条。次日重开为 10 条。一天、三天、三十天内分别为 1、4、12 条，待处理 15 条含审核中 3 条。

逐条核对 42 个日期栏，其中 6 个无日期。临期四条中，越南一条在 04:00、菲律宾一条在 07:00、泰国两条在 18:00 换日。以上仅表示访客示例的显示变化。合成时刻只供演示计算，列表、提示、详情和最近违规不显示推算的钟点。登录快照仍按源时间。原版导出和账号侧未核事项保留。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-demo-deadlines)与[验收](ui-acceptance-checklist.md#ops-demo-deadlines)。

<a id="review-example-days"></a>

## 第七十八批 · 评价时间和再次打开的分类

复核 75、89、104、123、124，关联 74。[健康与评价](https://vi.91jiguang.com/tk/health)的七家演示店合计 40 条差评，其中 18 条未回复。选「只看有未回复差评的店」会筛到 6 家，合计 39 条差评，其中仍有 18 条未回复。按店比对最近五条和完整明细，在北京时间晚间和次日凌晨核对日期、星级及回复。

首次打开显示差评。切到未回复差评或全部评价后，关掉再开、筛店、仅切换店铺摘要不清除原选择。打开另一店的评价、离开健康页或重载都从差评开始。星轨不保存买家身份，不调整跨店上传范围。本人账号跨日和原服务对中好评的保留范围仍待核。完成 142，未结 64。详见[交接](operations-same-account-handoff.md#ops-review-example-days)和[验收](ui-acceptance-checklist.md#ops-review-example-days)。

<a id="review-health-columns"></a>

## 第七十九批 · 同店最近违规和差评并排查看

复核 67、123、124，关联 72、89、125。在[官网健康页](https://vi.91jiguang.com/tk/health)打开访客示例的「详情」。直接比对 1024 与 1025 像素两端，最宽 980 像素的居中窗口在后一宽度开始并排展示两组记录。更窄时先看违规，再看差评。点击「看全部评价」从右侧展开，最宽 560 像素。

沿用星轨的深浅色、标准与紧凑密度和已有键盘操作。保留原有分项同步时间、处罚详情、编号、分页和未知回复状态。浏览器复测 320 至 1440 像素。不变更上传字段和审批逻辑。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-health-columns)和[验收](ui-acceptance-checklist.md#ops-health-columns)。

<a id="review-list-pages"></a>

## 第八十批 · 五张长表分页和键盘操作

复核 67、93、113、142、153。原站访客模式下，滚动[店铺](https://vi.91jiguang.com/tk/shops)、[健康](https://vi.91jiguang.com/tk/health)、[违规](https://vi.91jiguang.com/tk/violations)、[保证金](https://vi.91jiguang.com/tk/deposits)、[在途](https://vi.91jiguang.com/tk/funds)列表时分页跟随表格下缘。星轨保留筛选条、页长、原页码与返回焦点，支持触屏横向滚动。视口低于 540 像素时分页随文档滚动，避免遮挡末行。

三种星轨样表仍只允许本机模拟店按当前已应用筛选导出，原版 CSV 内容、格式和范围待核。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-list-pages)及[验收](ui-acceptance-checklist.md#ops-list-pages)。

<a id="review-funds-expanded"></a>

## 第八十一批 · 在途回款和列表条件

复核 151、152、153。在[官网在途资金](https://vi.91jiguang.com/tk/funds)同时展开菲律宾、美国两家示例。切换升降序保留两家，只筛菲律宾显示一家，切到越南时均隐藏，恢复全部币种后显示原两家。改为每页 50 家仍保留两家，重载网页后收起。

星轨只在同次列表内保留已核对的明细，按店铺站点匹配。切换列表条件不会重读明细。手动收起会移除该店记录，再次打开时另行核对。星轨样表仅限本机模拟店，原版 CSV 继续待核。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-funds-expanded)及[验收](ui-acceptance-checklist.md#ops-funds-expanded)。

<a id="review-finance-detail-columns"></a>

## 第八十二批 · 资金明细列与跨页店名菜单

复核 67、115、137、140、152。对照[官网保证金](https://vi.91jiguang.com/tk/deposits)的访客示例，抽屉靠右，宽度不超过 960 像素。保证金、支付、手续费及退款金额靠右。负的保证金金额、成功、失败和待处理各有标识。两笔同额提现分别核对，仅成功的一笔标记提取。[在途资金](https://vi.91jiguang.com/tk/funds)的到账和结算金额也靠右，汇率靠左。

逐一核实店铺、健康、违规、保证金、在途和侵权商品的店名菜单。跨页入口按原站显示为「保证金」与「在途资金与回款」。另行保留星轨既有的「本页只看这家店」。未使用原站账号、真实商家或原站导出。本人店铺的首次冻结时间来源仍待核。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-finance-detail-columns)和[验收](ui-acceptance-checklist.md#ops-finance-detail-columns)。

<a id="review-legacy-fields"></a>

## 第八十三批 · 旧评价回包与共享导出

复核 74、75、94。原包按 200 条分批提交各星级。[官网健康与评价](https://vi.91jiguang.com/tk/health)演示中可见部分遮盖后的买家名，七家店展示 40 条一二星。仅凭演示无法确定姓名遮盖规则、上传依据或原站服务留存方式。星轨延续现有共享范围。保留本店已有查看和导出，跨店只收发一二星明细和计数，不新增买家姓名字段。

为模拟旧库及旧服务，构造了含额外姓名、内嵌对象、非字符串图片和高星评价的记录。修复前复现三处多余字段。修复后网页、两套设备、再次绑定的回包、插件列表和共享导出沿用同一组字段。读取不改旧记录，失败时保留此前有效值。混入其他星级时不使用无法核对的总数计算差评率。只验证结构化字段，不推断自由文本、图片或链接内容。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-review-sharing)和[验收](ui-acceptance-checklist.md#ops-review-sharing)。

<a id="review-mobile-menu"></a>

## 第八十四批 · 窄屏导航与大盘待办

复核 86、95～98、100、205。用独立访客窗口看[官网大盘](https://vi.91jiguang.com/tk)。1024 像素宽时左上角有「展开菜单」，1025 像素恢复桌面布局切换。展开后有大盘、介绍、四组入口、独立货盘与插件同步说明。点遮罩或选中站内页可收起。此次官网只验了访客，员工权限和登录后的窄屏布局仍待原版证据。

星轨宽窄共用菜单，访客保留 13 个站内入口，已登录保留 15 个，货盘单独打开。主题、密度和账户操作留在页头。星轨沿用 Esc 关闭和焦点返回。390 × 844 下首屏能看到五条待办和两张店铺卡。三天与三十天两个入口分别复测，开关菜单不清空筛选草稿。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-mobile-menu)和[验收](ui-acceptance-checklist.md#ops-mobile-menu)。

<a id="review-session-overview"></a>

## 第八十五批 · 列表读取期间退出、到期或重登

复核 03、81～85。极光 v3.3.2 对登录响应检查发起时的账号状态和请求顺序，界面读取服务返回的到期时间。原包 5 分钟是登录校验缓存，不能据此推算网站或插件的登录期限。R24 同机复验两套插件和不装插件的独立浏览器。网页没有会话时可以看公开示例，星轨登录后可读两家模拟店。

本机构造查询中途退出、同设备重登、跨过会话期限和插件已换账号四种情况。服务在返回概览前检查发起该请求的会话，插件在返回列表前也核对登录。已验其他有效会话仍可见原店。星轨维持网页 24 小时、插件 7 天及单向交接。原站的期限、免登与已授权数据范围待核，实体五机待验。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-overview-session)及[验收](ui-acceptance-checklist.md#ops-overview-session)。

<a id="review-manual-receipt"></a>

## 第八十六批 · 手动同步回执与条数

复核 04、08、12、40、44、61、65、94。极光 v3.3.2 在请求成功且明确未跳过时显示违规数，再刷新列表。星轨保留不完整结果与真实零条的区分，只有明确保存且违规读取完整才显示条数。首次绑定单独核对店铺，无法确认绑定时不继续同步。

本机模拟服务分别提交一条违规，以及 400 条违规和一条差评共三批。服务保存后故意丢弃最终回复。插件没有报成功，没有推进上次成功时间，没有自动再提交，刷新能看到新记录，其他站点不变。仅列表刷新失败时保留已经收到的成功信息。实体跨机仍待验，原站历史覆盖与留存待核。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-manual-sync-receipt)和[验收](ui-acceptance-checklist.md#ops-manual-sync-receipt)。

<a id="review-intro-demos"></a>

## 第八十七批 · 功能介绍三主题

增补 99 原先只验了三段文字、示例数字和经纬网。对照[公开介绍](https://vi.91jiguang.com/tk/intro)，补总览两张可点的摘要卡、六个示例站点和全球视角、店铺安全四步演示、保证金三币种与美元冻结占比。原版插件 v3.3.2 与官网当前演示分开记录，未增加任何商家请求。

复核 86、91。默认收起全站菜单，展开后沿用原导航和登录状态，回到大盘保留布局。原有绑定与同步指引留在演示下方。已验 320 至 1440 像素宽度、深浅色、键盘和减少动态效果。86 的正式安装地址及人工授权仍待验。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-intro-demos)和[验收](ui-acceptance-checklist.md#ops-intro-demos)。

<a id="review-refund-fields"></a>

## 第八十八批 · 退款单字段与旧资金记录

复核 94、133、137、140、145、154。用同一批模拟退款调用 v3.3.2 的独立读取器和星轨。单号、金额、币种、创建和更新时间现在都限于首层展开后的前 60 个值。金额在第 60 位、币种在第 61 位时，仅保留金额。无关数组无法用范围外的退款信息成为有效退款单。

旧库在返回网页时只选需要的字段，列表不带流水、退款和付款单号。明细保留原始观察时间和已核单号，未确认的回款不进摘要。原记录未改。其他单号、本人首次冻结、换汇来源和原站历史仍待核。完成 142，未结 64。见[交接](operations-same-account-handoff.md#ops-refund-fields)和[验收](ui-acceptance-checklist.md#ops-refund-fields)。

<a id="review-detail-session"></a>

## 第八十九批 · 明细加载期间退出或到期

接续第八十五批。网页与插件在返回概览、资金明细、商品、授权状态和徽标前都要确认发起请求的登录仍有效。模拟店样表保持筛选范围。本机单独提供测试文件的验收也覆盖了最后一次校验期间刚好到期的情况。读操作不延长原会话。

星轨打断旧请求时，其他已登录设备仍可用。原站免登、退出联动、时限和真实回流没有新增证据。未改变提交、待核对历史和登录方式。仍为 142 项完成、64 项未结。见[交接](operations-same-account-handoff.md#ops-detail-session)和[验收](ui-acceptance-checklist.md#ops-detail-session)。

<a id="review-shop-changes"></a>

## 第九十批 · 绑定或同步提交时登录到期

已用模拟店验证网页退出、插件同设备重登和数据库处理期间到期。原绑定请求不再新增站点或修改店名。已经忽略的店铺即使提前跳过读取，登录到期也会撤回本次新增的站点关联。尚在处理的健康统计和商品分批不受过期开关干扰。

分项同步的预约和保存、商品分批上传和完成、个人词增删导入均在提交前核对原登录。已确认的旧记录不改，未确认的回执仍须核对。完成 142 项，未结 64 项。正式解绑、原版续期、跨机计时与私服规则继续待核。见[交接](operations-same-account-handoff.md#ops-late-shop-changes)和[验收](ui-acceptance-checklist.md#ops-late-shop-changes)。

<a id="review-linked-product-warning"></a>

## 第九十一批 · 跨店同款与检测来源

按[官网更新记录](https://www.91jiguang.com/changelog)的 v3.1 同款说明和[侵权商品演示](https://vi.91jiguang.com/tk/products)的标签调整。网页原因栏显示「AI检测」，跨店提示另注明「其他店铺同款」。插件继续保留原有原因。另一店未重新检测时，不增加已检测数，不复制来源店的等级、检测时间或判罚。

商品或店铺编号冲突时，旧检测与比对样本不再进入列表、大盘或插件徽标。独立核实的本店判罚和有效标题命中仍保留。真实判同、云样本和检测服务待核。仍完成 142 项、未结 64 项。见[交接](operations-same-account-handoff.md#ops-linked-product-warning)和[验收](ui-acceptance-checklist.md#ops-linked-product-warning)。

<a id="review-sample-download"></a>

## 第九十二批 · 首次下载星轨样表期间的账号与列表变化

用户授权的保证金、在途资金和违规记录样表只向本机指定模拟店开放。先加载导出组件，再核对原登录和展示数据，核对通过后立即生成文件。仍只核对一次，按已应用条件与顺序导出全部匹配页。切换账号、店铺信息变化、退出或原列表被替换时，旧文件不再下载。

原版 CSV 文件列、格式和范围仍待核，93、142、153 保留部分实现。仍完成 142 项、未结 64 项。见[交接](operations-same-account-handoff.md#ops-sample-download)和[验收](ui-acceptance-checklist.md#ops-sample-download)。

<a id="review-selection-quotes"></a>

## 第九十三批 · 选品改价、货源与收藏

复核原包 P7、P8 和[官网指南](https://www.91jiguang.com/guides/tiktok-white-label-1688-sourcing)。本机模拟榜单不再把原售价下的利润用于改价后的商品。同一商品仅销量或收藏变化时，仍能查看本张表内已查过的货源。重新登录、切站或重置后不带回其他列表的手查结果。

登录在新增或取消收藏期间到期时，撤销本次变更，保留已有收藏和其他站点的记录。只验证本机模拟，未在原站查询、收藏或导出。仍完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-selection-quotes)和[验收](ui-acceptance-checklist.md#ops-selection-quotes)。

<a id="review-penalty-login"></a>

## 第九十四批 · 处罚商品补查与设备登录

复核原包 P10。模拟服务等到店铺可用才返回补查对象和工单，期间原设备登录到期就停止。写入多件时每保存一件都复核，最后一件保存时到期也整批撤回，不把未保存的商品当作已补查。未启用模拟清单的服务保持关闭。

线上待补条件、身份校验与真实商品详情继续待核，73、125、163、172 保留部分实现。仍完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-penalty-login)与[验收](ui-acceptance-checklist.md#ops-penalty-login)。

<a id="review-sample-grants"></a>

## 第九十五批 · 广告账户确认、视频和封面接收

[广告页](https://vi.91jiguang.com/tk/ads)提示一小时内完成连接。星轨模拟确认期间超过时限，或者原登录在断开时到期，保留原账户和版本。重新登录不能接管此前的确认。获取候选账户或在[发布页](https://vi.91jiguang.com/tk/ads/publish)传完视频和封面后，也要核实原登录仍有效。

仅本机模拟。原站会话时限、实际授权、远端接收和清理待核。复查 84、182、193、196、199，仍完成 142 项、未结 64 项。见[交接](operations-same-account-handoff.md#ops-sample-grants)和[验收](ui-acceptance-checklist.md#ops-sample-grants)。

<a id="review-transit-values"></a>

## 第九十六批 · 在途估值、回款归月和样表

复查极光 3.3.2 P4 原币字段及[官方在途资金演示](https://vi.91jiguang.com/tk/funds)。用页面菜单切换三种排序，核对 8 家店的次序与金额。北京时间 2026 年 12 月 18 日 00:28，在途合计 111,043.10 元，本月 51,539.81 元，上月 91,045.54 元。示例到账时刻随观察时间移动，复核时两边要使用同一时刻。

星轨单店人民币估值只舍入一次，同币先合计再折算。样表保留原币、符号和精度。真实取价、历史修正和原版 CSV 继续待核，完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-transit-values)和[验收](ui-acceptance-checklist.md#ops-transit-values)。

<a id="review-final-marker-session"></a>

## 第九十七批 · 保证金标记、发布账号与登录交接

核对 37、82～85、141、194、197、198、203。星轨仅在本机模拟店演练提取标记及撤回。在原页面登录到期的情况下，两种操作都不改标记版本、流水或其他站点。账号国家和标签整批保留原值。排期、取消、草稿、直发、删除和断开同样按原登录核对。

星轨网页向未登录插件单向交接。发出、接收和保存后均核对网页登录与交接码期限，迟到时保留原设备和进行中的同步。极光端反向免登、退出联动、登录期限、线上标记与平台授权继续待核。

完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-final-marker-session)和[验收](ui-acceptance-checklist.md#ops-final-marker-session)。

<a id="review-metric-backoff"></a>

## 第九十八批 · 分项等待时间和跨窗口保存顺序

复核 128、129，关联 09、10、40。极光 v3.3.2 在本地保留各项成功和重试时间。星轨的分项失败另有服务回执。修正商家读取已经失败、回执因另一端抢先保存或页面切换而中止时，原店下一次首屏会过早再读的问题。

原店外层遇限流时，本组和本轮后续到期组等一小时。普通失败只推迟本组。已成功的组、尚未到期的组和其他站保持原样。未收到确认的成功结果不会记作已同步。原服务留存和实体机仍待验。

完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-metric-backoff)和[验收](ui-acceptance-checklist.md#ops-metric-backoff)。

<a id="review-read-input"></a>

## 第九十九批 · 只读助手输入与列表范围

复核 204，关联 66 及总表 14、29、30、32。对照极光公开接入指南与八项 GET 参数说明。星轨内置助手与本机只读请求均拒绝显式空关键词、国家、地区、标签或违规原因。漏传筛选仍采用原默认值。资金明细必须原样传回相配的店铺与站点，DEMO 示例保留。

本机以同一批模拟记录比对 250 组排序、筛选和截止时间。未访问真实查询接口，未取得实际账号的响应字段。

完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-read-input)和[验收](ui-acceptance-checklist.md#ops-read-input)。

<a id="review-signed-menu"></a>

## 第一百批 · 登录后的窄屏菜单

复核 95、205。原官网使用同一已有账号，未绑定店铺。390 × 820 下的窄屏菜单显示店铺、风控、选品与货源、广告与视频四组。最后一组含 TikTok 广告、自动规则、发布到 TikTok 和商务中心。保证金、在途、侵权商品和独立货盘有「新」，广告有「内测」。

星轨核对两种身份、四组及所有入口的名称、地址、角标与顺序。没有直接查看员工账号，不能由一个演示账号推断其他角色权限或数据范围。

完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-signed-menu)和[验收](ui-acceptance-checklist.md#ops-signed-menu)。

<a id="review-observed-17-20"></a>

## 第一百零一批 · 重登后原定时与分项重试

复核 03、09、10、40、41、43、128、129、159。R17、R18 和 R20 均在同一台电脑使用两个独立浏览器配置。美、泰两站各登录后退出并重登，沿用首次的 900 分钟安排。6 小时只复查开关，15 小时前未提前读取。到期时美国站关页仍能保存一次。泰国站卖家身份已变时，保留原值。恢复原身份后补读一次，立即重开不重复。

R17、R18 实测评分四档等待以及首屏七组指标。R20 从个人中心操作，共有 4 次预期登录。原站权限、商家实店与不同电脑之间的时钟差异不由这些检查推定。

完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-observed-17-20)和[验收](ui-acceptance-checklist.md#ops-observed-17-20)。

<a id="review-penalty-refund"></a>

## 第一百零二批 · 商品多工单、退款金额和冻结时间

73 联动 125、163、172。同一商品首条工单已不在列表时，只保留同站已核实工单的列表入口。原单可用才直接进详情。133、137、140、142 已核普通金额展开和嵌套结果、退款冲突回退及冻结时间。未扩大补查名单或留存原始退款。

完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-penalty-refund)和[验收](ui-acceptance-checklist.md#ops-penalty-refund)。

<a id="review-disconnect-reads"></a>

## 第一百零三批 · 未结清单与账号断开时的读取

新增[未结清单](operations-open.md)，直接复用 206 项的原编号和状态。182、190、193、194、201、206 复查已登录窗口在读取完成前断开或重新连接同一账号的情况。旧范围失效，另一发布账号仍可读取。未改变店铺绑定、历史回执和真实授权范围。

完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-disconnect-reads)和[验收](ui-acceptance-checklist.md#ops-disconnect-reads)。

<a id="review-original-evidence"></a>

## 第一百零四批 · 分开核对原包与官网依据

逐项对照[原版依据与缺口](operations-original-evidence.md)。82、83、84 复核官网插件日志和 Cookie 说明。181 用两件模拟商品核对原插件本地普通表与四个模板，只在内存读取写文件前的参数。保留原有的星轨退出策略、会话时限和云端下载限制。

完成 142 项，未结 64 项。见[交接](operations-same-account-handoff.md#ops-original-evidence)和[验收](ui-acceptance-checklist.md#ops-original-evidence)。

<a id="review-two-hosts"></a>

## 第一百零五批 · 两台实体电脑，四个授权和五个站点

主机与第二台在隔离配置登录同一模拟账号。主机的越南店与第二台的菲律宾店均在确认绑定后看到本次 1 条违规。泰国和马来西亚共用绑定，五个站点的分数和同步时间可逐一比对。跨机执行忽略和恢复，主机另从界面混选同一授权两站并复原，R30 整合插件再次核对。44、45、87 转为已完成。保留原 R5 记录、五台设备要求及长期计时待验项。

完成 145 项，未结 61 项。见[交接](operations-same-account-handoff.md#ops-two-hosts)和[验收](ui-acceptance-checklist.md#ops-two-hosts)。

<a id="review-metrics-observed"></a>

## 第一百零六批 · 跨机写入顺序和观察时间

两台实体电脑对同一模拟店先后写入。泰国店先保存商品数 23 和回款 17.7500 THB，迟到的失败回执没有覆盖这两项。第二台刷新仅更新数量，限流满一小时再补读资金、健康分和违规。美国店四次读取表现分失败，原成功分值和观察时间保持不变。同轮七组共用观察时间，数量单独计时。129 原包可见范围完成，原服务的保留、修正和去重仍列 94、154。128 最后一档重试移至最终验收。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-metrics-observed)和[验收](ui-acceptance-checklist.md#ops-metrics-observed)。

**2026-12-18 更新。** 用户要求长测统一留到最终验收。已停止本轮所有计时与临时服务。09、10、40、41、43 和增补 128 保留待验证。[最终验收安排](ui-acceptance-checklist.md#ops-metrics-observed)列出各项已验范围，之前各批次的等待时间仅作历史记录。

<a id="review-health-link-scope"></a>

## 第一百零七批 · 健康卡片、封店与星轨样表

[官网健康与评价](https://vi.91jiguang.com/tk/health)空账号演示的菲律宾店显示 1 条临期，点开显示全部在用店的 4 条。有严重违规的店显示 7 条待处理，链接未带分组条件，全部在用店有 15 条。

用户确认星轨保留当前店铺筛选，避免误处理、误导出。封店、违规明细沿用站点、店铺、同步状态、已生效的店铺搜索、严重分组和未回复条件。模拟样表按生效列表跨页生成。搁置历史仍可单店查阅。原站跨日、搁置期间其他数据范围和 CSV 原件仍待核。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-health-link-scope)和[验收](ui-acceptance-checklist.md#ops-health-link-scope)。

<a id="review-penalty-links-check"></a>

## 第一百零八批 · 同站商品反查与补查记录

官网演示已违规商品的「看违规记录」按商品号搜索。星轨已有同站限制，原单移出后也可根据当前工单自身的商品号查找。只打开原工单详情，不能用后来的单号替代。补查的图文在商品页、违规搜索和抽屉均需符合所在店铺、商品号和唯一工单。

复核第 93、142、153 项，原站空账号点击三个导出入口均只见插件引导，实际文件仍待核对。未扩大星轨样表的适用范围。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-penalty-links-check)和[验收](ui-acceptance-checklist.md#ops-penalty-links-check)。

<a id="review-selection-countries"></a>

## 第一百零九批 · 截流选品九站类目和个人使用范围

176 按站点核对可见目录，保留同名项。进入和切站不发榜单请求，搜索、选择及结果不跨站。204 的本机助手默认不计次。第 601 次触发 429 只在显式构造的原站兼容测试中保留。登录、权限、撤销及外部平台的实际限制照常处理。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-selection-countries)和[验收](ui-acceptance-checklist.md#ops-selection-countries)。

<a id="review-risk-task-scope"></a>

## 第一百一十批 · 主图、旧检测任务和品牌词范围

159、164、166～168 按已有的任务店铺、商品、账号和图文逐项匹配。失效主图不互认，错站结果不扩散，独立判罚仍保留。173 统一星轨两种全局标记，缺少范围时不从工单国家补写。未请求检测。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-risk-task-scope)和[验收](ui-acceptance-checklist.md#ops-risk-task-scope)。

<a id="review-finance-pages"></a>

## 第一百一十一批 · 退款页数、单笔汇率和同一时间的更新

第 133 项按原包 20 条一页的回复行数判断是否继续。单号重复造成缺单时沿用旧退款，已核实的空单可替换。152、154 的单笔汇率在配套版本按原数字保留，最多 32 字符。94、137、140、141 在同一毫秒更新后核对资金版本，已失效的页面需先刷新。尚无极光本人首次冻结来源、标记及历史修正规则。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-finance-pages)和[验收](ui-acceptance-checklist.md#ops-finance-pages)。

<a id="review-ranking-panel"></a>

## 第一百一十二批 · 插件销量榜与网页选品

在已开启联动的本机模拟服务中，销量榜按地区打开。插件和网页可互查收藏更新，同一编号在不同站点互不影响。旧页提交发生冲突时需先查询。插件只读取已登录会话的模拟商品和报价，新标签页能独立预览。未启用云端选品、导出或计次。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-ranking-panel)和[验收](ui-acceptance-checklist.md#ops-ranking-panel)。

<a id="review-grant-receipt"></a>

## 第一百一十三批 · 店铺搁置与解绑确认

2026-12-19。个人中心继续分列在用与搁置，解绑保留当前店确认。只在模拟服务记下本次操作的核对信息。同一账号重新登录，原弹窗不能继续操作。已提交但响应不明时，只核对原操作，不重复解绑。普通服务没有开启解绑，未改实体店或云端。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-grant-receipt)和[验收](ui-acceptance-checklist.md#ops-grant-receipt)。

<a id="review-ad-history"></a>

## 第一百一十四批 · 广告计划与素材的修改记录

2026-12-19。依据官网关于每次广告修改记录前后值和结果的说明，补上计划编辑、批建、视频授权、移除、加回与挂商品。服务按已连接的广告户显示记录。同号计划、不同币种不混用。原始申请失联不重发，试运行不记作实际修改。真实授权、平台回执、规则优先级和远端清理都没有实测。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-ad-history)和[验收](ui-acceptance-checklist.md#ops-ad-history)。

<a id="review-publish-history"></a>

## 第一百一十五批 · 多窗口中的发布记录和排期

2026-12-19。两个模拟窗口同时查看发布记录和排期。删除记录后，尚未发出的旧列表不能再带出视频号。账号断开后重新读取记录和排期均隐藏该账号，重连后刷新可继续操作。仅校验本机并发和原有回执，未向平台投递视频。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-publish-history)和[验收](ui-acceptance-checklist.md#ops-publish-history)。

<a id="review-read-evidence"></a>

## 第一百一十六批 · 网页与只读查询的工单和商品

2026-12-19。官网接入指南与公开接口说明将违规、健康和商品列为只读项目。用同一组模拟工单检查网页和本机只读工具。排除其他站点、同号冲突和已经移出当前清单的附加资料，保留当前工单自带的商品号。另验未回复店铺、同步时间和忽略变化。没有真实返回样本，不推断平台补查指纹或本人待办时间边界。

完成 146 项，未结 60 项。见[交接](operations-same-account-handoff.md#ops-read-evidence)和[验收](ui-acceptance-checklist.md#ops-read-evidence)。

<a id="review-penalty-list"></a>

## 第一百一十七批 · 自店判罚与商品号

2026-12-19。第 73 项的清单与补图分开核对，涉及 125、163、172。已确认关联在图文到达前可按商品号查找，未推断原站如何选取商品和处理历史。见[交接](operations-same-account-handoff.md#ops-penalty-list)和[验收](ui-acceptance-checklist.md#ops-penalty-list)。

<a id="review-finance-coverage"></a>

## 第一百一十八批 · 退款与回款分页

2026-12-19。第 94 项区分原包读取规则与星轨本地历史保留。涉及 133、140、145、152、154。复现无总数末页重单、非选中编号过长和末页时间缺失，见[交接](operations-same-account-handoff.md#ops-finance-coverage)和[验收](ui-acceptance-checklist.md#ops-finance-coverage)。

<a id="review-badge-readback"></a>

## 第一百一十九批 · 商品风险提示的时间和刷新

2026-12-19。第 155、159、160 项关联原有商品工具和登录。按原版核对检测摘要、刷新与定时复查。只用模拟回执核对失效和写入失败，见[交接](operations-same-account-handoff.md#ops-badge-readback)和[验收](ui-acceptance-checklist.md#ops-badge-readback)。

<a id="review-preflight-timing"></a>

## 第一百二十批 · 商品同步的预检间隔与身份变化

2026-12-19。第 156、158 项关联手动同步与旧任务保护。核实预检正常返回空结果与请求抛错的不同处理，阻止在等待本机记录时换店仍沿用原身份。见[交接](operations-same-account-handoff.md#ops-preflight-timing)和[验收](ui-acceptance-checklist.md#ops-preflight-timing)。

<a id="review-first-use-complete"></a>

## 第一百二十一批 · 第 86 项网页首次使用

2026-12-19。按原始五表确认网页四卡、空店与演示刷新。修复空店商品列表读完失去入口，补验取消绑定和首家模拟店同步后的原窗口。第 86 项完成，一期 72 项完成，全部 147 项完成、59 项未结。见[交接](operations-same-account-handoff.md#ops-first-use-complete)。[发布安装验收](ui-acceptance-checklist.md#ops-install-release)仍保留。

<a id="review-library-evidence"></a>

## 第一百二十二批 · 模拟词库保留审核和判罚说明

2026-12-19。增补 164、169、170、173 关联一期的商品与判罚核对。模拟词库按本人、审核状态和适用国家分别读取。缺失范围不再覆盖分国词，实际审核与提取仍待原版证据。见[交接](operations-same-account-handoff.md#ops-library-evidence)和[验收](ui-acceptance-checklist.md#ops-library-evidence)。

<a id="review-rule-conflicts"></a>

## 第一百二十三批 · 按不同视频核对最低保留数

2026-12-19。第 190、193 项关联第 191 项。核实官网每日、每次检查、一次性规则提示，补齐无管理权限时的跳过记录。合计剔除后可能违反保留要求时，模拟预览与试运行日志都会提示。实际优先级、计时与审批仍待核实，分类不变。见[交接](operations-same-account-handoff.md#ops-rule-conflicts)和[验收](ui-acceptance-checklist.md#ops-rule-conflicts)。

<a id="review-choice-proofs"></a>

## 第一百二十四批 · 本页取消勾选和判罚来源

2026-12-19。第 163、164、172、176 项补齐匿名公开页面可核对的入口与提示。星轨模拟页已验的内容见[交接](operations-same-account-handoff.md#ops-choice-proofs)和[验收](ui-acceptance-checklist.md#ops-choice-proofs)。原站文件、线上收藏和服务端证据仍待核，保持 147 项完成、59 项未结。

<a id="review-offline-verification"></a>

## 第一百二十五批 · 不登录原站可验证的范围

2026-12-19。第 74、75、79、89 项更新旧摘要、评价计数、搁置店筛选和未回复待办。关联增补 117、121、125、141、194、196、197、203。只核对原包、公开文案与本机模拟结果，未替原服务推定规则。累计 147 项完成，59 项未结，见[逐项分组](operations-same-account-handoff.md#ops-offline-verification)和[验收](ui-acceptance-checklist.md#ops-offline-verification)。

<a id="review-personal-52"></a>

## 第一百二十六批 · 内部自用开发规范与剩余 52 项

2026-12-19。第 73、80、93 项可在普通服务使用自备工单资料、原授权重绑与按范围导出。第 80 项从尚未实现转为部分实现。一期原版口径为 72 项已完成、6 项待验证、7 项部分实现、10 项缺少原版依据。原始 95 项编号和验收条件保留。详见[星轨自用执行表](operations-personal.md)与[本批验收](ui-acceptance-checklist.md#ops-personal-52)。

## 逐项进度

| 编号 | 检查点 | 原表建议 | 本轮分类 | 执行进度 | 原表下一步与验收边界 |
| --- | --- | --- | --- | --- | --- |
| 01 | 店铺管理菜单 | 保留 | 已完成 | 插件保留三个入口，本机复核两页和网页直达，入口分工见 35、53、54 | 保留三个入口。网页跳转单看 35。 |
| 02 | 账号登录 | 保留 | 已完成 | 第七批同账号独立登录和退出重开通过，原版联动范围见 81～85 | 保留登录及退出，入口调整见 36。 |
| 03 | 多浏览器登录 | 保留 | 待验证 | R5 双机四店、R24 同机五配置。R29 双机五配置，单端退出及重登未影响另端。五台实体电脑并发待验 | 保留同一账号多端查看。五机并发待测。 |
| 04 | 首次绑定 | 保留 | 已完成 | R5 双机首绑 E、F，取消无写入。回执失联或站点不符不继续。重登或到期后原请求不能新增绑定或改名。解绑后重绑待核 | 保留确认和取消。商业额度另见 78。 |
| 05 | 已绑定店铺 | 保留 | 已完成 | 第七批复验已绑复用、取消不写、过期确认不能改新授权 | 复验已绑、取消及切店后旧确认失效。 |
| 06 | 跨站点授权 | 保留 | 已完成 | 第七批同授权多站分别保存，搁置以授权为单位，同站多授权不猜归属 | 同授权可复用，站点数据及忽略状态须隔离。 |
| 07 | 健康统计开关 | 保留 | 已完成 | 插件开关、保存失败回退及账号隔离已验。第八批补关停后旧请求不可写回 | 保留插件开关。网页首次开启流程见 38。 |
| 08 | 首次绑定同步 | 保留 | 已完成 | R5 E、F 首绑后均读到违规和差评。现区分绑定和同步结果，绑定已确认而同步失联时先刷新核对 | 只在已授权且健康统计开启时继续。 |
| 09 | 自动同步 | 保留 | 待验证 | R17、R18、R20 同机关页到期读取。R29 双机首次同步后重开未提前读取。保留 R4 实体记录，到期另验 | 未打开店铺保留上次数据。额外触发见 56。 |
| 10 | 自动同步间隔 | 保留 | 待验证 | 同机已验 15 小时。R29 双机分别读到 900 分钟定时，重登后保留原下次读取时间。跨机到期另验 | 短时去重已见。15 小时届满仍需计时验证。 |
| 11 | 定时检查 | 保留 | 已完成 | 第五批实查 900 分钟周期，并在模拟时钟触发后台复核 | 保留定时检查。能否执行见 41。 |
| 12 | 手动同步 | 保留 | 已完成 | 保留 R5 双机首绑及同机双配置手动同步。无有效同步编号、批次参数不齐或接收时已换账号，均不读取健康数据 | 可跳过等待，不能跳过授权、身份和开关检查。 |
| 13 | 忽略店铺 | 保留 | 已完成 | 第五批比特仅忽略 F，跨端回读一致。第七批确认搁置独立，第八批确认只中止本站在途同步 | 保留批量忽略。网页待办是否随之减少见 90。 |
| 14 | 移除忽略 | 保留 | 已完成 | 第五批本机恢复 F，比特刷新后四店及待办一致。第七批还原不移除忽略，第八批恢复不复活旧回执 | 实体双机待验。一端恢复后，另一端刷新复核。 |
| 15 | 多店铺列表 | 保留 | 已完成 | 插件沿用，第四批网页分区已验 | 保留插件左右布局，网页独立查看见 91。 |
| 16 | 当前店置顶 | 保留 | 已完成 | 第六批复验排序后置顶，第八批双页验证 B 切至 A，勾选仍属 B、详情仍属 C | 切换当前店后复核置顶和选中项。 |
| 17 | 店铺搜索 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 关键词仅影响列表，保持统计范围不变。 |
| 18 | 国家地区筛选 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 切换地区时同时核对分布和店铺列表。 |
| 19 | 店铺状态筛选 | 保留 | 已完成 | 第三批已验，正常筛选按原包排除已知关店，未知状态仍单独标识、导出留缺值 | 保留关店状态。未知状态不当成正常。 |
| 20 | 忽略状态筛选 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 保留默认范围和全部视图。 |
| 21 | 健康分筛选 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 输入 80 时，排除恰好 80 分的店铺。 |
| 22 | 健康分分组 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 单列零分和未同步。勿混入网页低分提醒。 |
| 23 | 违规记录 | 保留 | 已完成 | 第四批核归属。第十六批复验插件详情和双表导出申诉中文，保留明文及未知码 0 | 保留原始明细，建议弹窗见 50，状态映射见 72。 |
| 24 | 差评时间范围 | 保留 | 已完成 | 读取窗口沿用，第四批复验网页待办与旧明细 | 保留评价读取窗口。网页待办的时间边界另核。 |
| 25 | 评价分类 | 保留 | 已完成 | 第四批复验评价标签，第六批复验只共享差评明细和中好评计数 | 保留三类数量，跨店明细范围见 75。 |
| 26 | 回复状态筛选 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 筛选后复核分布和店铺列表。 |
| 27 | 差评数量筛选 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 填 2 时应包含正好 2 条的店铺。 |
| 28 | 差评问题分类 | 保留 | 已完成 | 第六批复验分组比例与进度，明确全零显示 0%，来源不齐保留未知 | 三类分别展示，缺少统计时保留未知。 |
| 29 | 商责差评率 | 保留 | 已完成 | 第六批复验普通与商责两项独立排序、显示和双表导出 | 与普通差评率分开展示，缺失时勿替代。 |
| 30 | 批量勾选 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 复核全选、取消、换筛选后的有效范围。 |
| 31 | Excel 导出 | 保留 | 已完成 | 第六批核对 11 份双表，区分普通率、商责率、待处理缺值和零 | 保留勾选优先。无勾选顺序见 51。 |
| 32 | 双表导出 | 保留 | 已完成 | 插件第六批复验买家隔离与申诉原码，网页 CSV 仍为入口 | 插件继续导出 Excel。网页 CSV 入口另见 93。 |
| 33 | 违规分页读取 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 短页或无新增记录时停止，跨页核对唯一 ID。 |
| 34 | 评价分页读取 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 遇到短页或时间窗外记录时结束。 |
| 35 | TK运营中心入口 | 修改 | 已完成 | 第一批已实现，第七批复验两套插件均直达 /tk，干净网页会话需登录 | 先完成 36，再让菜单一次打开星轨官网。 |
| 36 | 账号登录入口 | 修改 | 已完成 | 个人中心登录、退出、授权列表与解绑确认保留。等待访问权限时未提交登录，账号已变化则旧请求停止 | 先保证插件内可独立登录、退出及查看账号，再取消中间页。 |
| 37 | 网站登录联动 | 缺失 | 已完成 | 网页仅交给未登录插件，一次有效。交接中到期不替换原登录或中断同步。旧页迟到授权、退出后均不自动打开登录页 | 补齐官网向未登录插件的单向交接。不能覆盖已有账号。 |
| 38 | 未开启健康统计 | 修改 | 已完成 | 保留两菜单首次引导、网页重开和空账号启用，不自动绑店。提交前退出，原网页或插件不能再关闭统计 | 保留插件开关，补网页首次开启。关闭时先给引导。 |
| 39 | 打开健康页面 | 修改 | 已完成 | 第九批两配置先读共享记录，主动查看仅显示本店，刷新不上传 | 先加载共享记录。保留手动读取当前店，见 55。 |
| 40 | 自动同步计时 | 修改 | 待验证 | R29 双机同一授权覆盖泰国和马来西亚，保留各自时钟。先前已验丢回执保留间隔。跨机到期另验 | 先比较账号、同店跨站和双机计时，保留防串店保护。 |
| 41 | 定时检查的执行条件 | 修改 | 待验证 | 同机已验关页自动读、换身份不写入、恢复补读一次。R29 双机关闭模拟店页后重开未重读。到期另验 | 比对标签关闭与身份失效情形。身份不明时禁止写入。 |
| 42 | 短时间重复读取 | 缺失 | 已完成 | 第二批已做，第三批复验并发限流，第五批 R5 刷新 E 未重复同步，异常场景仍以本机为准 | 仅成功结果短时复用。失败、切店与跨账号不得误用。 |
| 43 | 健康开关缓存 | 缺失 | 待验证 | R29 第二台关闭、主机开启，两边刷新一致。另一配置先保留原检查时间。跨机满 6 小时另验 | 补按账号缓存及重新检查条件。关停后验证旧状态失效。 |
| 44 | 手动同步成功提示 | 修改 | 已完成 | R29 主机越南、第二台菲律宾各自确认绑定，均显示同步 1 条违规。另一端刷新同一记录。已验限流和丢回执 | 提示本次违规数。读取不完整时不能报为零条。 |
| 45 | 混合勾选忽略 | 修改 | 已完成 | R29 双机同一授权两站，混合忽略和恢复后五店分数与时间不变。本机另验界面 1、2、2 家的选择和提交 | 对齐勾选数量与提交范围，覆盖已忽略和未忽略混选。 |
| 46 | 勾选后操作栏 | 修改 | 已完成 | 第三批本地模拟通过，第五批 R5 插件单选 F 移除忽略已验 | 有勾选时替换排序操作，取消勾选后恢复排序。 |
| 47 | 健康分分布 | 修改 | 已完成 | 第九批按国家联动比例条，健康分门槛只筛列表，缺分与空分布保留 | 补比例条。筛选和无数据状态需保持一致。 |
| 48 | 店铺地区 | 修改 | 已完成 | 第九批双列表复核美国与泰国，同授权新增未知站点保留 ZZ 原码 | 有映射时显示地区名称，缺失时保留地区代码。 |
| 49 | 最近同步时间 | 修改 | 已完成 | 第九批两配置列表与详情的相对时间、悬停和精确时间均对应本站记录 | 列表显示相对时间，悬停提供精确时间。 |
| 50 | 官方处理建议 | 修改 | 已完成 | 同号跨店只显示本店建议，关闭还原焦点。网页处理建议与平台原文分列，保留原文格式 | 按原版弹窗展示完整建议。保留原文和无建议状态。 |
| 51 | 未勾选导出顺序 | 修改 | 已完成 | 第九批解包五份下载，逐行核对原顺序、勾选优先、筛选外勾选和跨店重号 | 用同一批数据逐行对比导出顺序，不改已勾选范围。 |
| 52 | 异常读取处理 | 修改 | 已完成 | 第九批主请求失败、可选项失败与 429 分别核对停止条件、提示和旧值 | 分别验证主请求、可选字段和限流失败。保留人工验证。 |
| 53 | 插件内部运营中心作为官网前置页面 | 建议移除 | 已完成 | 第九批已配地址直接开 /tk，空地址到个人中心，旧内页直链可用 | 只撤掉强制中间页。须先迁移登录、绑定、同步和开关。 |
| 54 | 内页再次打开运营中心 | 建议移除 | 已完成 | 第九批菜单一次点击直达，两配置旧内页网页链接另开且不带登录 | 与 35、53 合并处理。保留唯一清晰的网页入口。 |
| 55 | 打开违规或差评即额外读取本店 | 建议移除 | 已完成 | 第九批进入两页、筛选及导出均未增加商家读取，可主动读取和刷新 | 仅取消进入页面时的附加请求，保留正式版手动读取。 |
| 56 | 切回同一商家标签时重复检查 | 建议移除 | 已完成 | 第九批切回不重查，同网址换店重载重新确认，取消后两店快照不变 | 只取消身份不变时的重复检查，保留登录、授权及切店触发。 |
| 57 | 未开启统计时完整展开本店操作区 | 建议移除 | 已完成 | 第九批默认收起，点仅读取后可看本店差评，不启用、不绑店、不上传 | 取消默认展开，保留主动读取与开启引导。与 38 合并。 |
| 58 | 同步前核对当前店铺身份 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 保留，避免切店后串店。 |
| 59 | 同步完成后再次核对店铺 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 保留，切换期间的结果不能写入新店。 |
| 60 | 较早请求不能覆盖较新结果 | 保留 | 已完成 | 第五批五会话乱序保护，第八批同毫秒按已核验的新序号保存，旧回执、重放和时钟倒退不能覆盖 | 保留，防多端回包乱序导致数据倒退。 |
| 61 | 读取失败保留上次完整结果 | 保留 | 已完成 | 断批、乱序及总数不符保留上次完整结果。已验保存成功后回包丢失，刷新可见本次结果，不重复写入 | 保留并标明读取失败，防止清空历史。 |
| 62 | 未知数据与真实零值分开 | 保留 | 已完成 | 第六批复验缺值、零、申诉代码 0、部分列表及风险状态缺失 | 保留，缺数不显示为无违规、无差评。 |
| 63 | 已选店铺失效时禁止扩大导出范围 | 保留 | 已完成 | 沿用，第三批本地回归通过 | 保留，防误导出未选择的店铺。 |
| 64 | Excel 长 ID 按文本保存 | 保留 | 已完成 | 沿用，第六批复验 Excel 和违规商品详情长编号精度 | 保留，逐位比对导出后的长 ID。 |
| 65 | 中好评只上传数量 | 保留 | 已完成 | 违规和差评共用每批 200 条。已验 400 条违规和 1 条差评分三批，首批仅带中好评计数，无买家身份 | 先保持最少上传。评价明细范围见 75。 |
| 66 | 星轨自有账号与共享服务 | 保留 | 已完成 | 星轨账号及共享服务登录、旧配对入口不可用、跨端读取和重启复验通过 | 沿用自有部署，不依赖极光账号或配对码。 |
| 67 | 深色、浅色和统一 UI 规范 | 保留 | 已完成 | 深浅色和两种密度。健康详情 1025 像素起并排，保证金抽屉最宽 960，五张长表分页贴底，窄屏可用键盘 | 沿用既定规范。切换外观不应触发业务请求。 |
| 68 | 普通差评率 | 待核实 | 已完成 | 完整近 30 天普通率与商责率分开标明。商责零值保留。重复、过期、失败或分母为零不报普通率 | 缺原始字段或公式。不得用商责差评率、差评数占比替代。 |
| 69 | 普通差评率默认排序 | 修改 | 已完成 | 第十六批用官网七家店的普通率和一处缺值复验原包排序、置顶、升降序及实际导出 | 排序方向已知。有可靠数据后按原版复验，缺值不填零。 |
| 70 | 待处理／可申诉数量 | 待核实 | 已完成 | 完整站点按码 1、2、8 计待处理。演示早晚均为 15 条，其中 3 条在审核，未计入到期。未知或缺页不报零 | 分开核对插件字段、网页待处理及申诉到期。见 88。 |
| 71 | 健康风险等级 | 待核实 | 已完成 | 完整记录为空显示暂无风险，有待处理显示待处理，其余需关注。关店优先，失败或未知保留空值 | 等原始状态或规则。网页低于 90 分的提示不能替代风险结论。 |
| 72 | 申诉状态中文映射 | 待核实 | 已完成 | 七站 42 条、七种原码和中文。审核中 3 条可申诉标记为是，仍提示等结果。保留未知码 | 需有地区、原始码与标签配对样本。保留代码 0。 |
| 73 | 违规商品详情补查 | 缺失 | 部分实现 | 可读自备清单，按原授权、站点、工单和商品号匹配。当前商品资料另列。原站清单和指纹条件待核 | 待补清单规则未明，先不猜补查对象或调用条件。 |
| 74 | 跨店买家信息 | 待核实 | 缺少原版依据 | 官网演示买家名遮盖规则待核。本店显示和本地导出保留。模拟旧库、旧服务、共享导出和店铺摘要剔除额外买家字段 | 先核对最小必要字段和脱敏范围，不扩大买家信息上传。 |
| 75 | 评价上传范围 | 待核实 | 部分实现 | 原包各星级分批 200 条。官网七店见 40 条一二星。星轨仅共享一二星明细及计数，同店重复编号只计一次，异常总数不算差评率。留存待核 | 保留现有范围，另核上传必要性和服务端保留规则。 |
| 76 | 多店记录返回范围 | 待核实 | 缺少原版依据 | 80／50 为请求参数。已验 81 店、51 条、详情去重及网页分页。实际返回范围待核 | 请求参数不证明实际返回上限。勿截断历史或混用网页分页。 |
| 77 | 跨店汇总计算 | 待核实 | 已完成 | 按店去重，异站同号分计。筛选后按完整分母重算，缺数不混算。已验 7 店、6 店、3 店及空组 | 核对统计范围、分母和去重方式。只复现有依据的统计。 |
| 78 | 店铺额度、授权权益 | 保留 | 已完成 | 第七批保留首绑确认和无商业限制，按授权显示在用列表及搁置数量 | 保留星轨现行授权方式，不引入收费、套餐额度和解绑次数限制。 |
| 79 | 店铺搁置、还原 | 缺失 | 部分实现 | 核对搁置、还原和保证金同步，多端还原又搁置时不确认旧结果。区分没有搁置店与筛选无匹配。其他同步和恢复时间待核 | 与忽略及解绑分开。核实其他同步范围后再定实现边界。 |
| 80 | 取消店铺授权 | 缺失 | 部分实现 | 普通服务可解绑、查询本次回执，确认重绑原授权下全部站点并恢复历史和忽略设置。原服务处理方式待核 | 标明当前店退出影响。重绑条件及历史保留待核，不操作真店。 |
| 81 | 无需插件查看本人店铺 | 待核实 | 缺少原版依据 | R24 独立无插件网页登录后可查两家模拟店，退出重开只见演示。退出前请求的退款、商品、词库不再返回。极光本人数据待核 | 独立网页保留。需已授权账号验证无插件浏览器能否看本人的数据。 |
| 82 | 插件登录后网页是否免登 | 待核实 | 缺少原版依据 | 插件日志仅确认网页已登录可带入插件。R24 两插件直达无会话网页仍为演示。极光反向免登待核 | 用独立测试环境核对新网页会话。不能由反向联动推断免登。 |
| 83 | 网页与插件退出联动 | 待核实 | 缺少原版依据 | 插件主动退出后不自动登回。星轨分别退出，同名重登拦截旧解绑。极光跨端退出范围待核 | 需分别验证两端退出和重开。暂不改变星轨退出范围。 |
| 84 | 网页登录有效期 | 待核实 | 缺少原版依据 | 官网说明清除 Cookie 后需重登。星轨网页 24 小时，读取不续期，各类请求复核到期。原站期限另核 | 保留星轨现值，待原版明确续期和失效规则。 |
| 85 | 插件登录有效期 | 待核实 | 缺少原版依据 | 星轨直接和交接均 7 天。重登使旧权限失效，过期交接不轮换设备登录。原包 5 分钟为校验缓存，实际期限待核 | 不将星轨配置写成极光默认期限。 |
| 86 | 首页四张统计卡与首次引导 | 修改 | 已完成 | 网页四卡、游客与空店演示、取消及首绑刷新通过。商品页可返回演示。正式安装地址及人工授权另列发布验收 | 按一期重排待办、店铺、差评和违规。补首次引导，演示与实数分开。 |
| 87 | 已绑定与有健康数据 | 修改 | 已完成 | R29 两机均为 4 个绑定、5 个健康站点。泰国和马来西亚共用一个授权。R30 插件与网页复核一致 | 分清绑定、在用、已同步和有健康数据。搁置见 79。 |
| 88 | 未来 30 天申诉提醒 | 修改 | 已完成 | 可申诉 30 天 12 条、3 天 4 条。访客 7 天内在北京时间 18 点从 10 条变为 11 条，次日重开回到 10 条 | 保留 30 天提醒，另列 3 天临期并按截止日从近到远。 |
| 89 | 未回复差评待办 | 修改 | 部分实现 | 未回复六店 18 条，严重三店 13 条。模拟跨日及按店去重已验，旧记录缺回复状态不计未回复。原站本人跨日边界待核 | 先筛店、再看详情和评价。待办时间边界待核。 |
| 90 | 忽略是否排除网页待办 | 待核实 | 缺少原版依据 | 模拟跨日对照网页和只读查询，分开核对忽略、搁置和恢复。原站各类待办是否排除待核 | 先保留现状。模拟双机只能验证星轨行为，不能证明极光规则。 |
| 91 | 店铺概览与独立页面 | 修改 | 已完成 | 原五页直达、当前菜单、登录失效和店名双链接已验。介绍页独立演示，展开菜单或回到大盘保留布局 | 保留多店汇总，按店铺、健康、违规拆开。店名菜单只接一期内容。 |
| 92 | 同步状态分类 | 待核实 | 部分实现 | 官网区分超过 30 天和从未同步。复核星轨按商品和指标较新时间筛店，临界值和大盘一致。原站写入待核 | 保留有依据的时间和失败提示。需实际账号核对完整状态分类。 |
| 93 | 搜索、筛选和详情 | 修改 | 部分实现 | 保留单店、分组及商品号反查。普通服务可跨页勾选或按筛选导出星轨 CSV，原版文件范围待核 | 恢复按页筛选、前后店切换和分层详情。网页 CSV 只证实有入口。 |
| 94 | 云端保存和历史覆盖 | 待核实 | 缺少原版依据 | 换店、撤权和同毫秒金额变动后旧明细失效。退款重单保留原记录和时间，流水独立更新。原站留存期待核 | 保留防倒退和失败保护，不能推断原版留存期限。 |
| 95 | 完整菜单与员工权限 | 待核实 | 缺少原版依据 | 原站同一登录账号在宽屏和 390 像素均见 15 页，访客 13 页。各有独立货盘。员工权限与数据范围待核 | 按一期列入口。员工权限和各版本菜单需独立证据。 |
