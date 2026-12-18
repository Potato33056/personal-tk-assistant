# 星轨 UI 规范 V1 · 验收清单

[视觉规范](ui-design-system.md) · [交互规则](ui-interaction-guidelines.md) · [页面模板](ui-page-templates.md) · [组件复用](ui-component-library.md)

本页是实施后的验收模板。复制适用项到本次模块记录，填入实际证据。下面的预期结果不代表已经通过。纯文档更新只核对内容、引用、图稿与改动范围。设计图不能替代插件实测，模拟回执和真实平台结果分开记录。

<a id="ops-two-hosts"></a>

## 2026-12-18 · R29 双机五站点，主机补验 R30

两台实体电脑，同一临时账号，隔离商家数据。主机美国、泰国、越南，第二台菲律宾、马来西亚。第二台显示「第一轮通过」，主机收到配对记录及完整的 short_pass 结果。

| 检查点 | 操作与结果 |
| --- | --- |
| 44 手动同步 | 两台分别打开越南、菲律宾模拟店，手动确认绑定。两边各提示本次 1 条，列表记录一致。 |
| 45 忽略 | 跨机交替操作，检查包含已忽略站点的混选与恢复。主机另从列表仅忽略泰国 1 家，再混选泰国和马来西亚 2 家，在已忽略页恢复 2 家。刷新后无忽略，分数和同步时间均未变化。 |
| 87 统计 | 两端均读到 4 个绑定及 5 个健康站点。泰国、马来西亚同一授权，站点分别保留。分数为美国 204、泰国 205、马来西亚 206、菲律宾 207、越南 208。退出一个配置后其他端仍可读。 |
| 整合复查 | 主机使用另一个独立配置，加载 R30 解压版。个人中心 4 个绑定，网页健康页 5 个站点，忽略、恢复和刷新一致。可从同一插件进入「订单匹配与推单」。第二台版本保持 R29。 |

主机界面复查尺寸 1536 × 960，默认浅色、标准密度。跨机覆盖只计实际电脑数，不计作五台。主机证据在本机 reports/ops-1218-r29/lan/，两次界面结果为 ui-reyeCu 和 ui-UlGQCB。计时检查另列，见[交接](operations-same-account-handoff.md#ops-two-hosts)。

<a id="ops-r29-local"></a>

## 2026-12-18 · R29 整包、原目录升级及回退

- [使用与散列](operations-same-account-handoff.md#ops-r29-local)。`reports/ops-1216-paired/r29-*.log`、`reports/ops-1218-r29/check` 和 `pair-r29-zIhvg3`。构建点仓库离线 1,501 项通过。插件 297 份文件与 R28 归一版本号后仅退款解析变化，配套预览 608 份文件中四处变化。逐一核对插件和配套服务，原包未随测试包分发。
- 确认未授权时没有提交登录。四个账号页模拟授权相继通过时只发一次登录。R28 和 R29 插件分别搭配本次服务，忽略后待办 68 条变 17 条，恢复后回到 68 条。核对单端退出、主动网页交接、历史和旧会话失效。人工首次点击浏览器权限框仍待验。
- 访客 13 个站内入口，登录后 15 个。320、390、1024、1025 像素核菜单与已选页。店铺健康、商品、运营中心和 TK 健康四组检查用 `check/unpacked-addon-JKLIU3`。星轨样表保证金、在途、违规全量 8、8、42 行，按既定条件分别为 6、1、6 行。选品 32 件，第二页 12 件，涨量 16 件，国内有货 4 件，首件 10 个报价。发布端 5 个已连账号，导出 43 行、42 张缩略图。取消回执丢失后只核对一次。
- `r29-updates.log` 和摘要组在配对副本分别通过 65、61 项。需要极光原包的 5 加 1 项单列，经 `r29-parity.log` 在指定原包目录复验，35 项全通过。会话 29 项、并发和历史 51 项、样表选品和补查共 32 项。五个独立本机配置见 `operations-clock-OJmohN`，实际双机另记。
- `health-sheets-krFZLN` 核 42 行三页、临期 4 行和待处理 15 行。菲律宾店 1 行临期、全部 8 行，严重分组与未回复共同筛选时为 7 行待处理、全部 21 行。范围与官网公开演示的差异见[前次记录](#ops-r28-local)，保留当前筛选与下载范围。
- `r29-fileupdate.log` 和 `r29-upgrade-0.log` 至 `r29-upgrade-4.log`。R6 至 R28 各更新两次，核对单份旧文件备份。23 个临时浏览器配置更新后保留扩展 ID、外观、登录偏好、定时和旧任务。R7 及 R15 至 R28 另验 15 组登录过期。R6、R7、R16、R28 还原后重升，R7 和 R28 在过期后复验还原和重升，无重发。

<a id="ops-original-evidence"></a>

## 2026-12-18 · 原版依据和本地采集模板

- 对应 74、76、81～85、90、94、95、154、181、206。[按编号复核](operations-original-evidence.md)没有改动界面、交互、登录策略或下载范围。
- 181 运行 `node --test tests/operations-export-evidence.test.mjs`。原包存在时三项通过。普通 CSV 两条数据、八列，TikTok 和妙手各两种模板，每张表 24 条，分别 42 和 22 列。四种空选均不写文件。
- 复核本地采集入口与榜单嵌入页分离。未运行官网付费选品和下载，没有用本地结果替代榜单原件。主题和尺寸沿用 R29 本机回归。

<a id="ops-disconnect-reads"></a>

## 2026-12-18 · 未结清单和双窗口断开复验

- 两个本机网页会话保持登录。收到报表或视频的最后一次数据库查询前，第二个窗口断开原账号并重新连接。修复前两项仍返回 200。修复后提示连接变化，返回 409，内容仅有错误提示。当前登录也到期时返回 401。模拟断开被拒绝时原读取继续。测试日志位于 `reports/ops-1216-paired/t115-before.log` 和 `t115-expanded.log`。
- 另验规则目录、发布账号、视频第二页、排期和发布记录。无关的单账号读取保留，重新连接后的历史和排期与此前一致。广告界面 31 项、发布界面 15 项通过。覆盖主题切换、窄屏、丢回执、重连、带图导出和原账号状态。见 `t115-ads-ui.log` 与 `t115-pub-ui.log`。
- [未结清单](operations-open.md)逐行校验名称、编号、状态、已验和待核内容，核对分组链接。64 项不重不漏，状态分别为 38、12、13、1。Excel 的 206 条记录与两表一致，验证目录为 `reports/ops-1215-inventory/batch113`。
- 全量离线 1,501 项通过，未跳过。日志 `reports/ops-1216-paired/t115-116-all.log`。

<a id="ops-penalty-refund"></a>

## 2026-12-18 · 同店多工单和保证金退款验收

- 旧代码在主工单已移出时缺少「看违规记录」，复现见 `reports/ops-1216-paired/t113-before.log`。修复后商品 29 项通过。登录模拟泰国店，在深色紧凑 1440×900 进入已违规商品，点击「看违规记录」只有该店的一条。另一站同号工单未出现。打开详情看到对应商品，返回聚焦原入口。截图 `reports/operations-web-ui/penalty-remaining-ticket.png`。网页模拟共 50 项、469 组尺寸、170 张截图，含浅色、深色、跟随系统和窄屏回归。
- 同组模拟数据在极光 3.3.2 离线读取器中核到两种金额形式。星轨修复前出现空金额和错误美元，见 `t114-before.log`。改后普通对象与展开格式均为 4.1200 泰铢。核对零额、缺币种、只有币种、同时给两种形式、专属金额优先、60 个值截断和冲突保留原时间。资金与服务测试 69 项通过。
- 样表模拟店按店过滤，冻结取 20:06，未用 20:39 扣款或其他店铺记录。明示空值及非法时间都显示横线。已验旧字段回读。15 项样表检查通过。只测本机模拟，未验原版文件。
- `node --test --test-reporter=spec --test-concurrency=2 tests/*.test.mjs` 共 1,495 项通过，无跳过。见 `reports/ops-1216-paired/t113-114-all.log`。206 项与两张进度表逐条一致，复验结果位于 `reports/ops-1215-inventory/batch112`。

<a id="ops-observed-17-20"></a>

## 2026-12-18 · 三版独立计时结果

[检查内容](operations-same-account-handoff.md#ops-observed-17-20)。配对副本的 `reports` 内查看以下各目录的 `result.json`。记录使用 `passed`、`finished` 和进程退出码。下表为北京时间。

| 版本和副本 | 双配置定时 | 其他场景 |
| --- | --- | --- |
| R17 · `reports/ops-1217-r17/pair-r17-G9VAn9` | `operations-clock-tVpoY5`，12 月 18 日 03:30 结束 | `operations-commerce-IdH31Z`，08:28 结束 |
| R18 · `reports/ops-1217-r18/pair-r18-1h17aC` | `operations-clock-eqlmh1`，12 月 18 日 05:08 结束 | `operations-commerce-3Pmhq7`，10:07 结束 |
| R20 · `reports/ops-1217-r20/pair-r20-pOh0N8` | `operations-clock-fOxe1x`，12 月 18 日 09:11 结束 | `operations-commerce-BkhGGm`、`operations-commerce-8UVYFG`，12 月 17 日 16:59 和 17:16 结束 |

- R17、R18 用原测试脚本登录，R20 使用个人中心。三次双配置均经过 6 小时的开关复查和 15 小时的定时读取。美国站关页后保存一次，泰国站换身份时保留原值，身份恢复后只补一次。
- R20 两站退出重登和提示缓存独立于定时检查。美国站流水限流时保留原账户，跳过退款。泰国站结算限流后提前一分钟仍只更新数量，1 小时到期后补读在途资金、健康和违规。未触发商品上传。
- R17、R18 的商品同步分别实等 20 小时。R18 从 12 月 17 日 14:07:01 运行至次日 10:07:41。到期首次打开商家页时完整读取商品，只向泰国站写增量。美国站未变，立即重开未重复上传。两次结果均通过，进程退出码为 0。同机的两个独立配置不计入实体双机验收。

<a id="ops-r28-local"></a>

## 2026-12-18 · R28 整包与插件升级

- [使用与校验](operations-same-account-handoff.md#ops-r28-local)。证据目录 `reports/ops-1216-paired/r28-*.log` 与 `reports/ops-1218-r28/check/`。仓库 1,491 项离线测试全部通过，含极光 v3.3.2 店铺摘要原包。归一版本号后，插件 297 份文件中两处、配套预览 608 份文件中三处变化，均与构建源一致。
- 解压件中的访客演示、八店模拟和广告发布独立运行。插件首次授权等待和四页排队登录、单端退出、网页主动登录交接均复验。R27 插件与 R28 插件分别配 R28 服务，忽略后 68 条变为 17 条，恢复后回到 68 条。测试仅在临时副本预授回环权限，人工点击权限框仍待验。
- 三份星轨样表初始为保证金 8 家、在途 8 家、违规 42 条。筛选美元和北美体验店后为 6 家、1 家和 6 条。`check/星轨样表-在途资金-美元.csv` 与 `R28-funds-usd-filter.png` 的在途 1,087.60 美元、未结算 1,002.18 美元及两个月回款一致。原版格式仍待核。
- `check/unpacked-addon-xd6Stc` 上运行店铺健康、商品、运营中心和 TK 健康四组界面检查。`pair-r28-YmZs0f` 从解压件逐一核对 297 份插件及 595 份服务文件。账号会话 29 项、并发与历史等 51 项通过。摘要与只读查询 61 项通过，1 项依赖极光原包，仅在仓库全量测试中执行并通过。解压件没有附带极光原包。
- `r28-pages.log` 32 项均通过。模拟样表与本机选品各 10 项、判罚补查 12 项。补查样本只用于隔离服务。入口和同号异站建议见配对目录 `reports/operations-phase1-h7cHlB` 和 `operations-phase1-DlPPhO`。
- 配对目录 `reports/operations-commerce-` 下，`bphp1O`、`dYCKUd` 核对标记、冲突及跨分钟的同步时间。`LwXUNk` 复查摘要和明细部分成功，`EOcdAB`、`CfMANO`、`kIoW73` 复查限流、异端先保存和同店刷新，`c3XxEk` 复核风险提示与重登，`muUbQ7` 在 60 秒后读取泰国站的三页商品，美国站遇到手动读取时保留原缓存。
- `operations-clock-0np2yy` 和 `operations-clock-RcV4pa` 使用两组及五组独立配置，分别完成 4 次与 11 次个人中心登录。五配置混选恢复仅改变所选店铺，同号异站不受影响。单端退出保留另外四端，重新打开后计时和分数不变。均在同一台电脑。
- `r28-fileupdate.log` 核对 R6 至 R27 共 22 个临时副本。各执行两次更新，仅生成一份备份。按文件比较，备份与对应旧版压缩包一致，升级后的文件与 R28 手动安装版本一致。
- `r28-health-sheet.log` 和配对目录下 `reports/health-sheets-I2czwu`。1440 × 900 浅色标准核对全部 42 条共 3 页、临期 4 条、待处理 15 条及菲律宾单店 1 条临期、8 条全部。390 × 820 深色紧凑叠加严重分组和未回复条件，待处理 7 条，全部 21 条共 2 页。在最后一页另填未生效的搜索词，按键下载的每条编号及排序均与各页列表一致。逐次返回后保留原筛选和卡片数字。访客没有星轨样表入口。
- 官网依据为 `reports/ops-1217-public/t109-specific.log` 与 `t109-targets.log`，星轨现有跳转另见 `reports/ops-1216-paired/t109-click-star.log`。单店的临期卡跳至 `/tk/violations?dueDays=3&sort=deadline`，严重分组的待处理卡跳至 `/tk/violations?appeal=pending`。两者在官网演示中都未保留店铺条件。变更星轨跳转会连带改变随后导出的范围，维持 R28 行为并单列差异。
- `r28-states-0.log` 至 `r28-states-2.log`。22 个旧版副本升级后，扩展 ID、深色紧凑、定时、登录偏好和待核对记录保留。R6 未有商品回执。R7 至 R27 的丢失回执各核对一次，保留另一站记录。又验 R7 及 R15 至 R27 的 14 组到期重登，未重发原请求。
- `r28-back-0.log` 与 `r28-back-1.log`。R6、R7、R16、R27 在原临时路径用本次备份恢复，再次升级。另在 R7 和 R27 到期重登后重复该流程。核对两次重开的版本、扩展 ID、原定时与待核对任务。到期场景的待确认商品编号和单独归档均在，未重发。范围为独立测试配置和插件文件。未在用户安装目录回退，未改服务数据库。
- 此处均为本次整包和模拟流程的检查。真实经过 1、6、15、20 小时的验收分版本另记，其他版本的成功不计入 R28。

<a id="ops-signed-menu"></a>

## 2026-12-18 · 登录后的移动菜单

- [原站依据](operations-same-account-handoff.md#ops-signed-menu)为一位已登录的演示用户。对照访客和模拟账号，逐项核对分组、名称、地址、顺序、四个「新」、广告「内测」和当前页。
- 在 320、360、390、560、561、768、1024 像素宽打开菜单，1025 像素宽复核桌面导航。320 与 390 像素宽另滚到底，核对两种身份最后一条链接的位置，避免底部遮挡。
- `tests/operations-web-ui-smoke.mjs` 通过 49 项，469 组尺寸，169 张截图。保留 `reports/operations-web-ui/mobile-menu-account-end-390.png` 与 `mobile-menu-guest-end-390.png`。其他角色的菜单和授权仍待核。

<a id="ops-read-input"></a>

## 2026-12-18 · 本机助手的筛选和分页

- [公开说明和范围](operations-same-account-handoff.md#ops-read-input)。`reports/ops-1217-public/t111-api.log` 记录公开说明。`reports/ops-1216-paired/t111-public-before.log` 与 `t111-public-after.log` 对照全部 8 个操作 57 个参数。17 处差异已按原约束补齐。另保留星轨模拟代号，真实账号格式与代号分开核对。
- `t111-filters-before.log` 复现空关键词列出全部、非法店号返回成功。`t111-filters-after.log` 通过 19 项。核对参数遗漏、超长文本、误传数字、前导零、地区错配、跨站、权限收回和旧示例。覆盖 MCP 及内存只读请求。
- `t111-results.log` 固定同一时刻，店铺、健康、违规、保证金和在途资金 250 组站内模拟结果与网页模型一致。没有调用极光的实际查询。
- `t111-pages-all.log` 通过 20 项。7 类列表声明的 41 个排序选项逐一核对。从第一页到末页分别取 5 或 40 条与 100 条，合并后比较总数、顺序和各条完整字段。`t111-all.log` 1,491 项离线测试全部通过，零跳过。

<a id="ops-metric-backoff"></a>

## 2026-12-18 · 分项重试、同浏览器刷新与同站点两路登录

- [依据和范围](operations-same-account-handoff.md#ops-metric-backoff)。日志在 `reports/ops-1216-paired/`。`t108-before.log` 4 处失败，`t108-after.log` 28 项通过。旧序号、回执缺失、权限变化和另一个登录抢先保存，原店都不会立即重试。保留新数量 23 和 THB 17.7500，不产生二次失败记录。
- `t108-delivery-before.log` 复现商家文档已返回，插件交付前被新首屏接管时丢等待。`t108-delivery-after.log` 94 项通过。HTTP 429 和正文限流均等一小时，503 只延后本组五分钟，换页时未返回或成功的旧结果不写入。`t108-delivery-all.log` 1,488 项通过，零失败、零跳过。
- `t108-limits.log` 与 `reports/operations-commerce-3mONAL` 验两个站点的不同限流。`t108-tabs.log` 与 `reports/operations-commerce-D3v9AM` 双标签页通过。首次长测 `t108-windows-hour.log` 将预读请求计入第二页准备完成，多计一次回执，未用于验收。改等插件渲染最后一件商品，并检查旧页仍处于读取中。
- `t108-rendered-1.log`、`t108-rendered-2.log` 和 `t108-race-recheck.log` 分别复跑两次双标签页和一次同机独立登录。修正后的检查均通过。
- `t108-race.log` 和 `t108-windows-natural.log` 分别记录同机两路登录、同一浏览器双标签页。已通过最初等待和重开检查。一小时前后结果随长测单独记录。未在真实店铺或比特端重演。

<a id="ops-final-marker-session"></a>

## 2026-12-18 · 过期保存与单向交接

- [功能说明](operations-same-account-handoff.md#ops-final-marker-session)。日志位于 `reports/ops-1216-paired/`。`t110-before.log` 的标记和账号编辑在更新期间登录到期仍返回 200。修正后 `t110-after.log` 两项通过。标记、撤回、单项备注、批量国家和标签均保留原版本。另一登录仍能正常编辑，另一站点和流水不受影响。
- `t110-scope.log` 56 项。覆盖排期及取消、草稿和直发、清除发布记录、断开连接。过期操作按原编号核对未执行，已存在的发布号和视频号仍可读。未执行任何真实发布。
- `t110-handoff-before.log` 复现交接签发、兑换末次写入跨过 60 秒和网页登录先到期的三个问题。`t110-handoff-after.log` 三项通过。拒绝到期交接、原登录仍可读、进行中的同步未变，新的有效交接并发两次只成功一次。`t110-complete.log` 登录、并发、授权、历史等共 54 项通过。与上方套件有重叠，按次记录。
- 浏览器 `t110-ui.log` 25 项，包含模拟发布、样表及跨窗口。发布见 `reports/operations-publishing-qEEMTh`。`t110-markers.log` 和 `reports/operations-commerce-dh0GOb` 验证提取标记、同号异站、两页冲突、回执丢失后核对且不重复提交。
- `t110-all.log` 共 1,487 项离线测试通过，零失败、零跳过。包含同时开发的分项重试测试。

<a id="ops-r27-local"></a>

## 2026-12-18 · R27 整包、插件与浏览器

- [入口、版本与校验](operations-same-account-handoff.md#ops-r27-local)。`reports/ops-1216-paired/r27-*.log`、`reports/ops-1218-r27/check/`。1,483 项离线测试全部通过。剔除版本号后，插件 297 份文件与 R26 一致。配套预览 608 份文件中 13 份有变化，核对构建点、产物和解压件。
- 13 组解压检查通过。访客、模拟店、广告发布、权限首次等待、四页同时登录、撤销失联核对均复验。R26 和 R27 插件分别配 R27 服务，八个站点的读取、忽略、还原及退出通过。检查脚本只预授临时回环权限，人工点击授权仍待验。
- 模拟星轨样表三份通用样本为 8 家保证金、8 家在途、42 条违规。筛选后分别为美元 6 家、美元 1 家、北美体验店 6 条。样本和校验文件在上述 check 目录。另验跨页、草稿、窄屏、覆盖不全、首次下载途中切换和到期。
- `reports/ops-1218-r27/pair-r27-4fV1ht` 对照 297 份插件及 595 份服务文件。配套登录 23 项、并发和历史等 51 项、样表 10 项、选品 10 项、独立测试补查 12 项通过。首次选品测试缺少保存截图的临时目录，补建目录、更新复验脚本并通过重跑，压缩包未修改。
- 配对副本的 `reports` 目录下，入口与同号异站建议见 `operations-phase1-wZs8VC`、`operations-phase1-mP45Sz`。同机双配置和五配置见 `operations-clock-VtIr1D`、`operations-clock-x1SCDt`。五配置混选和恢复只改选中店铺，单端退出不影响其他四端，重开不延长原定时。
- `operations-commerce-` 下，`1aqaGX` 验跨一分钟的同步提示，`aRNmFw` 验标记冲突，`du48Fs` 验明细分项时间，`MLPFZE` 验两种限流，`cKiuGX` 验徽标和登录，`DQ5Fyd` 验 60 秒静默商品读取与手动优先。未把其他版本的长时间测试计入 R27。
- `r27-fileupdate.log` 对 R6～R26 的各自副本连续执行两次更新，核对每版仅一份备份，旧文件与原压缩包一致，新文件与 R27 手动安装版一致。
- `r27-states-0.log` 至 `r27-states-2.log`。21 份副本升级后扩展 ID、深色紧凑、原定时、待核对任务和登录偏好保留。R6 尚无商品回执。R7～R26 的旧回执仅查询一次，不动另一站。另验 R7 及 R15～R26 共 13 组到期重登，原请求未重发。

<a id="ops-transit-values"></a>

## 2026-12-18 · 在途人民币估值对账与月初边界

- [交接](operations-same-account-handoff.md#ops-transit-values)。`reports/ops-1216-paired/t107-before.log` 复现泰铢 2.23 乘 0.2085，单店中间值 0.4650 显示 0.47，与小计 0.46 不同。修复后单店显示 0.46。两店原币 4.46 合计折算 0.93。另验比索、越南盾、正负半分、16 位整数与四位小数、缺汇率及样表负数。
- `reports/ops-1217-public/t107-funds-switch.log` 来自官网独立未登录临时页面，仅同站 GET。网址中的导出排序值不能代替选择菜单。用「在途从高到低」「在途从低到高」「本月回款从高到低」来回切换，逐行与 `reports/ops-1216-paired/t107-local-matched.log` 的地区、回款金额和笔数对照。浅色标准 1640 × 1030，截图 `t107-funds-guest.png` 和 `t107-funds-star-matched.png`。未调用原站导出。
- `t107-rates-month.log` 89 项通过，含原包 P4 只读对照和跨月前后 1 毫秒。`t107-browser.log` 15 项样表与传输验收通过，`t107-ui.log` 49 项网页模拟覆盖 469 组尺寸、165 张截图，含浅色、深色、跟随系统与两种密度。`reports/ops-1215-inventory/batch106` 校验 206 项和工作簿。

<a id="ops-sample-grants"></a>

## 2026-12-18 · 广告与发布的时限核对

- [交接](operations-same-account-handoff.md#ops-sample-grants)。在临时数据库把时钟从到期前 1 毫秒推进到到期。`reports/ops-1216-paired/t106-before.log` 记录原先 5 处错误成功。`t106-fixed.log` 验证获取候选账户、确认、断开、视频和封面均拒绝。重建服务前后都保留原四户和版本 0，另一有效登录可以操作。
- `t106-all-related.log` 119 项，`t106-browser.log` 46 项通过，无跳过。联验更换账户、键盘取消、旧窗口与回执丢失、恢复四户和跨币种计划。另验取消视频、换片、选帧、上传封面、话题、三种来源、音乐、定时、模拟直发和带图导出。外观切换保留筛选和选择。沿用原页面布局。
- 浏览器证据在 `reports/operations-advertising-gmM4sc` 与 `reports/operations-publishing-9JUkUm`。`reports/ops-1215-inventory/batch105` 复核 206 项与工作簿。没有提交真实授权或发布。

<a id="ops-penalty-login"></a>

## 2026-12-18 · 补查工单和保存商品期间的设备登录

- [交接](operations-same-account-handoff.md#ops-penalty-login)。`reports/ops-1216-paired/t105-before.log` 复现读取缺失清单、核对工单及保存首件期间设备登录到期仍返回 200。修复后只返回 401 和错误消息，原比对记录保留。仅在测试库内还原时间验证先前的请求没有消耗工单。
- 两件商品在第二件保存结束时登录到期，数据库无新增，插件保留原待核对编号。再同步仍返回同一编号，无额外查询。`t105-combined.log` 的补查、商品目录和服务共 65 项通过，覆盖末批回执、同站多单、跨站同号和停用。`t105-related.log` 的登录、写入、同步和绑定共 46 项通过，无跳过。
- 无界面改动，沿用既有抽屉与处罚商品验收。`reports/ops-1215-inventory/batch104` 对照 206 项与工作簿。仅本机模拟。

<a id="ops-selection-quotes"></a>

## 2026-12-18 · 本机选品改价与收藏核对

- [交接](operations-same-account-handoff.md#ops-selection-quotes)。`reports/ops-1216-paired/t104-before.log` 的两处复现为降低人民币金额后符合白牌与有货的记录仍有 5 件，以及写入时登录到期仍返回成功。均在本机临时数据库复现。
- `t104-unit.log` 20 项，`t104-final.log` 18 项。模拟手查后 5 件，仅销量变化保留 5 件，改价后还剩 4 件。另验本币价格、缺人民币金额、店名、标题、主图变化，商品消失、报价被更新和恢复原价。切至英国后泰国旧回包返回，本次手查结果保持且无额外搜图。
- 收藏和取消均模拟写入期间到期，核对数据和版本回滚。另验两个站点同号、旧页面、回执丢失与重新登录后明确取消。`reports/operations-selection-UKM6C5` 留存页面。深色紧凑 1440、跟随系统 1280、浅色紧凑 768、深色标准 390、浅色标准 320，主题和密度不触发额外读取。`t104-all.log` 1,478 项离线检查无跳过。`reports/ops-1215-inventory/batch103` 逐行核对 206 项。

<a id="ops-r26-local"></a>

## 2026-12-18 · R26 解压件和升级兼容性

- [使用与校验](operations-same-account-handoff.md#ops-r26-local)。构建点 1,476 项离线检查通过。与 R25 对照，去除版本文字后插件 297 份文件中 2 份变化。预览核对 608 份，变化或新增 12 份。源提交、归档脚本、产物和校验值分开保存。
- `reports/ops-1216-paired/r26-*.log` 和 `reports/ops-1217-r26/check/`。解压后 12 组检查通过。浏览器核对 320、390、1024、1025 等尺寸，13 个访客入口和 15 个登录入口。验功能介绍的实际陆地、七站、交互与说明。模拟下载 8 家保证金、8 家在途和 42 条违规，另验筛选与分页。广告及发布仅本地模拟。
- 配对目录 `reports/ops-1217-r26/pair-r26-8t3qrR` 核对 297 份插件和 595 份服务文件。配套服务测试 70 项通过。旧脚本等待默认收起的导航超时，初次调整对嵌套菜单的定位仍有误。仅在独立脚本副本实际点开菜单、进入店铺管理、核对两页直达与返回。成功见 `r26-pair-guide2.log` 和 `reports/operations-phase1-avzsuX`。同号异站建议见 `operations-phase1-yu0EYd`。复验补丁可独立还原，整包字节未改变。
- 两配置和五配置见 `operations-clock-F6modW`、`operations-clock-NFiUA5`。在 `operations-commerce-` 下，`joyU73` 验分钟变化，`sjnjJy` 验标记冲突，`xWALIe` 验分项时间，`ybvYjM` 验两类限流，`OwRN5W` 验徽标和授权，`pVKJIk` 验商品静默同步与手动优先。均与实体双机、自然计时分别记录。
- `r26-update.log` 逐份升级 R6～R25，连续执行两次，核对唯一备份和全部文件。`r26-states-0.log` 到 `r26-states-2.log` 核对扩展 ID、登录偏好、旧任务、健康定时和深色紧凑。R6 尚无商品回执。R7～R25 各查一次旧回执，保留另一站。R7 和 R15～R25 共 12 组到期后重登恢复，旧请求未重发。

<a id="ops-sample-download"></a>

## 2026-12-18 · 三种星轨样表首次加载与下载范围

- [交接](operations-same-account-handoff.md#ops-sample-download)。本机模拟网页用临时浏览器和回环数据库，拦截外部请求。`reports/ops-1216-paired/t103-fail.log` 记录旧流程在组件加载期间重新登录和修改模拟店后仍生成旧表。已在本机复现，未对原站或 R5 发起下载。
- `t103-sheets-final.log` 10 项通过。分别在组件加载期间给违规记录重登、给保证金改模拟备注、给在途资金清除登录。均无旧文件，前两种提示刷新，后一种返回登录。将违规从 42 条改成匹配海风百货的 10 条，只发起新列表的一次复核，只生成 10 条。未生效草稿、翻页、升降序、原币、搁置、旧时间、无记录和外部来源隔离保持通过。
- 复验浅色标准 1440 与 1280、深色紧凑 320 与 390。`t103-related.log` 69 项资金及导出测试通过，`t103-boundary.log` 17 项指定文件接收和会话检查通过。`t103-all.log` 离线 1,478 项通过，无跳过。`reports/ops-1215-inventory/batch102` 与 206 项文档一致，公式与格式已核。

<a id="ops-linked-product-warning"></a>

## 2026-12-17 · 两店同款、在售检测与来源撤回

- [交接](operations-same-account-handoff.md#ops-linked-product-warning)。只读查看[公开演示](https://vi.91jiguang.com/tk/products)，默认 5 行中 1 行在品牌词旁标「AI检测」，未见该标签单独展示来源店。截图 `reports/ops-1217-public/t102-products.png`。未上传商品、发起检测、登录或导出。
- `reports/ops-1216-paired/t102-red.log` 先复现两处问题，店铺编号冲突仍出现图片相似和 AI 检测，跨店未单列检测标签。`t102-product.log` 87 项通过。`t102-service.log` 再验服务重启、来源店或商品误配、恢复原回执和改标题。对照大盘、两店网页与插件徽标，不把命中样本或本店判罚当成新增检测。
- `t102-menu.log` 18 项通过。模拟两店同图同标题，仅来源店有检测时间，在售 2 件、已检测 1 件。改变证据所属店后列表变空。深色紧凑 320、跟随系统标准 1024、浅色标准 1440，切换外观和滚动未新增业务读取，表格可横滑，页面无外溢。见 `reports/operations-product-peer-{dark,system,light}.png`。
- `t102-all.log` 1,478 项离线检查通过，未跳过。`t102-ui.log` 49 项网页检查、469 组尺寸、165 张截图。`reports/ops-1215-inventory/batch101` 逐项核对 206 行、状态、公式与格式。未操作真实店铺。

<a id="ops-late-shop-changes"></a>

## 2026-12-17 · 提交操作期间登录变化

- [交接](operations-same-account-handoff.md#ops-late-shop-changes)。`reports/ops-1216-paired/t101-red.log` 和 `t101-link-red.log` 复现原请求仍能提交。`node --test operations-service/acceptance-session-writes.mjs` 七项通过。比对原库的授权关联、正在同步的批次、个人词与商品。确认过期回滚后未新增完成回执。备用模拟登录仍可用。
- `t101-service.log` 配套服务 48 项，包含实际等待 60 秒的商品预检。`t101-menu.log` 17 项，覆盖登录菜单、空账号开启、窄屏和原有出错引导。`t101-offline.log` 离线 1,476 项，无跳过。
- `node operations-service/acceptance.mjs --advice`。`reports/operations-phase1-WQDzf7/result.json` 两套独立插件加无插件网页，9 项通过。未开健康时引导，开启后不绑定，首次同步取消不写入，确认只绑定同步一次。两个站点同号违规显示各自的原文与建议，未知代码不生成建议。仅模拟店，未变更 UI 布局或正式环境。

<a id="ops-detail-session"></a>

## 2026-12-17 · 查询中途登录失效

- [交接](operations-same-account-handoff.md#ops-detail-session)。使用 `operations-service/acceptance-sessions.mjs` 在本机临时数据库读到目标记录后退出、同设备重新登录或前进到期前的最后 1 毫秒。`reports/ops-1216-paired/t100-red.log`、`t100-status-red.log` 与 `t100-csv-red.log` 记录修复前仍会收到数据。
- `t100-sessions-v2.log` 12 项通过，覆盖独立退出、旧请求只回错误、其他登录照常读取、交接和重启。`t100-service.log` 服务回归 36 项含五配置、历史、授权、备注、判罚样例及 60 秒真实计时。`t100-web-services.log` 本机浏览器及配套服务 83 项覆盖广告、选品、发布、菜单、样表和模拟下载。`t100-offline.log` 离线 1,476 项无跳过。未调整页面外观，未连接原站授权、真店或远端服务。

<a id="ops-refund-fields"></a>

## 2026-12-17 · 退款单和旧库资金字段

- [交接](operations-same-account-handoff.md#ops-refund-fields)。仅改插件读取和服务回包。未改变页面外观、分页、导出入口或交易能力。模拟库含虚构的银行及收款方字段。
- `reports/ops-1216-paired/t99-red.log`、`t99-legacy-red.log` 复现了范围外的字段被当作退款证据和旧库额外字段回传。首轮全量测试还发现旧式平铺余额无法查看。已用搁置、还原、撤权和旧库前后内容比较核对兼容性。
- `t99-legacy-v3.log` 六组测试 94 项，覆盖原包读取对照、59 至 61 位、旧流水及回款、列表和按需明细、店铺授权、人工标记与样表。`t99-sheets.log` 本机模拟下载 6 项，`t99-menu.log` 网页菜单及授权 17 项。`t99-offline-v2.log` 离线 1,476 项，无跳过。

<a id="ops-intro-demos"></a>

## 2026-12-17 · 功能介绍三主题

- [交接及来源](operations-same-account-handoff.md#ops-intro-demos)。`reports/ops-1217-public/t98-overview-ready.png`、`t98-official-safety.png`、`t98-official-deposit.png` 和 390 像素宽度的官网截图用于比对。`reports/ops-1216-paired/t98-intro-motion.log` 记录自动步进、点击和悬停，URL 保持原页。
- `node tests/operations-intro-ui-smoke.mjs` 用隔离浏览器拦截非本地请求。访客、空账号各验 1440、1366、1025、1024、820、768、390、320 像素宽度，三主题合计 48 组。检查侧栏偏好、当前菜单、44 像素触控、键盘、拖动、地形加载和缺失回退、安全轮播暂停、分币金额与链接。首轮 320 像素标题断词、装饰占位超宽已修。18 张截图见 `reports/operations-intro-ui/`。
- `reports/ops-1216-paired/t98-*.log`。离线 1,471 项无跳过。`node tests/operations-web-ui-smoke.mjs` 49 项、469 组尺寸、165 张截图。`node --test operations-service/acceptance-menu.mjs` 17 项通过，覆盖访客与已登录菜单、原有首次引导、授权门槛、样表提醒和过期时拒绝返回明细。

<a id="ops-r25-local"></a>

## 2026-12-17 · R25 解压件与旧版升级

- [使用与校验](operations-same-account-handoff.md#ops-r25-local)。源代码 1,471 项离线检查通过。与 R24 对照，去除版本文字后插件 297 份文件中有 4 份变更，预览 605 份文件中有 9 份变更。进度页单独对照，未将验收补证计为新增完成。
- `reports/ops-1216-paired/r25-*.log` 与 `reports/ops-1217-r25/check/`。解压后 12 组验收通过。网页全菜单、单实例和端口占用、会话过期、传输和插件互查。抽查 320、390、1024、1025 像素宽度及登录后 15 个入口、访客 13 个入口。模拟店下载 8 家保证金、8 家在途、42 条违规，另验分页和筛选。选品、广告与发布只做本机模拟。
- 配对目录 `reports/ops-1217-r25/pair-r25-78sV2H` 核对 297 份插件文件和 592 份服务文件。51 项配套测试通过。双配置和同号异站建议见其 `reports/operations-phase1-kF8wR7`、`operations-phase1-w4Zjbj`。两套和五套浏览器配置分别有 4 次和 11 次预期登录，重开保留 900 分钟周期。见 `operations-clock-8dBr9S`、`operations-clock-teLYPI`。同机短测与自然计时、实体异机分开记录。
- `operations-commerce-` 各报告中，`NOjPtL` 验相对时间变化，`KKjrSC` 验保证金标记、冲突和回包丢失，`7OhEMd` 验分项缺失与旧时间，`T49n71` 验两类限流，`IVkwxi` 验徽标缓存及授权，`eeJAM9` 验 60 秒后三页商品与手动优先。
- `r25-upgrades.log` 中 R6～R24 共 19 份旧版副本逐一更新、重复运行，核对唯一备份和更新文件。`r25-states-0.log` 至 `r25-states-2.log` 验证扩展 ID、登录偏好、旧任务、深色紧凑和健康定时。R6 没有商品回执。R7～R24 只查询一次原回执，另一站点不变。R7 及 R15～R24 的 11 组登录过期测试均保留回执且未重发。

<a id="ops-manual-sync-receipt"></a>

## 2026-12-17 · 手动同步结果和浏览器回执

- [依据及处理](operations-same-account-handoff.md#ops-manual-sync-receipt)。`reports/ops-1216-paired/t97-before.log` 最初 5 项分别复现错误或空提示、绑定未确认仍继续、无有效同步编号仍读取、非布尔回执误判和分批回包异常。`t97-after.log` 五项通过。随后补验授权状态、登录变化与浏览器消息通道关闭。
- `t97-final.log` 86 项通过。用内存数据库实际保存后丢弃最后回复。单次同步 1 条违规、三批同步 400 条违规和 1 条差评。两次刷新各自读回新快照，泰站未改变。未提前自动再读，上次确认成功时间不变。旧服务编号、真实空列表、部分失败、明示未保存、授权撤销和忽略均有覆盖。
- `t97-health.log` 健康面板 17 张截图、13 份下载，深浅色和两种密度，320 至 1440 宽。大盘测试第一次误用 `--source`，应传源码目录 `src`。`t97-dash-receipt.log` 复验 30 张截图。首次绑定显示 2 条，消息通道中断只提醒刷新，刷新无重复写，后续明确的空结果显示 0 条。见 `reports/operations-dashboard-ui/sync-unconfirmed-{light,dark}.png`。两组外部请求均为 0。
- `t97-offline.log` 全量 1,471 项通过，无跳过。进度表核对 206 条，更新 8 条说明和 1 处汇总，保留原验收状态。

<a id="ops-overview-session"></a>

## 2026-12-17 · 查询期间登录发生变化

- [原包与星轨范围](operations-same-account-handoff.md#ops-overview-session)。`reports/ops-1216-paired/t96-before.log` 四处复现。延迟发出网页和设备概览，期间退出、同一设备重登或模拟时间到期，服务仍回 200。模拟旧插件回包在登录更新后仍到达页面。`t96-after.log` 四项复验通过，另核对绑定页检查身份时换登录。
- `t96-sessions.log` 会话、历史、多端、绑定、导出、授权交接和插件同步等 73 项通过。原会话失效后返回 401，仅包含错误。其他已登录网页和设备仍读到同店。使用模拟时钟确认到期前 1 毫秒、到期瞬间和服务重开后的判断。实际设备时间与账号未动。
- `t96-menu.log` 17 项通过。真实页面代码连本机内存服务，进入店铺指定的健康页，刷新读取中途过期，原店铺筛选和菜单均清除，后退和重登不带回原草稿。`t96-sheets.log` 复验模拟三表导出，筛选、顺序、缺项、过期和绑定变化均通过。
- [R24 交叉复查](#ops-r24-local)的 `operations-phase1-50EIwL` 记录无插件浏览器、现有插件新开网页以及主动登录交接的行为，`operations-clock-YdS4og` 记录五套同机配置。R24 的这两项不包含此次新增的读取中途检查。
- `t96-offline.log` 1,464 项通过，无跳过。206 条记录核对一致，更新 6 条证据与汇总提示，状态未调整。

<a id="ops-mobile-menu"></a>

## 2026-12-17 · 窄屏菜单、登录和待办

- [范围及信息来源](operations-same-account-handoff.md#ops-mobile-menu)。`reports/ops-1216-paired/t95-mobile-nav.log`、`t95-menu-threshold.log` 记录官网访客菜单断点与遮罩操作。`reports/ops-1217-public/t95-official-dashboard-390.png` 与 `t95-xinggui-dashboard-390.png` 为官网和修改前的本机页面。
- 修改后 `reports/operations-web-ui/mobile-overview-390.png`、`mobile-menu-health-390.png`、`mobile-menu-account-320.png`。390 × 844 首屏五条演示待办和前两张店铺卡，页头从四行收至一行。320 像素暗色紧凑、580 × 340 横屏、1024/1025 断点、折叠侧栏恢复。复查 Tab、Enter、Esc、遮罩、收起按钮、当前页、同步说明、货盘另开、主题和密度，访客与登录分别验证。修正初次截图中主题、密度图标未显示的问题后，按实际可见图标计数。
- `t95-wide-mobile.log` 访客和模拟登录各 21 种宽度，320 至 1440 像素，均未横溢、换行或触发多余读取。`t95-actions-check.log` 实测 3 天、30 天与右侧箭头、更多筛选草稿、菜单焦点和窄屏刷新、退出。`t95-web-unit.log` 89 项网页单测与服务验收，`t95-web-ui-rerun.log` 49 项网页检查、469 组尺寸和 165 张截图通过。
- `t95-offline.log` 离线全量 1,463 项通过，未跳过。工作簿复核全部 206 条，与 Markdown 一致。

<a id="ops-r24-local"></a>

## 2026-12-17 · R24 解压件与旧版升级

- [下载件和使用](operations-same-account-handoff.md#ops-r24-local)。最长相对路径 109 字符。与 R23 对照，去除版本文字后 297 份插件文件逐一相同。604 个同名预览文件中 21 个改变，新增 `web-demo-clock.js`。进度页 20 个区间，0 外部请求和脚本错误。源版本此前通过 1,462 项离线检查。
- `reports/ops-1216-paired/r24-*.log` 和 `reports/ops-1217-r24/check/`。解压后 12 组验收通过。网页 15 个入口、单实例和端口占用、刷新和过期、多页登录、权限等待、传输和插件互查。首轮网页脚本把 7 天内可申诉条数固定为 10，晚间实际为 11。仅修验收脚本，另用隔离时钟核对北京时间 17:59:59、18:00:00、次日 00:01 的 10、11、10。见 `r24-web-rerun.log`。
- 本机模拟入口下载 8 家保证金、8 家在途和 42 条违规。第三页导出包括前两页，另验筛选与分页。模拟选品 32 件，收藏分站保存。发布 43 条视频导出有 42 张封面。模拟广告账户断开、重连、草稿与定时发布均未调用真实服务。
- 配对目录 `reports/ops-1217-r24/pair-r24-Zj3k9Y` 核对 297 份插件文件和 592 份服务文件。授权、并发与历史 43 项通过。双配置与网页见 `reports/operations-phase1-50EIwL`。同号不同站点的建议见 `operations-phase1-qNUEsU`。两套和五套独立浏览器配置通过 4、11 次预期登录，未多读或重置 900 分钟定时。见 `operations-clock-KRe3bb`、`operations-clock-YdS4og`。仍需区分同机短测、自然计时和实体异机。
- `operations-commerce-` 各报告中，`6OLeV7` 验分钟显示，`0CgCFj` 验并发标记和失联，`1habPM` 验分项失败，`vDWmlU` 验两类限流，`S2jwgb` 验徽标缓存和授权，`wG9cuf` 验到 60 秒后泰国三页读取，美国让位给手动同步。
- `r24-updates.log` 中 R6～R23 共 18 份旧版副本先更新、再重复运行。逐文件核对唯一备份与更新结果。`r24-states-0.log` 至 `r24-states-2.log` 检查扩展 ID、登录偏好、旧任务、深色紧凑和健康定时。R7 及 R15～R23 另做 10 组登录过期测试，恢复后只查原回执，未重发。

<a id="ops-review-sharing"></a>

## 2026-12-17 · 共享评价的旧数据兼容

- [范围与原版差异](operations-same-account-handoff.md#ops-review-sharing)。`reports/ops-1216-paired/t94-legacy-before.log` 记录三项失败用例。修复后 `t94-legacy-after.log` 三项通过。`t94-history-health.log` 覆盖服务历史、插件同步及健康列表共 70 项。
- 本机临时库构造内嵌姓名、额外买家字段、图片中的对象、非字符串和高星记录。网页与两套设备结果逐项比对，重新确认绑定也只返回允许字段。读后整份原始记录一致。异常总数不显示差评率，去掉多余行后恢复 1/6。有效计数、历史时间、失败说明及未同步缺值保留。本店单独测试原有买家列。
- `node tests/operations-health-ui-smoke.mjs --source` 使用临时配置和本地拦截，1440、1366、1024、768、390、320 像素，深浅色与标准、紧凑。17 张图，13 次浏览器实际下载，逐个解析汇总与明细两张表。详情和共享表均不含额外字段或高星文本。外部请求为 0。见 `t94-health-ui.log`。
- `t94-offline.log` 全量离线 1,463 项通过，无跳过。`t94-web-ui.log` 网页模拟 47 项、445 组尺寸、161 张截图通过。对照表核对 206 条记录，本次只改 3 条证据和汇总提示，计数与筛选保持。

<a id="ops-finance-detail-columns"></a>

## 2026-12-17 · 资金明细和店名菜单

- [范围](operations-same-account-handoff.md#ops-finance-detail-columns)。`reports/ops-1216-paired/t91-finance-rows.log` 核抽屉宽度，`t93-funds-cells.log` 核成功、失败、待处理、列对齐和三次排序。`t93-demo-cells.log` 前九行核八店 11 笔流水与一笔退款，排除流水编号。后续误定位汇总表，改取展开行内的表头，`t93-funds-align.log` 六列通过。`t93-guest-six-menus.log` 六个公开页面各查五个跨页标题及路径。
- `t93-preview.log` 复查本地两种主题、320 至 1440 像素。`t93-ui.log` 通过后另查带登录的菜单，`t93-menu.log` 发现旧测试还把当前页列入跨页列表，未走到时钟过期步骤。确认官网和星轨的区别后分别断言本页筛选和五个跨页链接。保留 401、付款状态、未同步商品与工单互查。`t93-menu-renew.log` 17 项全部通过。
- `t93-menu-ui.log` 47 项检查，445 组尺寸，161 张截图，含窄屏键盘排序、退款独立排序、金额对齐和六页菜单。`t93-offline.log` 离线 1,462 项通过。抽查 `reports/operations-web-ui/deposit-ph-1440.png`、`deposit-sg-right-320.png`。工作簿 6 格与 206 条明细、汇总、公式和样式已核。

<a id="ops-funds-expanded"></a>

## 2026-12-17 · 在途资金多店回款

- [范围](operations-same-account-handoff.md#ops-funds-expanded)。`reports/ops-1216-paired/t92-payment-restore.log` 在官网公开访客模式核对两店展开、两种排序、菲律宾比索与越南盾、每页 50 家和重载。早期脚本误点汇总，改用店铺列表的币种选择器。无登录、同步、导出或修改。
- `tests/operations-web-payments.mjs` 用同卖家号的泰国和墨西哥站点返回不同付款单号与金额。共 25 个站点，切换排序、币种、页码前后只发出两次原始明细请求。主动收起单店后改页长不再显示该店。换模块再返回、重新取列表均清空。另验站点不符、时刻不符、行消失后迟到成功、切换列表后迟到失效、同列表切换条件后失效。
- 单测脚本改用独立浏览器上下文和已展开的导航组后，`t92-check-links.log` 通过。`t92-finance-unit.log` 资金、CSV 与模拟样表 50 项通过。`t92-ui.log` 47 项网页模拟检查、445 组尺寸、158 张截图。工作簿更新 4 个文本格，206 行、汇总及样式一致。

<a id="ops-list-pages"></a>

## 2026-12-17 · 五张长表和手机横屏

- [范围](operations-same-account-handoff.md#ops-list-pages)。原站网页滚动主容器，第一次仅检查窗口位置的记录不采纳。`reports/ops-1216-paired/t91-table-panels.log` 复核五页在 1440、1024、870 和 390 像素宽度的分页位置。本机 `t91-correct-nav.log` 覆盖 320 到 1440 及低矮横屏，核分页及末行。
- `t91-focus-before.log` 复现焦点落在分页后，修正初入视口时未留足高度。`t91-full-corrected.log` 另报 320 像素下健康分排序按钮仅露出边缘，`t91-focus-diagnosis.log` 同时复现保证金列表。修正后 `t91-focus-horiz.log` 验 15 组键盘切入与 5 组横屏末行，分页未盖住焦点，表内按需横向移动。
- `t91-web.log` 60 项通过。`t91-ui-all.log` 46 项网页模拟检查、445 组尺寸、158 张截图，五表都验证 1440 和 320 像素键盘焦点与 540 × 370 末行。`t91-offline.log` 1,462 项通过，无跳过。工作簿 6 格更新，206 行、公式和样式检查通过。

<a id="ops-health-columns"></a>

## 2026-12-17 · 健康详情宽屏与窄屏

- [范围](operations-same-account-handoff.md#ops-health-columns)。`reports/ops-1216-paired/t90-health-sizes.log`、`t90-health-boundary.log` 记录公开访客详情窗口、两侧标题和评价页签的位置。包括 320、390、768、1024、1025、1080、1440 和 1640 像素。没有读取买家资料或评论正文。官网分界已在 1024 与 1025 实测。
- 本地先在 768 像素发现浏览器默认最大宽度将应为 736 的窗口缩至 734。覆盖该限制后 `t90-width.log` 通过。补上商责率与数字一起换行及回复未知标签断言。`t90-final.log` 46 项网页模拟检查、445 组尺寸、154 张截图。`t90-offline.log` 1,462 项通过，无跳过。工作簿更新 4 个文本格，206 行及汇总一致。
- 抽查 `reports/operations-web-ui/health-summary-light-1440.png`、`health-summary-dark-320.png`、`review-drawer-light-320.png`。检查多行文字、标签转义、长标题、未回复、已回复、未知、重复记录、前后店和键盘返回。三级图片可关闭且焦点回到原图，切换分类返回原行。

<a id="ops-review-example-days"></a>

## 2026-12-17 · 评价抽屉和跨日示例

- [说明与来源](operations-same-account-handoff.md#ops-review-example-days)。`reports/ops-1216-paired/t89-drawer.log` 记录七店摘要。首次关闭第二层时等待了仍然可见的第一层，分层处理后 `t89-review-dialogs.log` 在北京 12 月 17 日 20:12:59 和次日 00:01:01 各核 40 条，仅留日期、星级与状态。另验元旦跨年。`t89-review-tabs.log` 核菲律宾三组 11、5、11。
- `t89-review-memory.log` 复核关闭和换店，`t89-review-navigation.log` 核另一家摘要和上一家下一家，后续误定位隐藏导航未取结果，改从可见「看全部」进入违规列表后返回，`t89-review-back.log` 核分类重置。登录、图片、下载、写入未在官网测试。星轨在本机用模拟店另验图片、键盘、翻页、筛选和旧记录。
- `t89-focus.log` 首次将筛选后差评总数与全店混用，改为各自断言。`t89-calendar.log` 30 项通过，包含七店 40、六店 39、未回复均 18。`t89-ui.log` 45 项浏览器检查、423 组尺寸和 146 张截图。`t89-offline.log` 1,462 项离线通过，无跳过。工作簿 6 个文本格和 206 条记录已核。

<a id="ops-demo-deadlines"></a>

## 2026-12-17 · 申诉日期与筛选边界

- [说明](operations-same-account-handoff.md#ops-demo-deadlines)。`reports/ops-1216-paired/t88-closed.log` 与 `t87-dates.log` 比对 42 个日期栏。`t88-countdown.log`、`t88-days.log`、`t88-seven.log` 及 `t88-boundary-actual.log` 复核访客重新打开时的北京日期。只调整独立访客页面内的时钟，未修改系统、长测窗口或后台。菲律宾记录初次定位时间区间有误，重新以 06:00 至 08:00 实测。
- 四条从近到远依次为越南、泰国、菲律宾、泰国。越南 03:59:59 与 04:00:00、菲律宾 06:59:59 与 07:00:00、泰国两条 17:59:59 与 18:00:00 的日期相差一天。7 天内从 10 变 11，下一天重开为 10。1 天 1 条，3 天 4 条，30 天 12 条，待处理 15 条。列表和抽屉均不显示推算钟点，按 Esc 回到原行。
- `t88-focus.log` 29 项，`t88-ui.log` 45 项网页检查、423 组尺寸、146 张截图。`t88-offline.log` 全量离线 1,461 项通过，无跳过。工作簿更新 8 个文本格，核对 206 行、公式、样式和筛选。

<a id="ops-home-risk"></a>

## 2026-12-17 · 大盘风险和明细验收

- [说明与来源](operations-same-account-handoff.md#ops-home-risk)。`reports/ops-1216-paired/t87-home.log`、`t87-dates.log`、`t87-period.log` 分别核对按钮、三页 42 条和当晚 11 条。另在独立访客上下文设置页面时间，未修改电脑、服务或其他浏览器时钟，未下载或操作店铺。早期点击测试未等列表就取到了资金表，舍弃其列表数。等页面跳转和违规行可见后再核对，见 `t87-clock-list.log` 与 `t87-clock-boundary.log`。
- 北京时间 00:01 为 13 条。10:05:59 最后一条为七天前 10:05 的印尼记录，10:06 起为 12 条。13:26:59 最后一条为七天前 13:26 的菲律宾记录，13:27 起为 11 条。23:59:59 和次日 00:01 分别为 11 和 13 条。重新载入的首页与实际点击进入的列表一致。明确区分访客示例、登录原始快照和服务端历史。
- `t87-scope-clock.log` 72 项，覆盖七个站点、单店、搜索、搁置、缺项、零和旧字段。模拟两件已检测商品，整店更新未完成先保留，确认下架后在售判罚从 1 到 0、已下架从 0 到 1。再改另一件的标题，已检测从 2 到 1。测试时钟推进 40 小时后原网页登录按期失效，检查 401 后重新登录完成核对。
- `t87-offline.log` 全量离线 1,459 项通过，无跳过。`t87-ui.log` 45 项网页检查、423 组尺寸、146 张截图。复核 1280 像素下四项数字，点击侵权卡核对前三个汇总。表格 7 个文本格，206 行与记录一致。

<a id="ops-r23-local"></a>

## 2026-12-17 · R23 解压件验收

- [版本与使用](operations-same-account-handoff.md#ops-r23-local)。压缩包最长相对路径 109 字符。与 R22 比较，297 份插件文件去掉版本号后全部相同。604 个预览同名文件有 15 个变化。随包表与源提交一致，进度页 19 个区间，无外部请求和脚本错误。构建前全量离线 1,455 项及更新进度页专项均通过。
- `reports/ops-1216-paired/r23-*.log` 与 `reports/ops-1217-r23/check/`。解压后 12 组脚本通过，包括独立启动、占用端口、登录过期、多页登录、权限等待、本机传输、网页登录后与插件互查和四项插件回归。店铺列表检查主表、附加列、搁置与还原入口和重置。健康页检查六卡、分组和附加筛选。官网没有给出规则的内容不据此验收。
- 专用模拟店入口的保证金、在途、违规记录各导出 8 家、8 家、42 条。第三页只有两条违规时仍导出全部匹配项，另验备注变更后 6 条、账户与明细时间、列表顺序和未提交输入。广告账户断开与重连、模拟发布素材、排期和 43 条带封面视频导出通过。此处为 R23 既有用例，后续跨页重读的修复单独验收。
- 配对目录 `reports/ops-1217-r23/pair-r23-U6fDYk` 逐个核对 297 份插件文件与 591 份服务文件。授权、并发、历史等 43 项通过。双配置与普通网页登录见 `reports/operations-phase1-8TrJUX`，不同站点同号记录的处理建议见 `reports/operations-phase1-ydfFua`。测试用适配器仅在验证副本中运行。
- 双配置、五配置分别从账户页完成 4、11 次预期登录，无多余请求。五站同号、混选还原、单处退出和同步开关互查后，原 900 分钟定时与分数均保持。短测见 `operations-clock-w1K0LR` 和 `operations-clock-V2Ypdt`，不等同于实体机或 15 小时结果。
- `operations-commerce-` 报告目录中，`3HgJum` 验证分钟显示、并发标记和失联核对，`LvYN9P` 验证分项失败的时间和金额，`ftZszg` 验证两类 429 后跳过的分项，`dcpFgH` 检查同时登出、重登、单站撤权及其他配置关闭标记不会发起整店重读。
- 17 个 R6～R22 旧版副本分别升级并重跑，逐文件比对唯一备份与更新结果。独立浏览器复查同一扩展 ID、登录偏好、旧任务、深色紧凑和健康定时均保留。另在 R7、R15～R22 共 9 组里让会话过期，重新登录仅查原回执，不重发。见 `r23-updates.log`、`r23-states-0.log` 至 `r23-states-2.log`。

<a id="ops-publishing-scope"></a>

## 2026-12-17 · 模拟发布的账号变更和导出验收

- [适用范围](operations-same-account-handoff.md#ops-publishing-scope)。`reports/ops-1216-paired/t86-before.log` 在修复前复现。两个网页会话分开读取和断开，旧名单拼新首页时没有被拒绝。修复后首批、下一批、同名重连均拒绝混算，单选美国账号仍为 850 名粉丝、11 条作品，近 7 天播放 8,320。
- `t86-scope.log` 23 项、`t86-history.log` 36 项、`t86-publish.log` 15 项通过。核对 43 条、三页带封面导出的排序及图片。分别在下载前模拟权限失效、最后一页最后一条播放数变化、汇总变化和连接变化，均无文件。两页同时操作时，断开的泰国账号从选项消失，重读不自动带出其他账号，再手选美国账号可以继续导出。
- 回归登录与退出、三种媒体、试听、排期、草稿、直发、旧请求拦截、广告计划历史与自动规则 30 天边界。仅使用本机模拟与受控测试时钟，没有实际上传、投放、发视频或更改授权。
- `t86-offline.log` 全量离线 1,456 项通过，无跳过。工作簿改动 6 个文本单元格，核对 206 行、全部公式缓存和样式。

<a id="ops-health-list"></a>

## 2026-12-17 · 健康与评价列表验收

- [核对范围](operations-same-account-handoff.md#ops-health-list)。公开演示在全新、无账号的浏览器里只读访问。七店六卡依次为 42、15、5、4、18、1。勾选未回复后 40、15、5、4、18、1。再选严重组为 21、7、5、2、13、1。分组开关显示 6 家和 3 家。美国店严重组与新加坡店未回复组结果均为空，六项为 0，差评率留空。已搁置英国演示店亦为空。
- 主表七列，复验最近违规秒数、临期入口、菲律宾店 11/5/11、店内翻页、键盘焦点、排序及复制。检查「更多筛选」的展开、收起和重置。应用筛选后再切未回复，站点和搜索保留。未提交的输入不会改变分组与排序结果。登录账号 25 店长表保留筛选和表头，320 像素展开附加条件不引起全页水平滚动。
- `reports/ops-1216-paired/t85-*.log`。访客和登录各复验 1440、1280、1024、390、320、2560 像素及展开筛选。离线 1,455 项通过，无跳过。网页 45 项、423 组尺寸、146 张截图。核对 206 项工作簿及 7 处文本。

<a id="ops-store-list"></a>

## 2026-12-17 · 店铺管理主表和登录边界

- [交接与依据](operations-same-account-handoff.md#ops-store-list)。官网匿名页主资源和演示资源指纹前缀分别为 `7eeb8131c7d05a2b`、`c2bdb2b569044821`。仅用公开演示数据。未向原站提交搁置和还原。
- 复查七店的正常 4、已出村 5、未出村 2、限单 2、二审 1、封店 1、ACCU 1、需关注 3。四卡不随列表条件变化。核对新手日限额 200、SPS 3.5 和 4.5、已搁置英国店、国家切换、未提交搜索词、恢复默认顺序与保证金独立时间。
- `reports/ops-1216-paired/t84-vis2.log`。全新浏览器在访客和本机模拟账号分别核对 1440、1280、1024、390、320、2560 像素和展开 14 列的布局。页面未横向溢出，窄屏仅表内横向滚动。深浅色与密度沿用星轨控件。
- 离线 1,454 项通过，无跳过。`tests/operations-web-ui-smoke.mjs` 44 项通过，422 组尺寸、143 张截图。新增访客与登录空账号两组引导、8/14 列切换、跨筛选保留草稿、悬停和 Tab 查看保证金时间、已忽略和违规读取失败提示。原有同授权多站点搁置、还原及失败恢复继续通过。
- `node operations-service/acceptance-commerce.mjs` 验证泰国、美国模拟店同号隔离。两家健康分均可见，违规或评价已读为 0 家。主表两行均显示待同步，展开仍有两行待同步。`node operations-service/acceptance-sheets.mjs` 三张样表复验通过。工作簿更新 7 处文本，206 行与进度表一致。

<a id="ops-sample-freshness"></a>

## 2026-12-17 · 模拟店样表跨页和时间复验

- [核对范围](operations-same-account-handoff.md#ops-sample-freshness)。`tests/operations-sample-sheet.test.mjs` 用独立 203 家模拟店，按币种或站点筛出 201 家。三表分别按余额、在途和违规时间升序，每页 20、50、100 条，到最后一页仅显示 1 条。9 组导出逐行核对全部 201 条，范围与顺序一致。
- `operations-service/acceptance-sheets.mjs` 使用隔离浏览器与临时本机数据库。保证金和在途各下载 8 家，违规第三页只显示 2 条时下载 42 条。再按原名、备注、店号、期限、币种与搁置筛选。用键盘触发，检查 1440、1280、390、320 像素及深浅色。资金数据变化、会话切换、退出、跨站和离开页面时未产生过期文件。
- 模拟美国店摘要首次失败但回款成功，网页和实际文件同为「摘要未读全」，仍有回款时间。保证金账户已更新、流水早 2 小时、退款跳过，分别出现「流水沿用上次」和「退款已跳过」。未额外请求资金明细，未提交写入。离线另验相反的时间顺序、全组失败、限额、公式字符、长编号与保留四位的负金额。
- `reports/ops-1216-paired/t83-*.log`。离线 1,454 项通过且无跳过，其中资金、CSV 和样表 50 项。网页 43 项、422 组尺寸、141 张截图。样表浏览器 5 个子场景通过。工作簿 4 处文本更新，206 条记录逐行核对。 原有 CSV 传输另用 `node operations-service/acceptance-csv.mjs` 核对指定字节、拒绝无效内容、重复点击与切页撤销。

<a id="ops-keyword-drafts"></a>

## 2026-12-17 · 检索草稿与本人标志

- [核对范围](operations-same-account-handoff.md#ops-keyword-drafts)。`reports/ops-1216-paired/t82-{terms,behavior,applied,view,pages,times}.log`。公开页面仅访客 GET，未提交、下载或改词。换到全局仍有 6 条，个人 8 条，个人与待审核同时选中时为 0 条。判罚库全部 30 个、生效 27 个，生效再选全局为 16 个。
- 星轨先搜「飞鸟」，输入「夏木」再选全局、已拒绝，列表为 0 条。回车后命中 1 条。改写为「海风」并切至每页 100 条，列表保留「夏木」。判罚库排序、选全局、忽略和翻页均保留草稿。旧链接 20 加 10 个，另测 201 条品牌记录分两页，第二页只剩 1 个。
- 个人词与他人已审全局词的归属和删除权限分别验证。伪造本人标志不能删除他人词。测试跨北京时间零点和跨年，同日更新时间不随刷新漂移。
- 离线 1,451 项通过，无跳过。商品与服务专项 35 项，网页 43 项、422 组尺寸、141 张截图。`reports/operations-web-ui/keywords-draft-light.png` 与 `keywords-draft-dark.png` 已对照。工作簿核对 7 处变动，206 条逐行一致。

<a id="ops-r22-local"></a>

## 2026-12-17 · R22 解压件验收

- [构建步骤和使用说明](operations-same-account-handoff.md#ops-r22-local)。ZIP 最长相对路径 109 字符。核对 297 个插件文件，剔除版本号后仅 `operations-model.js` 和 `operations-product-sync.js` 有变化。603 个预览同名文件中有 13 个变动，增加 `web-violation-advice.js`。随包工作簿与提交一致。进度页 18 个时间区间无外部请求和页面错误，源版 1,446 个离线测试通过。
- 验证 15 个网页路由。店名和备注都能查到同一组 6 条记录，五个关联入口和当前位置无误。违规工单的原文与三条处理建议分列。演示侵权页核对三个判罚国家及全局词。新加坡 22 件，已算 19、待重算 1、未算 1、纯色图 1。
- 另验独立启动、登录失效、启动冲突与本机传输。未预授权限时插件停在等待，服务未收到登录。预授本机权限的临时配置中四个页面同时登录，服务只收到一次请求。未操作用户的原生授权框。插件健康、商品、大盘和原商家页健康入口四组回归通过。
- `reports/ops-1217-r22/check/` 的三份星轨样表来自实际下载。保证金和在途各 8 家，第三页显示 2 条违规时导出全部匹配的 42 条。核对备注、币种、日期、顺序、流水和退款单分别排序、旧输入未提交时的下载范围。只有指定模拟店入口能下载。网页与独立插件共用 7 家在用店和 1 家搁置店。忽略与还原美国店后，网页未回复依次为 68、17、68，历史和资金均保留。
- 广告户分别断开和重连、9 个模板、5 个模拟账号、43 行视频及 42 张封面、三种来源的素材、取消排期失联后核对原编号均通过。选品验证 32 件、第二页 12 件、10 条本机货源与分站收藏。助手使用本机示例。
- 在 `reports/ops-1217-r22/pair-r22-iTg7gX` 重新比对 297 份插件、591 份服务文件。授权、并发和历史等 43 项通过。双配置与无插件网页登录见 `reports/operations-phase1-LMkaiO/result.json`。首次 `--advice` 缺测试文件，已在验证副本追加仅供测试的 `penalty-samples.mjs`，复验见 `reports/operations-phase1-C6gKeH/result.json`。相同工单号分站显示，未知代码不产生建议。三种启动器都不开启这个测试适配器，整包未改。
- `operations-clock-59i46l` 和 `operations-clock-JKVQsL` 在两个与五个隔离浏览器中分别从账户页完成 4 和 11 次预期登录，无额外请求。五站并行打开保持原到期时间和分数，同号异站不串店。短测只验证初始排期，未在 R22 等满 15 小时。
- `operations-commerce-` 下分组验证。`YQm9l2` 观察分钟变化、并发标记与回执丢失，`y3Looo` 验证部分失败各自保留金额和时间，`sdGWfa` 核对两种限流后未读项，`5f8IuH` 确认登出、重登、单站撤权、跨配置关闭标记都不触发重扫。
- R6～R21 共 16 个测试副本逐个原位升级并重跑。每个副本只新增一份备份，扩展 ID、登录偏好、深色紧凑、原定时和旧任务均保留。R7～R21 另测失联后核对原回执。R7 及 R15～R21 共 8 组加入会话过期再登录，只查回，无重发。日志见 `reports/ops-1216-paired/r22-updates.log` 和 `r22-states-0.log` 至 `r22-states-2.log`。

<a id="ops-funds-card-rates"></a>

## 2026-12-17 · 三张资金卡与到账时间

- [核对范围](operations-same-account-handoff.md#ops-funds-card-rates)。`reports/ops-1216-paired/t81-{money,scope,funds-filter,verify-shifts,final-payment-times}.log`。公开演示共八店，越南 8 笔，另外七店各 11 笔。二次核对每笔到账时间、状态、人民币、结算原币与六位汇率全部吻合。仅用空白访客配置访问同站公开页面，未登录、导出和操作标记。
- 同为在途 111,043.10 元。12 月 16 日 11:47 样例的两月回款分别为 44,906.36、95,311.35 元。17 日 18:37 分别为 50,931.55、91,653.80 元。排除搁置后为 42,823.45、81,218.39 元。只看英国为 8,108.10、10,435.41 元。回款到账筛选和参考汇率列表分开核对。
- 原英国样例第七笔 2,367.64 元在 12 月 16 日 12:55 才转入上月。精确时刻改为 12:53:52.058。已验前后 1 毫秒，付款跨年也覆盖。单笔不重复计入，保留未读全、无汇率和真实零值。
- 离线 1,448 项通过，无跳过，含资金和样表 41 项。网页 41 项、422 组尺寸、139 张截图。`reports/operations-web-ui/funds-month-rates-light.png` 为桌面键盘切换，`funds-previous-rates-dark-390.png` 为 390 像素深色触控切换。三种搁置范围下提示均在视口内，按 Esc 或点其他卡片关闭。

<a id="ops-fingerprint-status"></a>

## 2026-12-17 · 四种主图指纹和缓存恢复

- 本机 `reports/ops-1216-paired/t80-{fp,status,plain}.log` 与 `reports/ops-1217-public/verify-fingerprints.mjs` 逐店复验。208 件在架分别为已算 176、待重算 14、未算 12、纯色图 6。下架另 11 件。店铺和售价排序不改变原商品的状态。
- 列表、服务、只读查询及指纹 52 项，增量与旧任务 9 项，全量 1,446 项通过，0 跳过。先用 7 件商品复现缓存损坏漏重算，后验四张异常图片按各自标识读取，正常缓存不重读，失败的一张到下一轮才恢复。临时库模拟旧算法和无算法记录，核对增量重算后仅对应商品更新。示例账号没有上传或获取线上商品。
- 网页 40 项、422 组尺寸、137 张截图。确认新加坡 22 件的四种标签，键盘、鼠标、390 像素触屏、320 像素窄屏均可看说明。退出清除关联，换页关闭浮层，没有额外业务查询。见 `reports/operations-web-ui/product-fingerprint-{outdated-dark,plain-light,touch-390}.png`。[字段与边界](operations-same-account-handoff.md#ops-fingerprint-status)。

<a id="ops-brand-proof"></a>

## 2026-12-17 · 侵权商品来源、范围和状态

- 本机 `reports/ops-1216-paired/t79-{public,search,order,evidence}.log`，逐项核对[官网公开演示](https://vi.91jiguang.com/tk/products)和[判罚库](https://vi.91jiguang.com/tk/penalty-library)。仅限公开演示文字，禁止下载和商家操作。
- 商品列表、本机模拟库和只读助手 47 项通过。数据库切换同名词的有效范围，验证全局、分国和范围冲突、已忽略、改名失效和历史样本。来源样本不传店铺标识，徽标不带工单和范围。全量离线 1,443 项通过，0 跳过。工作簿 206 项一致。
- 网页两轮各 38 项、422 组尺寸和 134 张截图。1440 像素宽屏四栏查看，320 像素窗口滚到最后一张工单，无横向截断。核对浅色、深色、键盘开启、退出回焦、未同步单和已有违规跳转。见 `reports/operations-web-ui/risk-{global-sources-light,multi-country-dark,brand-origin-dark}.png`。未验证私服品牌提取或真实工单主图。[范围与差异](operations-same-account-handoff.md#ops-brand-proof)。

<a id="ops-r15-timed"></a>

## 2026-12-17 · R15 两组 15 小时通过

- [复验范围](operations-same-account-handoff.md#ops-r15-timed)。相对于 `reports/ops-1216-paired/pair-r15-cmzEaY/reports/`，`operations-clock-0orNFU/result.json` 共 7 个检查点，`operations-commerce-XkjsyZ/result.json` 共 22 个检查点。两份最终结果均为 `passed: true`，进程返回 0。
- 两组均检查了到期前后的真实请求。身份变化的站点未被覆盖，恢复后只补读一次。七组分项到期未触发商品重传。两站使用相同编号，仍单独验各自数据。未连接比特、广州、真店，也未把这轮记作双机或 20 小时验收。

<a id="ops-violation-shop-search"></a>

## 2026-12-17 · 店名检索和六页定位

- 全量离线 1,441 项通过，无跳过。原名变更、备注更新、同号跨站、二十位店铺号、已搁置店、严重、期限及筛选交集通过。没有用原名或店号代替店铺站点键。
- `node tests/operations-web-ui-smoke.mjs` 通过 37 项、421 组尺寸、132 张截图。六页用回车打开，逐项核对跳转顺序和店铺，退出恢复焦点和展开状态。核对本页只看、回退、空结果和重置。截图见 `reports/operations-web-ui/violation-shop-links.png`。
- `node operations-service/acceptance-sheets.mjs` 共 5 项通过。本机模拟账号按美国店原名、备注和编号分别下载 6 条。未提交泰国店名时仍为美国 6 条，应用后改为泰国 10 条。店码无匹配时禁用，重置后 42 条。工作簿 206 项逐行一致。未在原站执行导出。[依据与范围](operations-same-account-handoff.md#ops-violation-shop-search)。

<a id="ops-r21-local"></a>

## 2026-12-17 · R21 解压件复验

- [整包与复现](operations-same-account-handoff.md#ops-r21-local)。完整解压并核对 SHA-256 和路径。297 个插件文件排除版本文本后与 R20 相同。预览件比较了 601 个同名文件，10 个文件内容变化。店铺样本改用同一份 `preview-shops.mjs`，另增加 `web-sample-sheet.js`。进度页 17 个区间无错误或外部访问。随包工作簿与源提交一致，源版离线 1,435 项通过。
- 复验 15 个网页路由、独立启动、登录失效、启动冲突与本机传输。未预授权限时插件停在等待，服务未收到登录。预授本机权限的临时配置中四个页面同时登录，服务只收到一次请求。未操作用户的原生授权框。插件健康、商品、大盘和原商家页健康入口四组回归通过。
- `reports/ops-1217-r21/check/` 的三份星轨样表来自实际下载。保证金和在途各 8 家，第三页显示 2 条违规时导出全部匹配的 42 条。核对备注、币种、日期、顺序、流水和退款单分别排序、旧输入未提交时的下载范围。只有指定模拟店入口能下载。网页与独立插件共用 7 家在用店和 1 家搁置店。忽略与还原美国店后，网页未回复依次为 68、17、68，历史和资金均保留。
- 广告户分别断开和重连、9 个模板、5 个模拟账号、43 行视频及 42 张封面、三种来源的素材、取消排期失联后核对原编号均通过。选品验证 32 件、第二页 12 件、10 条本机货源与分站收藏。助手使用本机示例。
- 从解压件复制 `reports/ops-1217-r21/pair-r21-8m2q6O`，逐一核对 297 份插件和 590 份配套服务文件。授权、并发和历史等 43 项通过。双配置与独立网页登录 50 项通过，见 `reports/operations-phase1-uBdFj9/result.json`。同号两店分别读取，撤销标记失联后查回没有重发。60 秒后泰国店读取三页商品，美国站手动接管，没有覆盖原缓存。
- R6 至 R20 分别连续执行两次更新。每份恰有一份备份，升级前后文件逐一比较一致。沿用原路径和旧登录设置，保留插件标识、深色紧凑、定时与待核对任务。R6 没有商品回执机制，R7 至 R20 丢失的完成回执仅查回一次，同号另一站的任务保留。另验 R7、R15 至 R20 会话失效和重登后的核对。见 `reports/ops-1216-paired/r21-states-*.log`。

<a id="ops-violation-advice"></a>

## 2026-12-17 · 五类建议与申诉原值

- 官网只读复查 42 条。离线按原顺序独立对照每条类别、对象、材料数量和处理方式。验证 18 个代码经两次清理保持稳定，任意字符串、未知标签、冲突状态、原始对象和模拟标志不进入账号数据。四项专测及店铺摘要、服务合计 28 项通过。全量离线 1,440 项通过，0 跳过。工作簿与 206 条文档一致。
- `node operations-service/acceptance.mjs --advice` 使用两个独立 Chrome 和本机模拟服务，9 项检查通过。美国和泰国两条工单共用相同编号，建议分别为准备材料和等待审核，各自的官方文字、商品标题与工单对应。另一条未知代码只保留已有详情。两店总计查三单，只回传两个站点的已核商品。见 `reports/operations-phase1-Oa3YcR/result.json`。
- 网页 36 项、421 组尺寸、131 张截图。核对 320 像素窄屏、深浅色、按键开启、三层退出回焦、角标、无代码和原文清理。关键画面见 `reports/operations-web-ui/violation-{service-light,pending-dark,review-narrow,flag-narrow}.png`。切换主题不发新请求。未触发真实申诉、商品补查或商家网络访问。[核对范围](operations-same-account-handoff.md#ops-violation-advice)。

<a id="ops-finance-order"></a>

## 2026-12-17 · 独立排序与店名

- 官网游客演示逐列核对保证金币种 6 列、店铺 5 列、流水 4 列、退款单 1 列，另核店铺与健康各 4 列、大盘 3 列。英国店流水按金额降序首项 +400，升序和复位首项 −400，切换退款单排序不影响流水。回款可同时打开两店。
- 星轨网页模拟 35 项通过，421 组尺寸，127 张截图。另以 4 项下载验收覆盖美元 6 店在降序、升序、复位后的星轨样表行序。核对筛选、翻页、抽屉焦点、原名与备注及多店展开。离线 1,435 项通过，0 跳过。工作簿 206 行与文档一致。
- 保留既有同步列、官网未核实的个人账户项和原版 CSV 待办。见[交接](operations-same-account-handoff.md#ops-finance-order)。

<a id="ops-sample-sheets"></a>

## 2026-12-17 · 模拟店 CSV 下载

- `node operations-service/acceptance-sheets.mjs --keep-samples` 使用临时端口、独立 Chrome 和空模拟库。三张表的实际下载保存在本机 `reports/operations-sample-sheets/`。保证金全部 8 店、美元 6 店。在途全部 8 店、美元 1 店、仅搁置 1 店。违规按时间升序翻到第 3 页，页面有 2 条，文件完整包含按序的 42 条。未提交的词不改变范围。另验期限筛选、空结果、320 像素深色及宽屏浅色。
- 样表浏览器用例 4 项通过。切换登录、其他页面修改备注、退出和跳转中断后，旧页面未下发文件。核对时只读取同源总览。专测原下载流程的 `acceptance-csv.mjs` 5 项、`acceptance-menu.mjs` 17 项通过。非本机、非模拟、站点缺失、额外店铺、插件、无绑定或普通模拟服务没有授权版本。有效版本随店铺和登录改变。
- 离线 1,435 项通过，0 跳过。另验原币四位小数、负数、零、缺数、混合回款和长编号，带引号和换行的文本仍属于单一字段。工作簿与文档 206 行一致。93、142、153 保留部分实现。见[操作与边界](operations-same-account-handoff.md#ops-sample-sheets)。

<a id="ops-list-numbers"></a>

## 2026-12-17 · 页码与分页边界

- 独立未登录浏览器，仅访问公开演示，拦截写入、下载和跨站请求。[违规](https://vi.91jiguang.com/tk/violations)共 42 条，按 1、2、3、上一页显示 20、20、2、20 条，切每页 50 条再切 20 条回到第一页。[商品](https://vi.91jiguang.com/tk/products)全部 208 件，逐页核完 11 页，末页 8 件。筛出 112、125、147 件时分别有 6、7、8 页，从 8 页起显示省略号。第 6 页显示 1、…、5、6、7、…、11。
- [保证金](https://vi.91jiguang.com/tk/deposits)、[在途](https://vi.91jiguang.com/tk/funds)、[店铺](https://vi.91jiguang.com/tk/shops)、[健康](https://vi.91jiguang.com/tk/health)、[词库](https://vi.91jiguang.com/tk/keywords)、[判罚库](https://vi.91jiguang.com/tk/penalty-library)可见当前页和前后页按钮。资金表点击国家列没有触发明细或弹窗。对照记录在本机 `reports/ops-1216-paired/t74-{pager,long,mid,edge}.log`。
- 本机网页模拟 34 项通过，421 组尺寸，127 张截图。实测键盘、末页、重复点击、搜索草稿和在途翻页。离线测试 1,425 项通过，0 跳过。工作簿 206 行与逐项记录核对，未变更完成数。[操作说明](operations-same-account-handoff.md#ops-list-numbers)。

<a id="ops-r20-local"></a>

## 2026-12-17 · R20 解压件复验

- [本机更新包](operations-same-account-handoff.md#ops-r20-local)。与 R19 逐一核对 297 份插件文件，忽略版本号后，只有 `operations-bridge.js` 与 `operations-workspace.js` 变化。预览 602 份文件仅本机启动器和店铺样本脚本变化。工作簿与仓库版本完全一致。1,424 项源码离线测试通过。进度页 16 个区间无错误和外部请求。
- 未预授权的新配置打开插件，访问权限等待期间服务未收到登录请求，见 `reports/ops-1217-r20/check/first-permission.png`。在预授本机访问权限的临时副本中延迟返回两页的授权答复，让另外两页排队登录。四页共 1 次登录，退出后无新请求或网站弹窗。实测浏览器等待，不含人工点击原生允许、拒绝。
- 网页 15 个路由，保证金、按币种在途和月回款。启动冲突不干扰原会话，退出后换临时密码。广告户断开和重连、9 个模板试跑、三种视频来源与 5 个账号导出 43 行视频含 42 张缩略图均通过。模拟排期取消丢失回执后可刷新核对。只读助手 8 项工具可用。
- 同账号在用 7 店、搁置 1 店。美国店忽略前、忽略后和还原后网页未回复依次为 68、17、68，资金和历史记录保持一致。解压插件的运营中心健康页面、商品、大盘、原商家页健康入口四组界面回归通过。`reports/ops-1217-r20/pair-r20-pOh0N8` 由解压文件复制，297 份插件与 589 份配套服务、依赖逐一核对。授权、并发和历史等 43 项验证通过。独立网页及双配置 50 项见 `reports/operations-phase1-ZiAfkb/result.json`。
- R6 至 R19 各用独立目录执行两次更新，每份只产生一份备份，原版和新版文件逐一对照一致。使用原路径重新加载，14 份副本全部保留插件标识、深色紧凑、登录设置、健康定时和待核对任务。R7 至 R19 各查回丢失回执一次，另一站点保留。R6 没有该商品版本。登录过期另验 R7 和 R15 至 R19，未重发。详见 `reports/ops-1216-paired/r20-{updates,states-*}.log`。
- 首次重跑保证金撤销遇到「刚刚」与「1 分钟前」的文本差异。验收改比站点、具体同步时间、所有单元格、按钮状态和数据库快照。普通和跨分钟两次运行通过。旧页冲突返回 409，丢失撤销答复后只查回，不重发。未修改更新包。60 秒后泰国店读完 3 页商品，美国店由手动操作接管。两站同号商品在个人中心退出后同时清除风险提示。重登后复核授权并各自恢复，未重新检测。
- 保证金首次读取失败、首次有回款但无摘要、余额成功而三个明细沿用上次，均按分项实际时间显示。单独模拟限流，已取得的账户余额保留，不把跳过的退款当成空列表。1 小时恢复另作实测，不计入本次短流程。
- `--account-ui` 由实际个人中心表单登录、退出和再次登录。双配置收到 4 次登录。五个配置共 11 次，包含单独退出后再登录的 1 次，均成功。五配置同时重开不重读，混选后保持其他站点，单个退出不挤掉其余四个。见 `reports/ops-1216-paired/r20-ui-five.log` 和同目录 `r20-login-check2.log`。仅在同一台电脑上检测。实际计时及不同电脑结果另记。

<a id="ops-login-access"></a>

## 2026-12-17 · 初次访问与其他页面登录

- [操作说明](operations-same-account-handoff.md#ops-login-access)。全新临时 Chrome 配置，R19 解压件副本仅替换登录界面与后台模块。未预授本机权限，按登录后 1.4 秒仍在等浏览器确认，密码栏已清空，服务请求 0。向网页发送 Escape 后 600 毫秒仍在等待，关闭该页并重开后表单可再次操作。没有实测点击浏览器的允许和拒绝按钮。
- [脚本](../.trellis/tasks/archive/2026-12/12-17-ops-first-addon-run/verify-first.mjs)置于独立报告目录，读取 `check/manual/dist`。默认验证真实等待。加 `--tabs` 在临时扩展副本预授本机回环权限，四个个人中心页面共用一个真实后台，延迟返回两页的模拟权限答复和另一个页面的本机登录响应。第四页排队。服务仅收到 1 次登录，四页一致。另一页退出后迟到的授权没有再开登录页。日志见 `reports/ops-1216-paired/t73-{tabs,original-dialog2}.log`。
- 补测模拟拒绝和重试、清理后再申请、排队登录和网站交接。登录和健康页源码回归通过，个人中心截图包含深浅色，宽度覆盖 1440、1366、768、390、320。离线测试 1,424 项通过，0 跳过。离线进度页新增 R18 至 R19 以及 R19 至本次源码，共 16 个对照区间。工作簿 206 行与文档一致。

<a id="ops-r19-local"></a>

## 2026-12-17 · R19 解压件复验

- [Windows 本机整包](operations-same-account-handoff.md#ops-r19-local)解压后，比较 R18 和 R19 各 297 个插件文件，仅版本文本变化。602 份预览文件中 7 处变化，涉及模拟排期与店铺启动。离线表与仓库工作簿散列一致。进度页 15 个区间及 1440 至 320 宽度通过。仓库离线 1,423 项通过，未跳过。解压件 4 组插件界面及网页 15 个路由通过。
- 广告账户断开与恢复、九个模板试跑、三种视频来源、本地音频和封面。5 个账号导出 43 行视频及 42 张缩略图。模拟取消送达服务后丢弃答复。刷新列表和页面后保留「核对排期结果」。点击后确认取消，只有一次取消和一次核对请求。图见 `reports/ops-1217-r19/check/R19-time-review.png`。
- 复验两种本机模式的授权后登录、交接、独立退出和服务重开。美国店 101 / 153，未回复 51 条。单店忽略和还原后网页 68 → 17 → 68，8 店快照和在途资金不变。选品样本 32 件，第二页 12 件，白牌 16 件，现货 4 件，10 份报价。只读助手与网站的待办口径一致。测试浏览器临时副本预授回环权限，未实测人工允许。
- 另取解压件的 297 个插件文件和 589 个服务及依赖文件联测。五个配置、并发、历史与授权等 43 项通过。同机双配置加独立网页 50 项见 `reports/ops-1217-r19/pair-r19-vsF53O/reports/operations-phase1-lAQ6wo/result.json`。保证金人工标记、跨站同号、撤销回执失联及 60 秒后商品三页读取与手动优先通过。长时间观察按实际运行的版本另记。
- 日志见 `reports/ops-1216-paired/r19-*.log`。13 套独立测试副本各升级两次，均只备份一次。备份文件与旧包、新文件与当前包逐一比对一致。原路径加载，扩展 ID、深色紧凑、服务设置、健康定时及待核对记录保留。R7 至 R18 只查回原商品回执一次，不影响另一站点。R6 无此项。R7、R15、R16、R17、R18 过期重登后均保留旧任务且不重发。

<a id="ops-preview-pair"></a>

## 2026-12-17 · 同账号模拟店铺交叉核对

- [模拟账号步骤](operations-same-account-handoff.md#ops-preview-pair)。同一台电脑、一个独立的 Chrome for Testing 配置、一个随包服务。对浏览器临时副本预授回环权限并屏蔽外网，未测首次授权弹窗。启动「店铺操作模拟」后在插件登录，从菜单打开 /tk，网站仍为访客。用本次临时账号在网页主动登录，核对在用、搁置、未回复差评以及保证金和在途资金。
- 以美国店为例，差评抽屉显示 101 / 153，未回复 51 条，每页 20 条共 3 页。单店忽略、还原后，逐一对照 8 家店快照、7 个保证金操作入口和 8 行在途资金。插件退出，重开差评页无旧店铺，网站仍能读取。网页退出后读取返回 401。主动网页登录能交接到未登录的插件，重开差评页恢复 8 店，网页记录与原始记录相同。
- 脚本见 [verify-account.mjs](../.trellis/tasks/archive/2026-12/12-17-ops-fixture-account-pair/verify-account.mjs)。复制到 `reports/ops-1217-account`，在以上临时副本上运行 `node reports/ops-1217-account/verify-account.mjs 18 --pregrant`。日志为 `reports/ops-1216-paired/t72-pair.log`，图在 `reports/ops-1217-account/check/R18-pair-*.png`。独立进度页复核 R17 至 R18 和 R18 至本次源码两个区间，未结数保持 64。

<a id="ops-time-receipts"></a>

## 2026-12-17 · 197 定时发布失联

- 从 R18 解压的模拟服务复现，刷新列表为 0，第二次确认后原请求再到，产生两个不同编号的同一时间排期。用 `operations-service/acceptance-publishing.mjs` 复验改动。新建暂不送达，刷新页面并切换外观，待核编号保持不变。明确核对后再交付迟到请求，服务返回 409，原排期列表不增加。
- 取消成功后丢失答复，刷新列表依旧保留待核入口。首次查回再次丢答，原编号保留。第二次查回复核取消，未重复发送。服务测试覆盖过期重登、重启、并发、旧版取消、错误编号和错误动作。断开所有账号时能看到原排期，不能误取消。小屏沿用发布记录的逐行展示，视频、账号、时间、状态、操作均在可见范围内。
- 1440 浅色标准、320 深色紧凑、390 跟随系统标准。截图见 `reports/operations-publishing-8DLxfu/post-time-pending-*.png`。浏览器 15 项、定时与连接专项 17 项、离线 1,423 项通过。测试使用模拟账号和本机内存服务。[范围说明](operations-same-account-handoff.md#ops-time-receipts)。

<a id="ops-r18-local"></a>

## 2026-12-17 · R18 解压件和旧任务

使用[本机包](operations-same-account-handoff.md#ops-r18-local)重解文件。只用隔离浏览器和模拟店。核对 14 组进度区间、深浅色和窄屏，通过离线检查。15 个网页入口、插件打开 /tk、主动网页登录交接和两端独立退出通过。测试副本预授回环访问，未验证浏览器首次手动授权弹窗。

- 在途资金英国店 11 笔回款，按店直达已提取的保证金，核对两条流水和退款。健康与评价按差评数排序并核对新加坡店的回复。店铺模拟查看搁置时间、评价 101 / 153、未回复 51 条和第二页。选品 32 件、第二页 12 件、涨量 16 件、现货 4 件、货源报价 10 个。
- 广告户独立断开和重连、九个模板试跑及修改记录，模拟直发和草稿的独立编号。5 个模拟账号导出 43 行视频及 42 张缩略图。回环只读助手 8 个工具对照大盘待办、7 件商品、9 张工单和 4 条临期。服务端口占用和重启后的旧会话隔离通过。
- 解压件 297 个插件文件和 589 个服务及依赖文件逐一核对后，另加测试脚本。模拟五个设备、并发、历史、授权和开关等 43 项通过。两套插件及无插件浏览器同机 50 项见 `reports/ops-1217-r18/pair-r18-1h17aC/reports/operations-phase1-wxM7Ab/result.json`。插件四组回归和仓库 1,420 项离线检查通过。复验日志在 `reports/ops-1216-paired/r18-*.log`，长时间测试单独统计。
- 核对泰国站和美国站同号不互串，重复 ID 无结果，撤销失联不重投。实际等 60 秒，泰国模拟商品读三页，中途每页改为 2 条。美国站遇手动读取让行，未覆盖旧缓存。
- R6～R17 的 12 个模拟安装各升级两次，各有且只有一份旧版备份，原包及新文件的散列分别一致。逐版加载浏览器原路径，扩展 ID、深色紧凑、服务设置、健康定时和待核对旧任务均保留。R7～R17 商品回执只核对一次，另一站保持原状，R6 尚无此功能。R7、R15、R16、R17 的旧会话过期后重新登录，保留待核记录不重发。

<a id="ops-progress-evidence"></a>

## 2026-12-17 · 离线进度页筛选待核内容

[开发交接](operations-same-account-handoff.md#ops-progress-evidence)。本轮以 `e35341f` 的 206 项进度和工作区新增分类预验。打包时从对应 Git 提交重建。

- 64 个未结编号逐项比对。七类筛选遍历全页，校验重号、漏号、已完成混入和内容缺失。搜索「重绑条件」后展开第 80 项，键盘和触屏宽度均检查。切到 09:34 至 R8 后不显示现版核验说明。第 93 项可用一期和导出原件两个筛选定位。重置后恢复总表。
- `reports/ops-1217-progress` 保留 1366 像素浅色和 320 像素深色截图。另验 1440、1024、768、390 像素和跟随系统。`reports/ops-1216-paired/proof-ui.log` 14 个对比区间、外部请求 0、错误 0。`proof-offline.log` 1,420 项离线通过，无跳过。

<a id="ops-read-todo"></a>

## 2026-12-17 · 模拟助手待办和明细联查

[开发交接](operations-same-account-handoff.md#ops-read-todo)。`reports/ops-1217-public/guest-developer-spec.mjs` 及 `guest-developer-parameters.mjs` 核对公开说明。`guest-developer-docs.mjs` 已读到指南，首次在原标签等待文档跳转超时，后续直接打开站内文档链接成功。

- `reports/ops-1216-paired/70-before.log` 复现缺少 todo、无同步时间、补缴顺序差异及组合参数提示不明。`70-read.log` 修复后 69 项通过。测单站、无站点、只有搁置店、关闭统计、过期申诉、已撤销授权、滚动 60 秒边界和第 601 次查询。模拟响应不得有令牌、请求头和买家明细。
- 1、3、7、30、60、90 天截止条件及三种补缴条件双向排序逐一比对。新旧大盘字段、资金旧明细时间、只有判罚的商品、店铺与商品清单不同时间已核。`70-offline.log` 1,419 项离线通过，未跳过。`reports/ops-1215-inventory/batch70` 复查三处进度文字、公式及 206 行。

<a id="ops-funds-shop-links"></a>

## 2026-12-17 · 搁置店保证金和回款直达

[开发交接](operations-same-account-handoff.md#ops-funds-shop-links)。`reports/ops-1217-public` 下的 `guest-money-gb-menu.mjs`、`guest-money-direct.mjs`、`guest-money-funds-records.mjs` 只读公开演示。没有访问真实店铺、调用财务服务或修改标记。

- 19 位模拟店号、只带名称、错名称、旧站点键、重复参数、同号异站、无此店铺、补缴、手动过滤与后退。390 像素触屏从英国店回款跳保证金，详情关闭后焦点回到触发控件。`reports/operations-web-ui/deposit-gb-shop-link.png`。12 月 17 日 13 时 33 分的样本时钟核对两个月的到账记录、币种和退款日期。
- `reports/ops-1216-paired/69-unit.log` 103 项，`69-ui.log` 33 项、421 组尺寸、127 张截图，`69-offline.log` 1,414 项通过，跳过 0 项。`reports/ops-1215-inventory/batch69` 复核 8 格、公式和 206 行。
- `69-markers.log` 指向 `reports/operations-commerce-yqqDVq/result.json`。本机泰美两家模拟店登录后，只标记泰国店。独立标签用该店编号配美国店名称，仍只显示泰国店。验已标记店明细、刷新、双店号为空、旧窗口冲突、撤销及回执丢失。查看没有新增写入。

<a id="ops-review-replies"></a>

## 2026-12-17 · 已回复、暂无差评与未同步

[开发交接](operations-same-account-handoff.md#ops-review-replies)。官网只读访客演示。`reports/ops-1217-public` 下 `guest-reply-sg.mjs` 核对新加坡店，`guest-review-order.mjs` 按八种排序直达公开页。`guest-health-sort-fields.mjs`、`guest-review-counts.mjs`、`guest-review-range.mjs` 核对字段和筛选。演示未提交任何数据。

- 官网和星轨模拟店七行顺序逐一比对。健康分以 100 到 41 或反向排列，缺值最后。差评降序为 PH、TH、VN、US、MY、ID、SG。ID 和 SG 都有一条，普通率作为第二排序字段。完整账户样本另测行内商责率相反、普通率缺值、未回复和严重店群。
- 新加坡店通过键盘选择未回复，明确显示已回复。中好评示例为新加坡 3 和 126，菲律宾 9 和 164。登录样本使用本店的 0，忽略演示值。测重复编号、未知回复、已有中好评数量但没有差评、空站、缺同步、失败、旧快照、时间边界、查看原图、保留历史状态和分层返回焦点。`reports/operations-web-ui/review-replied-light.png` 和 `review-unknown-compact.png` 分别覆盖浅色标准、320 像素深色紧凑。
- `reports/ops-1216-paired/68-unit.log` 52 项，`68-ui.log` 33 项网页检查、421 组尺寸、126 张截图，`68-offline.log` 1,412 项通过，跳过 0。`reports/ops-1215-inventory/batch68` 校验 8 格、公式和所有 206 行。

<a id="ops-silent-pages"></a>

## 2026-12-17 · 跨站商品预检和分页

[开发交接](operations-same-account-handoff.md#ops-silent-pages)。本轮只改读取与验收，沿用商品管理、网页商品与资金页面。日志在 `reports/ops-1216-paired`。

- `67-silent.log` 对应 `operations-commerce-SVr9Gn/result.json`。`node operations-service/acceptance-commerce.mjs --silent` 使用独立扩展、本机回环和模拟泰美两店。三次延迟均为 60,016 毫秒。泰站同店计时两次，提交一次。首页请求 50 件，实际页长 2，第三页先于第二页，5 个大整数编号仍按序入库。美站首屏让位，手动读回两件，不写数量、缓存或商品。核对不传私有样本、完整网址和登录凭据。
- `67-timer.log` 为原计时测试，60,123 毫秒后只读本站一次，另一站未确认记录保留。`67-manual.log` 对应 `operations-commerce-UItNp5/result.json`。两家手动商品、资金和七组数据通过，重开只更新数量。
- `67-product.log` 76 项通过，涵盖未同步与空店、9,999 件分 50 批、10,000 件只记数量、乱序、跨店、缺页、失联、撤权和手动优先。`67-offline.log` 全量 1,410 项通过，无跳过。`reports/ops-1215-inventory/batch67` 校验 5 格、公式以及全部 206 行。

<a id="ops-shelf-indicators"></a>

## 2026-12-17 · 店铺管理、旧库和设备隔离

[开发交接](operations-same-account-handoff.md#ops-shelf-indicators)。`reports/ops-1217-public` 下的 `guest-grant-labels.mjs`、`guest-shelf-time.mjs`、`guest-shelf-tab.mjs`、`guest-shelf-indicators.mjs`、`guest-label-hover.mjs`、`guest-tag-list.mjs` 记录官网访客复核内容。

- 测试同授权多站、无时间旧记录、重启、新一轮搁置、批量冲突回滚、插件折叠与网页还原。网页按秒显示北京时间，设备侧不增加时间。资金和快照继续按原范围返回。旧库测试只在临时数据库执行。
- 测试深浅色、标准与紧凑、键盘提示、320 像素窄屏和滚动。核对演示 7 店与 1 店分离、不同站点同号、撤销后的工单和 0、30 单额度。登录态模拟泰美两店验证商品、资金和额度。
- `reports/ops-1216-paired` 的 `66-shop-unit.log` 80 项，`66-shelf-grants.log` 12 项，`66-commerce.log` 泰美同号，`66-ui.log` 32 项、420 组尺寸、124 张截图。`reports/ops-1215-inventory/batch66` 复核 6 处更新、公式和 206 行。 `66-paired.log` 指向 `operations-phase1-mEpX0M/result.json`，两配置 50 项通过。`66-offline.log` 全量离线 1,403 项通过，跳过 0 项。

<a id="ops-r17-local"></a>

## 2026-12-17 · R17 解压件与旧任务复验

[整包说明](operations-same-account-handoff.md#ops-r17-local)。使用本机回环、独立浏览器配置和模拟店。压缩件重解，进度页 13 组对照、深浅色和窄屏，无外联。15 个网页入口、插件打开 /tk、主动网页登录交接和独立退出通过。回环权限在临时副本预授，首次手动确认弹窗未验证。

- 复核 7 天申诉筛出 10 条，临期 4 条，保证金补缴、可提取和在途 8 行。店铺模拟核对评价 101 / 153、第二页和未回复 51 条，词库导入文件可编辑、预览、取消。选品 32 件，第二页 12 件，涨量 16 件、现货 4 件及报价 10 个。
- 同号不同账号的广告记录隔离、九个模板试跑、模拟直发和草稿分别记录、单独删除后刷新。5 个模拟账号导出视频 43 行、42 张缩略图。回环只读助手 8 项工具覆盖 7 件商品、9 张工单和 4 个即将到期时限。配套服务重启、端口占用和旧会话隔离通过。
- 从解压件复制并逐文件比对 296 个插件文件、589 个服务及依赖文件后，另加测试脚本。五个模拟设备、历史快照、跨站授权、并发及开关等 42 项通过。短测日志见 `reports/ops-1216-paired/r17-*.log`。
- 11 个旧副本均连续运行两次升级，只生成一个旧版备份，逐文件散列与各自发布的测试档案一致，升级后逐一吻合新版 296 个文件。使用独立配置复验原目录加载，R6～R16 的扩展 ID、深色紧凑、健康定时、服务地址和旧任务保留，密码框仍为空。R7～R16 的失联商品回执只查一次，不影响另一站。R6 当时无此功能。R7、R15、R16 在旧会话失效后重登仍保留原待核对记录，不重发。
- 两套插件和无插件浏览器同机验收 50 条，覆盖网站和插件退出、忽略与恢复、混选、五个工作簿、开关、重启及首次授权确认，详见 `reports/ops-1217-r17/pair-r17-G9VAn9/reports/operations-phase1-Vnpn0N/result.json`。仓库全量离线 1,401 项、插件四组界面回归通过。网页联测中快进时钟的检查与真实时间复验分开记录。真实时间复验另记，均为同机隔离验收。

<a id="ops-csv-scope"></a>

## 2026-12-17 · 临期与网页文件处理

[开发交接](operations-same-account-handoff.md#ops-csv-scope)。原站只读公开演示，所有实际下载均来自隔离的本机服务。`reports/ops-1217-public/csv-due-ranges.mjs`、`csv-due-view.mjs`、`csv-selection.mjs` 和 `csv-key-map.mjs` 记录复验范围。

- 1、3、7、30、90 天对应 1、4、10、12、12 条，0、91 和小数不使用期限。勾选临期 4 条，返回修改筛选保留未提交文本。旧待处理链接与近 7 天组合核对。验证 8 种申诉、11 种处罚和 5 类保证金双向排序。
- 3 页下载只给无业务列的测试文件。核对中文名、两个默认名、BOM 和换行、大整数店铺编号、选店后同号跨站、空响应、登录页代替文件、重复点击、失败重试、旧页、登录过期和绑定变化。无模拟来源时访客和空账号提示不触发下载。
- `reports/ops-1216-paired/65-scope.log` 54 项，`65-csv.log` 5 项，`65-menu.log` 17 项，`65-web.log` 31 项、419 组尺寸、121 张截图。`reports/ops-1215-inventory/batch65` 复核 10 处单元格更新、公式及全部 206 行。 `65-offline.log` 全量离线 1,401 项通过，无跳过。

<a id="ops-publishing-receipts"></a>

## 2026-12-17 · 模拟直发与草稿回查

[开发交接](operations-same-account-handoff.md#ops-publishing-receipts)。发布和广告账号关联离线专项 27 项、发布页 15 项、广告页 31 项及网站入口 17 项全部通过。仅使用本机模拟数据。

- 取消确认没有写入。自行上传直发不选 AI，生成记录直发固定标注，模拟草稿不带直发参数及视频号。模拟丢失直发回执，刷新页面后凭原编号查回，未再次写入。随后只删除草稿，模拟响应丢失后查回，另两条直发仍在。断开再接回、另一页旧版本、跨页视频带图导出和已有挂车样例通过。
- `reports/operations-publishing-46Hjhv/receipt-narrow.png`、`receipt-list.png` 和 `receipt-inbox.png`。桌面与深色紧凑模式下检查 768、390 和 320 像素，模拟发布号与视频号能完整阅读，删除按钮不遮挡编号。定时、现在发和收件箱切换不误用上次的确认信息。
- `reports/ops-1216-paired/64-publishing.log`、`64-publish-final.log`、`64-ads-web.log`、`64-menu.log` 和 `64-offline.log`，全量离线 1,395 项通过，无跳过。`reports/ops-1215-inventory/batch64` 复核工作簿 12 处更新，公式与全部 206 行一致。

<a id="ops-ad-receipt-history"></a>

## 2026-12-17 · 广告历史与到期

[开发交接](operations-same-account-handoff.md#ops-ad-receipt-history)。广告专项 61 项及追加的服务时钟测试通过。31 项本机浏览器和通道验收通过，使用独立回环服务，未连接外部广告账户。

- 两个 11001 计划分属 8101 和 8102，按户显示各自的预算和 ROI。美元和泰铢不折算。第二窗口先改单个计划，第一窗口提交两条，变更冲突一条。失败行拟改 251.11，原值与结果都是 60 美元。一次修改期间网络丢回执，刷新后查看历史仍为待核对，查询原编号后恢复操作。
- 41 条变更跨三页，中途新改不重复旧行。撤销、旧版本、插件、未登录、其他来源和普通服务均复验。模拟时钟差 1 毫秒时仍可读试运行，刚满 30 天后原记录不可见。旧会话失效，重新登录后规则组、原编号、手动调整仍在。重放不复活旧记录。
- `reports/operations-advertising-HphthW/adjustments-dark.png`、`adjustments-mobile.png` 和 `adjustments-light.png` 核对桌面、窄屏、深浅两色。320、390、768 像素不越界。`reports/ops-1216-paired/63-ads.log`、`63-30days.log`、`63-ads-web.log`，`reports/ops-1215-inventory/batch63` 验证 13 处、公式与 206 行。
- `reports/ops-1216-paired/63-offline.log` 离线 1,391 项通过，无跳过。

<a id="ops-brand-scope"></a>

## 2026-12-17 · 品牌词列表和证据

[开发交接](operations-same-account-handoff.md#ops-brand-scope)。本机 81 项商品和只读查询通过，含精确大整数编号、55 行翻页、无次数、同名和不同范围、忽略全局后恢复、未知旧值、危险文本转义。账号服务内保留原始 15 次的分国记录，恢复后商品中风险提示不丢失。

- `reports/ops-1215-inventory/batch62` 对三处更新、公式及 206 行逐项复核。离线测试 1,387 项通过，无跳过。
- 网页 31 项、419 组尺寸及 121 张截图通过。390 像素窄屏提示不拆行，1440 像素深色键盘触发后可用 Esc 关闭。筛选后重置仍按原顺序翻两页，再切换页面只保留一次访客总览读取。见 `reports/operations-web-ui/brand-countries-narrow.png` 与 `brand-countries-dark.png`，`reports/ops-1216-paired/62-scope.log`、`62final-web.log`、`62-offline.log`。

<a id="ops-keyword-import-preview"></a>

## 2026-12-17 · 个人词预览、已知失败和待核对

[开发交接](operations-same-account-handoff.md#ops-keyword-import-preview)。仅在本机模拟账号做写入和删除，使用公开演示核对十四个编号顺序及各状态数。官网访客界面不改任何记录。星轨按已通过 3 条、待审核 2 条、个人已生效 8 条和已拒绝 1 条核对，审核筛选排除全部个人词。键盘从删除键反向进入状态说明，Esc 关闭，鼠标悬停与直接点击复验。

- 词库、商品和本机只读查询 78 项通过。大小写和连续空白、七种分隔符、带标点的词、首行表头、无效编码和重复编号均覆盖。个人与全局隔离，非本人词不能靠传入参数删除。只接受总数匹配、失败项属于本批的确定回执。
- 浏览器覆盖 UTF-8、GBK、错选文件保留草稿、未确认不发送、确认后关闭刷新、明确失败可改、部分失败按原文列出。2,001 行预览 50 行，三批中的第二批失联，停在 1,000 条待核对，保留最后一条未发送。320、390、768 像素核对不溢出。`reports/operations-keywords/import-light.png` 为 1440 标准，`import-dark.png` 为 390 紧凑。`partial.png` 中的尖括号测试文本按原文显示。
- `reports/ops-1215-inventory/batch61` 核对五处文字、公式和 206 行一致性。
- 登录前后菜单 17 项、网页 30 项、419 组尺寸及 119 张截图通过。泰国与美国两站 10 个商品共用 5 个编号，重复导入个人词后只匹配目标泰国商品，删除后列表完整。离线 1,384 项通过，无跳过。证据 `reports/ops-1216-paired/61-menu.log`、`61-commerce.log`、`61-web.log`、`61final-offline.log`。

<a id="ops-refund-order-keys"></a>

## 2026-12-17 · 退款列表、备用编号与列显示

[开发交接](operations-same-account-handoff.md#ops-refund-order-keys)。复测仅用模拟响应。原包读取与归一化函数在离线隔离环境运行，同样本核对九种明确字段优先、一层展开、首个备用键、0、60 个标量的边界和未知列表顺序。第 21 条更换列表名后仍按原次序保存，长整数字面量无损。保护用例涵盖买家、银行、深层 ID、部分缺字段、截断、同名冲突与旧时间。

- `reports/ops-1216-paired/refund60-scope.log` 共 88 项通过。用未四舍五入的长整数字符串和已失精度的数值分别测试。前者在商家响应解析阶段保留，后者不能在归一化阶段成为单号。仅在已授权的详情查看退款。
- `node tests/operations-web-ui-smoke.mjs` 通过 30 项网页检查、419 组尺寸，118 张截图。`reports/operations-web-ui/deposit-refund.png` 复核深色英国模拟店四列、400.00 英镑、跨日时间及金额排序。退款不自动计提取。保留无记录、浅色及手机窄屏回归。
- `reports/ops-1215-inventory/batch60` 校验三处文本、汇总公式和 206 行一致性。 `60-offline.log` 所列 1,380 项离线测试全部通过，无跳过。

<a id="ops-r16-local"></a>

## 2026-12-17 · R16 解压件与旧副本升级

[整包与注意事项](operations-same-account-handoff.md#ops-r16-local)。使用本机临时浏览器及模拟商家页，解压校验、插件加载、离线页 12 段对照、15 个网页入口和浅深色插件四组回归通过。离线页无外联。网页与插件的登录交接和独立退出已验。回环地址权限只在测试副本预先授予，首次手动确认弹窗未验证。

- 本机演示核对普通差评率、分币折算、保证金筛选和店铺读取时间。独立模拟数据核对评价 101 / 153、第二页和 51 条未回复，搁置和资金状态分别验证。临时登录重启失效，端口占用不影响既有会话。
- 选品第二页 12 件，涨量 16 件、现货 4 件、报价 10 个。广告九个模板只试跑。五个模拟发布账号，导出 43 行、42 个缩略图，预览、排期、撤销和重开均通过。本机只读助手八个工具核对七件商品、九张工单及四个将到期时限。
- R6～R15 各用临时目录升级两次，只留一份旧备份。逐文件核对备份与旧包相同，安装后的 296 个文件与新版相同。十个独立浏览器配置保留扩展 ID、深色紧凑、账号地址偏好、健康计时和旧任务。密码框保持空白。R7～R15 模拟商品回执失联，只查一次，其他站点不变。R6 原无该回执。
- 从解压件逐文件核对 296 个插件文件、586 个服务及依赖文件。另加隔离测试脚本，同机五个模拟设备、重启、撤销、部分失败、定时和分批回归 42 项全部通过。日志见 `reports/ops-1216-paired/r16-*.log`。
- 另验 R7、R15 在旧会话失效后换新会话，原待核对回执仍可追溯，未重复提交。解压件配套服务加两套隔离插件和一个无插件网页通过 `operations-service/acceptance.mjs`，含混选忽略、另一端恢复、导出、开关及会话。测试目录 `reports/ops-1217-r16/pair-r16-o72vVu/reports/operations-phase1-LcEjPJ/`。首轮缺测试用工作簿辅助文件，补入测试副本和复现脚本后通过，压缩包未修改。此项为同机测试。

<a id="ops-shop-sync-times"></a>

## 2026-12-17 · 店铺时间、跳转与同值排序

[开发交接](operations-same-account-handoff.md#ops-shop-sync-times)。官网未登录公开演示中逐店悬停核对时间。美国、新加坡、泰国、马来西亚、菲律宾、越南和印尼依次显示 6、9、14、32、48 分钟，3 小时、1 天。越南店 57 条商品链接，商品时间显示未同步。官网本次未访问本人数据。

- 90 个本机专项通过，覆盖原店铺、读取、商品、旧库、排序和其他网页功能。另验链接数、SPS、健康分、保证金八种直达升降序，双向同值、缺值、混币和同毫秒顺序。在 30 天整秒边界前后、从未同步、旧指标加新资金、已搁置和单独商品更新场景核对大盘和筛选。原先按传入顺序的限单用例，按已核同值顺序调整，仍是同三家店。
- `node tests/operations-web-ui-smoke.mjs` 通过 30 项、419 组尺寸、118 张截图。复查 `reports/operations-web-ui/shop-time-light.png` 及 `shop-time-dark.png`，键盘聚焦和鼠标悬停均可查看时间，Esc 清理说明，320 宽无越界。主题及密度切换不发业务请求。日志在 `reports/ops-1216-paired/59-*.log`。
- 全量 `node --test --test-concurrency=4 --test-reporter=spec tests/*.test.mjs` 通过 1,375 项，无跳过。首次回归发现资金样本时间丢秒和同一时刻的输入顺序假设。保留资金的独立时刻。81 店按 20 条逐页核对不重不漏，倒序输入的 100 条视图与五页合并一致，含 51 条记录的旧店可在末页打开。
- `reports/ops-1215-inventory/batch59` 核对 206 行、6 处更新和汇总公式。92 调整为部分实现，保留实际账号待核。

<a id="ops-health-batch"></a>

## 2026-12-17 · 违规和差评共同分批

[交接](operations-same-account-handoff.md#ops-health-batch)。均为隔离的模拟店，网页和插件只读已保存的完整结果。

- `npm.cmd test` 通过 1,373 项，无跳过。`tests/operations-sync.test.mjs` 验证空结果、199、200、201、混合排列、两种各 1,000 条的拆分和换店、切账号、拒绝、超时及错误回执。`tests/operations-binding.test.mjs` 用插件桥和实际服务完成 400 条违规加一条差评，另一站保留一条。
- 同步、绑定、历史和补查共 38 项通过。`operations-service/acceptance-history.mjs` 以 245 条违规和 156 条差评跨三批验证。首批后重开服务，前两批网页和两设备都读旧结果。末批同毫秒更新一次，普通率分母仍为 161。断批、旧序号、跨站、改包、撤权、重登和重复提交均核对。`acceptance-penalty.mjs` 重放首尾回执，仅一次取得补查任务。另跑授权、并发及补查基础回归 19 项，部分用例重叠。
- `node operations-service/acceptance.mjs` 两个插件配置及无插件网页通过。`node tests/operations-health-ui-smoke.mjs --source` 浅色、深色、筛选及导出复验通过。记录在 `reports/operations-phase1-hE0UMe/result.json` 及 `reports/ops-1216-paired/58-*.log`。
- `reports/ops-1215-inventory/batch58` 复核 206 行，更新 7 处及公式缓存。75 改为部分实现。保留 73、94 的外部待核记录。

<a id="ops-window-rates"></a>

## 2026-12-17 · 近 30 天差评率的分母、店群和导出

[开发交接](operations-same-account-handoff.md#ops-window-rates)。另核对 12 月 17 日未登录官网公开演示。大盘、健康和演示数据资源指纹前 16 位分别为 `b03ed58232b82e34`、`d4da5fbd4f16444b`、`c2bdb2b569044821`。未使用本人店铺数据。以下均在本机用模拟店完成。

- 78 项离线专项通过。`operations-health`、`operations-web-dashboard`、`operations-binding`、`shop-health` 覆盖站点内去重、正好 30 天、逾期、缺失、失败、重复、极小值和零值。21 店 21 / 100，翻页仍为 21%。仅看未回复店时为 1 / 80，显示 1.3%。演示 127 种组合保留。
- `operations-service/acceptance-history.mjs` 和 `acceptance-grants.mjs` 共 19 项通过。两个站点同名评价号分别为 1 / 4 和 1 / 96。两站合计 2%，网页搁置第一站后只算第二站，插件全账号仍为 2%。服务重开、到期前后 1 毫秒、过期回执、伪造比例、部分读取和重复编号均复核。
- `node operations-service/acceptance.mjs` 两插件配置和独立网页通过。两店各一条差评、一条中评和一条好评。普通率 2 / 6，商责率 1%。五份工作簿逐站核对两列、勾选范围及明细。未传中好评正文或买家资料。记录 `reports/operations-phase1-LWia0z/result.json`。
- `node tests/operations-web-ui-smoke.mjs` 通过 30 项、419 组尺寸、116 张截图。模拟历史总数 5021，窗口 153 条，差评 101 条，顶部 66%、单行商责率 0%。去掉窗口数后顶部为 —，恢复数据后回到 66%。`node tests/operations-health-ui-smoke.mjs --source` 深浅色、排序、选店和导出复验通过。记录在 `reports/ops-1216-paired/r16-*-57.log`。
- Excel 逐项复核全部 206 行，状态更新 4 项。检查 13 个单元格、汇总缓存和布局，见 `reports/ops-1215-inventory/batch57/check-*.png`。

<a id="ops-money-rates"></a>

## 2026-12-17 · 混合币种、补缴直达和冻结缺值

[交接](operations-same-account-handoff.md#ops-money-rates)。12 月 17 日仅通过未登录的公开演示核对三种筛选及页面显示规则。`reports/ops-1217-public` 中的 `issues-visible.mjs`、`money-fields.mjs`、`sample-calculation.mjs` 供对照。访客页面资源指纹前 16 位为保证金 `2962b3331693c73b`、在途 `a15d6b0cba5d2ec4`、公开样例 `c2bdb2b569044821`。未下载本人文件。

- `npm.cmd test` 通过 1,364 项，跳过 0。专项 37 项。两笔 0.0049 按同币种先相加再折算。验证正负值、半分、错误或继承的汇率、有效零值及独立的月度缺价。输入泰铢 100、美金 2、人民币 5 和缺价的欧元 20，给定两种模拟汇率后只有 28.40 元可合计。本月 2.72 元，上月仅有未报价的英镑，显示 —。
- `node tests/operations-web-ui-smoke.mjs` 复验深浅色、标准与紧凑、320～2560 宽度、触屏、汇率悬停和收起。三种筛选按行数和默认值核对。点取消后确认控件移除，地址清除补缴条件，币种仍为美金，共 6 店。无额外业务请求。见 `reports/operations-web-ui/deposits-payable-2560.png`。
- `node operations-service/acceptance-commerce.mjs` 与 `--partial` 模式均通过。美国、泰国模拟店均无当前估值。在途卡与币种表提示缺汇率，人民币回款仍可读。首次失败、分项旧值、历史时间和单店明细保留。记录见 `reports/ops-1216-paired/r16-finance-page-56.log`、`r16-finance-partial-56.log`、`r16-web-finance-56b.log`、`r16-56-all.log`。
- 逐项表同步 9 行，状态更新 4 项。Excel 的 206 项、公式缓存、链接、筛选、样式及冻结窗格已复核。见 `reports/ops-1215-inventory/batch56/check-*.png`。

<a id="ops-natural-time"></a>

## 2026-12-17 · 自然计时、公开演示跨日与 R15 带数据升级

[开发交接](operations-same-account-handoff.md#ops-natural-time)。以下时间均为北京时间。开发期测试从 12 月 16 日早间启动，使用开测时的本机版本。R15 解压件用另一批临时配置。两批均未改系统或业务时钟，未访问真实商家。

| 测试 | 到期前 | 到期及重复检查 |
| --- | --- | --- |
| 开发期健康 15 小时 | 14:43:06 两配置只重查开关，23:41:34 两站无提前读取 | 美国站 23:42:41、泰国站 23:42:57 各一次定时事件。美国站四组保存一次。泰国站身份变化时无业务读取，恢复后补一次。23:43:05 两站再开均无重复 |
| 开发期七组 15 小时 | 23:56:19 泰国站首屏只更新数量 | 23:57:56 核对身份、SPS、成长、保证金、在途、健康分及关联违规，观察时间一致。商品到期时间和美国站均未改 |
| 开发期商品 20 小时 | 12 月 17 日 04:56:19 首屏只更新数量。到期为 04:57:15.670 | 04:57:19.970 开始，04:57:20.054 确认。商品首次两站各一轮，本次仅泰国增量一轮。共三次开始、上传和完成。04:57:23 重开只更新数量 |
| R15 分项失败和限流 | 泰国结算受限，03:02 后一小时内不提前补读。美国保证金流水受限，保留账户并跳过退款 | 04:02:47 只补资金、健康、违规。另一站和两店目录不变。另一组独立测试按 5、15、30、60 分钟间隔重试美国站 SPS，04:59:48 恢复 |
| R15 商品提示 | 待检测和已有结果分开，关停同时清两页，到期前无空闲轮询 | 03:17:28 泰国站满 15 分钟，04:02:51 美国站满一小时。各在重开时只读本站提示，无商品重传或健康、资金改写 |

- 开发期证据为 `reports/operations-clock-8bLUXl/result.json`、`reports/operations-commerce-xd0zW5/result.json`，均有 `passed: true`。官网演示见 `reports/ops-1216-paired/confirmed-refund-state2.log`、`confirmed-wd-1217.log`。仅对比公开演示的冻结、扣款、提取和退款时分。
- R15 解压件逐文件核对了 296 个插件、585 个服务及依赖文件。`reports/ops-1216-paired` 下的 `r15-paired-*.log` 与 `pair-r15-cmzEaY/reports` 分开记录实际运行。五个隔离配置并发重登与混选、同号双站十件商品、两站各两条流水一笔退款、标记丢失答复、旧数据时间及 60 秒预检通过。预检同时触发只放行一次，保留另一站待核回执。
- 带状态更新另用独立目录。`r15-upgrade-state-1.log`、`r15-upgrade-state-2.log` 为九版保留原配置检查。R7～R14 在原插件商品模块制造丢失答复。R15 重开只调用一次 `products/status`，再次核对无重复上传。`r15-upgrade-state-renew.log` 中 R7、R14 登出再登录后原回执查询返回 409，原记录仍在。R6 未引入商品模块，不做该步。
- `npm.cmd test` 通过 1,361 项，跳过 0，记录 `r15-post-pair-all.log`。六组不兼容的计时参数均在创建环境前拒绝。测试入口 `node operations-service/acceptance-commerce.mjs --natural --metrics-only` 单验四次退避和七组满 15 小时后的复读。原 `--natural` 仍需跑完 20 小时商品更新。
- Excel 和逐项表更新 11 条说明、3 条汇总。206 项状态不变。逐项重读、公式缓存、筛选、链接、样式和冻结窗格检查通过。图见 `reports/ops-1215-inventory/batch55/check-*.png`。

<a id="ops-r15-local"></a>

## 2026-12-17 · R15 离线对照、解压插件与九版升级

[安装与入口](operations-same-account-handoff.md#ops-r15-local)。隔离构建核对 15 个锁定服务依赖、296 个插件文件和 75 个网页资源。整包 610 个文件，最长路径 109。压缩包的 SHA-256 与校验表一致。工作簿与源提交逐字节一致，保留 26 条极光官网引用，未发现宏与外部数据源。

- 离线页复测 11 个区间、两种主题和密度、键盘展开及 320～1440 像素宽度。未发外部请求。切换区间复验 104 → 104 和 104 → 72。
- 三个本机入口由解压件启动。访客资金八站、登录后 15 条网页路径、八项只读查询、重启换密与端口冲突已验。店铺样例复验泰国 32 → 16 → 4、前十家报价。广告和发布复验九个模板、模拟连接、选片与排期、43 行视频和 42 张封面。
- 解压插件复制到隔离目录，按文件核对后，用测试用的模拟商家和通信接口运行健康与评价、TK 商品、运营大盘和 TK 健康四组检查。原插件服务地址为空。另用临时配置预授本机地址，复验独立退出及主动网页登录交接。浏览器首次授权弹窗未验。
- R6～R14 九份临时副本各运行两次更新助手，第二次同版跳过。逐文件核对更新结果与 R15 一致，备份与对应旧包一致。未覆盖原包、两处构建目录或现有安装。
- [脚本归档](../.trellis/tasks/archive/2026-12/12-17-ops-local-r15/bundle/)。工作位置 `reports/ops-1217-r15`，证据 `check/206-*.png`、`check/R15-*.png` 和 `reports/ops-1216-paired/r15-*.log`。复现需要原提交和对应 Git 历史、离线 npm 缓存、Node、Chrome for Testing 与原版测试副本。

<a id="ops-progress-audit"></a>

## 2026-12-17 · 206 项进度对照页

[开发说明和生成命令](operations-same-account-handoff.md#ops-progress-audit)。单独的本地交付文档，不改变网站或插件。脚本使用 `tests/operations-progress-ui-smoke.mjs`，传入生成的 HTML 路径。隔离 Chrome 离线模式、无外部请求及页面异常。

- 从 R8 至 `a5f774b` 核对未结 104 → 72，新增 32，有更新仍未结 43，未结记录未变 29。10 个版本、11 个区间。09:34 到 R8 有 52 条未结记录更新，其中 33 条是部分实现。按第 137 项查看冻结时间的三版变化。第 80 项可以从搜索无结果处切到全表定位。
- 一期 95 和增补 111，翻页后焦点跟随第一条，键盘展开时改密度、跟随系统、切换深浅色均保留搜索和展开内容。320、390、768、1024、1366、1440 宽度无横向溢出。见 `reports/ops-progress/a5f774b/206-light.png` 和 `206-dark-{320,1366}.png`。
- 新增 4 项进度工具测试，检查重复、缺失、分类、分组、复开以及脚本文本转义。`npm.cmd test` 1361 项通过。记录为 `reports/ops-1216-paired/audit-{build2,ui2,test1,all1}.log`。

<a id="ops-check-recovery"></a>

## 2026-12-17 · 单次检测的批量回读

[开发交接](operations-same-account-handoff.md#ops-check-recovery) · [第四十四批](operations-phase1-progress.md#review-check-recovery)。

- `node tests/tk-products-ui-smoke.mjs --source`。64 件模拟商品分两页，进入页面请求数为零。在明确提供回执的隔离样本中，打开「侵权检测」后核对 6 件。安全 1、疑似违规 1、失败 1、待确认 3。再次打开只核后三件。另测前三路未返回时点击停止，6 件全保留、无迟到结果。回执核对完成后移除停止按钮，窄屏数字和标签一起换行。浅色 1366、深色 320 截图见 `reports/tk-check-recovery-{light,dark}.png`。主列表两色、紧凑与标准、320 至 1440、原有勾选和导出通过。没有真实检测授权、付费查询和产品提交。
- `tests/tk-check-recovery.test.mjs` 等 28 项通过。补测无编号授权错误、任务同号冲突、缓存换店和任务身份矛盾，四项先失败，修复后通过。重复打开、停止、图文变更、站点与账号切换、旧记录保留均通过。原有 15 天缓存和独立的运营中心回执继续生效。`npm.cmd test` 1357 项通过。日志 `reports/ops-1216-paired/recovery54-{before2,before3,test3,ui4,all2}.log`。

<a id="ops-ignore-verification"></a>

## 2026-12-17 · 忽略和恢复超时、过期时回滚

[开发交接](operations-same-account-handoff.md#ops-ignore-verification) · [第四十三批](operations-phase1-progress.md#review-ignore-verification)。

- `node tests/operations-health-ui-smoke.mjs --source`。模拟 3 店。扣分违规中恢复成功后丢失回执、刷新也超时，重新选择时仍不能重复提交。差评管理中模拟另一端先忽略，恢复回复丢失。确认只显示一次中文提示，列表与详情标出待核对。取消勾选、切回未忽略，刷新一次看到店铺，汇总恢复，没有第二次恢复请求。两色、两种密度、320 至 1440 六档宽度，13 次导出，0 外部请求。见 `reports/operations-health-ui/pending-reviews-light-1440.png` 和 `pending-restore-{dark-1366,light-320}.png`。
- `node tests/operations-dashboard-ui-smoke.mjs src`、`node tests/tk-health-ui-smoke.mjs --source`、`node operations-service/acceptance.mjs` 及 `--penalty` 均通过。同机独立配置的结果为 `reports/operations-phase1-esyWKD/result.json` 与 `reports/operations-phase1-RpmOpm/result.json`。10 项并发、历史及备注专项通过。未替代比特 R5 实体机验证。
- 6 个新增失败用例修复后连同原例共 61 项通过。含服务拒绝缺失站点、重复和空编号、操作类型错误及忽略、搁置、模拟解绑写入时过期整笔回滚。`npm.cmd test` 1346 项全通过，无跳过。见 `reports/ops-1216-paired/grant53-{before,after,all2,health3,conc1}.log`。

<a id="ops-infringement-scope"></a>

## 2026-12-17 · 侵权检测范围、单次回执和同款提示

[第四十二批](operations-phase1-progress.md#review-infringement-scope) · [开发交接](operations-same-account-handoff.md#ops-infringement-scope)。

- `node tests/tk-products-ui-smoke.mjs --source`。隔离浏览器、深浅两色、标准与紧凑，宽度 320、390、768、1024、1366、1440。64 件两页，未接服务时禁用检测，未选核对全部筛选结果。隐藏 1 件时范围为零，再选可见的 1 件，检测及下架均为 1 件，导出仍有 2 件，删除仍需先处理隐藏勾选。虚拟表格、输入、原有指标与翻页回归通过。
- 隔离回执中 1 件无主图，剩 63 件。其中本轮 5、历史 2，默认待检测 58。标题已改、换账号均不沿用旧结果。命中阈值 80% 含边界，跨页返回 3 件。标题误判后保留主图，原因作为文字呈现。首轮历史日期撑高至 84 像素，修正后桌面行高均 80、触屏均 168，紧凑主题也通过。截图 `reports/tk-checks-light.png` 和 `reports/tk-checks-dark.png`。
- `tests/tk-infringement.test.mjs` 及商品目录、服务测试通过。为编号矛盾、重复跨店提示加回归测试，修复前两项均失败。来源下架后撤下同款提示，保留本店判罚和个人词。`npm.cmd test` 1343 项全通过，无跳过。`reports/ops-1216-paired/infr52-tk3.log`、`infr52-all1.log`。未使用真实账号、付费服务及比特 R5。

<a id="ops-r14-local"></a>

## 2026-12-17 · R14 解压件、选品和八版升级

[安装和使用](operations-same-account-handoff.md#ops-r14-local)。隔离构建核对锁文件的 15 个服务依赖、插件 294 个文件和网页 75 个资源。整包 608 个文件，最长路径 109。复核压缩包、校验值和解压件。

- 三种本机入口均由解压件启动。店铺模拟核对泰国 32 → 16 → 4，首条十家货源。7 家在用，评价 101 / 153、51 条未回复、八家在途。店铺首轮检查脚本变量重名，改用独立变量后原解压件复验通过，未改安装包。
- 广告和发布复验九种模板、模拟授权、43 行视频导出与 42 张封面、选片和排期。另检 15 个网页路径、八项只读查询、端口冲突不泄露口令和重启换密。
- 插件原包服务地址为空。临时副本预授本机地址，通过登录、打开配套网页、独立退出与主动网页登录交接。未验浏览器首次授权弹窗。R6～R13 八份独立副本分别更新，再检同版不覆盖。每份备份与原包、更新后与 R14 逐文件相同。
- [脚本归档](../.trellis/tasks/archive/2026-12/12-17-ops-local-r14/bundle/)。工作位置 `reports/ops-1217-r14`，证据 `check/R14-*.png` 与 `reports/ops-1216-paired/r14-*.log`。复现需原提交、离线 npm 缓存、Node 运行时和旧版副本。归档不含安装包、账号、配置、日志或浏览器资料。

<a id="ops-selection-sources"></a>

## 2026-12-17 · 国内货源弹层与门槛

[第四十一批](operations-phase1-progress.md#review-selection-sources) · [交接](operations-same-account-handoff.md#ops-selection-sources)。离线 1337 项、`node operations-service/acceptance-selection.mjs` 共 9 项、网页 30 项和 419 组尺寸、115 张截图通过。

- 泰国站模拟桌面收纳篮有 10 家结果，进价中位数 15 元，给定利润 62 元。第一家拿货 16.50、成本 85.50、利润 60.50。核对前十中剔除后不递补、奇偶中位数、仅两家、缺人民币报价、亏损、两项 25 及 24.99 边界。手查一件后白牌加有货从 4 到 5，切美国站仍是 4。
- 核对回包异站、重试、关闭后迟到、登录过期、键盘焦点、同源预览及未命中。1280、768、390、320 及横屏 640 × 320 验深浅色、跟随系统和紧凑，最后一行可达。原站公开说明截图在 `reports/ops-1216-paired/guide51-0.png` 至 `guide51-3.png`。本机复验见 `reports/operations-selection-Rbw2GM` 及 `reports/ops-1216-paired/sel51-*.log`。

<a id="ops-selection-list"></a>

## 2026-12-17 · 选品九站样本与交互

[第四十批](operations-phase1-progress.md#review-selection-list) · [交接](operations-same-account-handoff.md#ops-selection-list)。离线 1333 项，`node operations-service/acceptance-selection.mjs` 共 6 项，原网页回归 30 项、419 组尺寸、115 张截图通过。

- 访客、未启用、非回环、非模拟服务和插件凭据不能读写。九站各 32 件，10 条模式尾页 2 件，20 条模式尾页 12 件。白牌有 16 件，叠加给定有货标记后 4 件。核对缺失与负增长、评分和销量边界、同名类目、仅提交站点、失效会话与返回草稿。
- 用键盘切换收藏，泰国与美国同号商品互不影响。模拟写入成功但回复丢失、第二页签持有旧版本、查询慢回复、异常站点和重新登录。真实接口没有收到请求。首轮离线清理重复关闭测试库，改用每例独立清理后全过。
- 检查 1440、1280、768、390、320 的深浅色、紧凑与跟随系统。复查截图发现分页栏会挡住开关。调整分页栏范围时又暴露桌面开关挡全选框，修正后验表头、尾行、开关和翻页栏互不遮挡。证据 `reports/operations-selection-sGtJYK` 和 `reports/ops-1216-paired/sel50-*.log`。

<a id="ops-r13-local"></a>

## 2026-12-17 · R13 解压件、独立模拟账号和升级

[安装和使用](operations-same-account-handoff.md#ops-r13-local)。隔离构建使用锁文件的 15 个服务依赖，插件 294 个文件、配套网页 70 个资源，整包 601 个文件，最长路径 109。核对压缩包目录、CRC、SHA-256 及解压件字节。

- 从解压目录启动三种模式。验证广告户单独移除再恢复、同号计划、九种模板、试跑和刷新。五个发布账号，额外连接手作日记并断开，43 行视频导出附 42 张封面。三种来源分别选片、标记、换封面、试听、本机排期、取消。无外部请求。
- 店铺模拟验证 7 家在用，修改备注刷新仍可见，101 / 153 的评价翻页、51 条未回复和八家在途。另验普通入口、重启换密、占用端口不输出口令、八个只读查询与跨站拒绝。
- 原包插件验证服务地址为空。仅在临时副本预授本机地址，验证登录、直达、独立退出与主动网页登录交接。未实测浏览器首次授权弹窗。R6 至 R12 七份副本分别更新两次，核对备份逐文件一致、更新结果一致、同版不覆盖。
- [脚本归档](../.trellis/tasks/archive/2026-12/12-17-ops-local-r13/bundle/)。工作位置 `reports/ops-1217-r13`，本机证据 `check/R13-*.png`、`reports/ops-1216-paired/r13-*.log`。构建需原始提交、既有的离线 npm 缓存、本机 Node 运行时和各旧版副本。归档不含安装包、账号、配置、日志或浏览器资料。

<a id="ops-video-sources"></a>

## 2026-12-17 · 生成记录、资产库和文件切换

[第三十九批](operations-phase1-progress.md#review-video-sources) · [交接](operations-same-account-handoff.md#ops-video-sources)。离线 1324 项、发布浏览器 14 项、广告回归 30 项通过。网页 30 项、419 组尺寸、115 张截图。

- 登录后在生成记录选更早的帆布包，编辑标题、抽取其中一帧，确认有 AI 标记。再选同名的资产库自传片。模拟删除、取消和列表读取失败时旧封面未变。选片成功后时长 4 秒，360 × 640，取新首帧，旧标题仍在，声明可选。改用资产库中的生成视频，AI 标记重新锁定。
- 1440 浅色、320 深色紧凑和 390 跟随系统检查焦点、Esc、翻阅、空态及重试。关闭选片后迟到的回复不会清空新页面。目录选片无重复上传。随后单独上传本地样片一次，原有换片、话题、封面、音乐、排期与撤销继续通过。
- `tests/operations-video-library.test.mjs`、`node operations-service/acceptance-publishing.mjs --sources` 和完整发布验收。证据 `reports/operations-publishing-85kFcz`、`reports/ops-1216-paired/video49-*.log` 和 `label47.log`。早期连续换片超时已改为分批编码，上传断言按本组请求计数。未接第三方账号与资产。

<a id="ops-ad-connections"></a>

## 2026-12-17 · 广告连接、计划及规则隔离

[第三十八批](operations-phase1-progress.md#review-ad-connections) · [交接](operations-same-account-handoff.md#ops-ad-connections)。离线 1321 项、广告浏览器 30 项、发布 11 项、网页 30 项通过。网页 419 组尺寸，115 张截图。

- 本机样例先验证未登录、设备、其他来源、非模拟拒绝。核对一小时边界和等锁跨界、换会话、取消、空选、双页版本、重启和不完整回执。模拟写入成功时丢回复，旧页暂停提交，刷新后按现有连接继续。两页竞争只成功一次。
- 1440 浅色标准与 320 深色紧凑检查选择、确认与键盘取消。断开西岸后东岸同号计划仍可见，重连西岸时预算保留。商务中心和规则页在最后一户断开后可返回广告页重新连接。已修复空状态复用普通服务待接入文案。
- `tests/operations-ad-connections.test.mjs`、`node operations-service/acceptance-advertising.mjs --connections` 和全量脚本。证据 `reports/operations-advertising-Wj8ZE2`、`reports/operations-publishing-kaaJb8`、`reports/ops-1216-paired/ads48-*.log`、`label48b.log`。所有业务请求止于本机。

<a id="ops-publisher-connections"></a>

## 2026-12-17 · 发布连接、断开和历史回读

[第三十七批](operations-phase1-progress.md#review-publisher-connections) · [交接](operations-same-account-handoff.md#ops-publisher-connections)。离线 1314 项、发布浏览器 10 组通过。广告回归 27 项，网页 30 项、419 组尺寸、115 张截图。

- 在账号页，用键盘取消、切换浅色 1440、深色紧凑 320、跟随系统 390，文字未截断。断开确认写明账号、数量和资料不可恢复的影响，焦点初始在取消。检查同名账号、重连后可查看数据、最后一户断开时三页签引导、从空表连入原先没有的账号。
- 旧库第 7 版标签迁移后仍可读。两页竞争只有一次写入，模拟服务成功但返回丢失时，旧页先停，刷新后看到 4 户。重连后旧国家、标签和备注不复活。统计的可见视频由 43 条变 11 条，重连后完整恢复。断开不删除排期和历史视频编号。
- `tests/operations-publish-connections.test.mjs`、`operations-service/acceptance-publishing.mjs`。本机证据 `reports/operations-publishing-pglTEi`、`reports/ops-1216-paired/pub47-*.log` 和 `label47.log`。未执行实际授权、撤销、发布或投放。

<a id="ops-penalty-flow"></a>

## 2026-12-17 · 违规明细补查、主同步和网页回读

[第三十六批](operations-phase1-progress.md#review-penalty-flow) · [交接](operations-same-account-handoff.md#ops-penalty-flow)。离线 1310 项、服务专项 7 组、双配置专项和常规验收通过。网页 30 项、419 组尺寸和 115 张截图通过。

- `node --test operations-service/acceptance-penalty.mjs` 验证一单多商品、同商品两份标题、无效图源不落库、换页、额度、回执遗失、主同步优先、普通服务关闭。忽略、搁置再还原以及换设备后都不能沿用旧任务，重启不丢已核工单。
- `node operations-service/acceptance.mjs --penalty` 用两个独立的扩展配置和一个不装扩展的网页。泰美两站故意使用相同商品号和工单号。主读取后查三条模拟详情，两次回传。三张抽屉逐一对照站点、工单和原商品。核对演示页、首次绑定、取消及关闭健康统计的原流程。
- 本机证据 `reports/operations-phase1-G3BPJi/result.json`、`reports/ops-1216-paired/pen46-*.log`。普通用户环境、比特、广州、真实清单和远端图片均未验证。

<a id="ops-r12-local"></a>

## 2026-12-16 · R12 更新整包及六版升级验收

[安装和示例](operations-same-account-handoff.md#ops-r12-local)。隔离构建，离线装入锁文件指定的 15 个服务依赖。包内 595 个文件，最长路径 109，内层插件 293 个文件。解压逐项比字节、核对 CRC 和 SHA-256，未写入现有安装或原项目构建目录。

- R6 至 R11 六份临时副本分别运行更新助手两次，逐件核旧版备份和更新文件。第二次同版本不覆盖。原包插件加载及地址留空通过。临时副本仅预授本机回环地址，已验登录、直达、独立退出和主动网站登录交接。未验浏览器首次授权弹窗。
- 解压后实跑三个入口。店铺模拟用自带临时库验证修改单店备注、刷新保留、评价 101 / 153 翻到第二页、未回复 51 条末页只剩 1 条、保证金操作入口、八店回款。普通入口验证 15 条路径、口令轮换和冲突时不泄露新口令。广告入口验 9 个模板、试跑和刷新记录、5 个模拟账号、43 行视频附 42 张封面、选帧、试听、排期与撤销。未连接真实店铺或广告服务。
- 随包 Node.js 标准输入输出验证 8 个只读工具、单店明细和跨站拒绝，7 件在架被罚商品对应 9 个工单。截图 `reports/ops-1216-r12/check/R12-*.png`，本机日志 `reports/ops-1216-paired/r12-*.log`。
- [打包脚本和独立入口](../.trellis/tasks/archive/2026-12/12-16-ops-local-r12/bundle/)按原件存档，运行位置为 `reports/ops-1216-r12`。构建需已有的离线运行时、版本副本、模拟素材及源码快照。归档不含依赖、运行时、账号或浏览器数据。

<a id="ops-read-tools"></a>

## 2026-12-16 · 只读工具及原网页回归

[第三十五批](operations-phase1-progress.md#review-read-tools) · [交接](operations-same-account-handoff.md#ops-read-tools)。离线 1310 项通过，含 12 组专项。网页 30 项、419 组尺寸和 115 张截图通过。两个配置用相同的商品 ID 独立同步，切换、返回和个人关键词回归通过。

- 使用子进程模拟客户端，完整经过初始化、工具清单、调用、错误恢复与退出。八项均返回本机样例。拒绝非 GET、未知方法、把令牌作为查询参数、重复参数及数字型店铺 ID。两份授权共享 600 次窗口，独立撤销，空授权范围读不到任何店数据。无权限返回 403，健康关闭后健康和违规返回 409，大盘不泄露明细。
- 核对在用 7 家、搁置 1 家、违规 42 条、差评 40 条、保证金待处理 2 家。7 件在架被罚商品关联 9 个工单。3 件仅有判罚，没有相似商品样本。校验跨站拒绝、金额四位小数和回款原币。
- 测试为 `tests/operations-read-tools.test.mjs`，本机日志 `reports/ops-1216-paired/read45-*.log`。未连接第三方客户端或真店。文档参数摘录见 `reports/ops-evidence-1216-1625/public-tk-params.log` 和 `public-developer-guide.log`。

<a id="ops-rating-rows"></a>

## 2026-12-16 · 健康页评价与店铺行

[第三十四批](operations-phase1-progress.md#review-rating-rows) · [范围](operations-same-account-handoff.md#ops-rating-rows)。离线 1298 项通过，专项 54 项包含在内。另验网站 30 项、419 组尺寸、115 张截图，插件共享健康 25 项和本店、双配置、旧快照验收通过。两个插件界面脚本均指定 `--source`。

- 模拟 101 条差评、11 条中评、41 条好评，接口原始总数 5021。店铺行 101 / 153，商责率 0 优先于另报的普通率，顶部汇总普通率未知。测试同号两店合计、去重、跨出时间窗、旧库、半途失败和非法数量，旧值与缺值分开。两个实际测试配置从临时插件同步，均为 1 条差评、3 条评价，无中好评正文传输。
- 抽屉每页 20、50、100 条，切未回复 51 条后翻至最后 1 条，主图返回不丢页，关闭后焦点返回原店，地址与读取次数不变。截图在本机 `reports/operations-web-ui/review-pages-320.png`、`review-detail.png`。原站公开证据位于 `reports/ops-evidence-1216-1625/public-health-drawer.log` 及 `ui-health-ordinary-review-cv.log` 至 `-cz.log`。仅匿名核对分组、数字、公开网页字段和控件。运行记录 `reports/ops-1216-paired/review44-*.log`，未用真店、旧构建或联测环境。

<a id="ops-shop-remarks"></a>

## 2026-12-16 · 按站点编辑店铺备注

[第三十三批](operations-phase1-progress.md#review-shop-remarks) · [范围](operations-same-account-handoff.md#ops-shop-remarks)。第 116 项按网页显示和编辑验。新测 `node operations-service/acceptance-remarks.mjs` 两组，`node operations-service/acceptance-remark-ui.mjs` 一组，均通过。

- 访客与插件无权写。SG 与 TH 同号共用授权，只改选中站点。零、50、51 字、引号和尖括号、取消、清空、持久化、换店名、搜索、两窗并发、过期、搁置、忽略、解绑和重复归属均验。服务端已保存但浏览器丢失回执或读回不符，保留旧列表并锁定写入，刷新核对后恢复。插件快照不变。
- 网页截图在本机 `reports/operations-remark-0Za0xY/`，含 `edit.png`、`hover.png`、`edit-dark.png`、`edit-light.png`。1440、768、390、320 像素，浅色标准及深色紧凑。店名、备注、ShopCode 分开复制。图片由隔离测试拦截，未请求实际图床。
- 原离线 1296 项、会话、网页 29 项和 418 组尺寸、菜单、双配置和资金标记回归通过。记录在本机 `reports/ops-1216-paired/remark-*.log`、`reports/operations-phase1-2M6Dd9/result.json` 与 `reports/operations-commerce-nmtKSb/result.json`。未测真实商家。

<a id="ops-r11-local"></a>

## 2026-12-16 · R11 本机更新整包及升级

[安装与范围](operations-same-account-handoff.md#ops-r11-local)。基于 `072320d` 独立打包，整包 588 项，最长路径 109，插件 293 项，离线按锁文件安装 15 个服务依赖。检查路径、文件、CRC、SHA-256，解压件与原文件逐项比对。

- R6 至 R10 五个独立副本从内包升级，旧版备份文件分别 283、293、293、293、293 项。新版五份各 293 项。逐一比较字节，通过同版重跑无覆盖。原包独立 Chrome 加载和空服务地址通过，登录交接使用预授回环权限的临时副本。首次站点授权弹窗未实测。
- 实际双入口分别启动。普通模式验访客、站点与 15 条路径、保证金 90 与 120、在途八币种、健康筛选。登录态验证浏览器隔离，端口冲突不泄露新密码，重启使旧密码与会话失效。模拟模式验广告户、计划草稿、商务中心、新手模板、试跑记录刷新、大促排除和编号隔离，广告修改请求为零。并验 9 条历史、白号转计划、5 个账号、43 条视频 42 张图、随包视频与封面、选帧、试听、取消排期和退出。
- 本机截图 `reports/ops-1216-r11/check/R11-*.png`，验收日志 `reports/ops-1216-paired/r11-*.log`。未访问真实店铺或 R5。

<a id="ops-rules"></a>

## 2026-12-16 · 广告自动规则

[第三十二批](operations-phase1-progress.md#review-rules) · [范围](operations-same-account-handoff.md#ops-rules)。离线 1296 项、广告隔离验收 27 项、发布 9 项、菜单 15 项通过，无跳过。

- 模板默认值、三种生成入口、数值上下界、七个指标、六个比较符和最多五条件、账户日期、视频保留与恢复、冲突和归属均用模拟数据。此次专门核对未命中与权限不足同时出现时不记入日志。已提交的素材延迟 20 分钟，试跑跨过该时点也不主动结算。
- 在 320～2560 像素核对明暗与两种密度。试跑前后广告提交次数相同。整店排除大促并包含新增计划，手选大促提示，旧广告户不可选，同编号不同广告户分开，增删组与批量启停、重载历史记录、丢失响应后核对、迟到请求和退出登录均验。普通服务、非回环、其他来源和插件接口不能操作。
- 本机截图 `reports/operations-advertising-amXgRq/rule-starters.png`、`rule-generator-dark.png`、`rule-scope-390.png`、`rules-dark.png`、`rule-logs.png`。运行日志 `reports/ops-1216-paired/rules-{all1,ui2,pub2,menu2}.log`，公开表单核对 `reports/ops-evidence-1216-1625/ui-ads-rules-cj.log` 至 `ui-ads-rules-cq.log`。未请求真实投放或权限。

<a id="ops-white-video"></a>

## 2026-12-16 · 已发视频转计划与挂商品

[第三十一批](operations-phase1-progress.md#review-white-video) · [范围](operations-same-account-handoff.md#ops-white-video)。1279 项离线通过，无跳过。隔离广告 23 项和原有发布 9 项通过。

- 九条模拟发布记录，五条有入口。两号同昵称按独立权限隔离。已发布无绑定、仅到草稿箱、传输中和失败无入口。手改编号、店铺和广告户、重复参数、重复选择同条、超出 50 条均核对。切换店铺清掉上家选择，受限商品不能勾。
- 从美区发布记录给两条不同视频分别选商品，确认前写入零次，确认后一次。核对素材中商品名称和未知成本。已有计划仅可在正确广告户挂，同编号另一广告户无入口。泰区店铺先指定商品再选白号。320～1440 像素均验过。发布回归覆盖深浅、密度、排期、音乐、封面、账号冲突、带图导出。
- 截图 `reports/operations-advertising-lS4r3E/linked-history.png`、`link-product-390.png`、`link-preview.png`。验收日志 `reports/ops-1216-paired/white-{all1,model2,ui1,pub1}.log`。公开控件 `reports/ops-evidence-1216-1625/ui-ads-white-{ce,cf,cg,ch}.log`。只用本机数据。

<a id="ops-ad-create"></a>

## 2026-12-16 · 广告单建、批建、编辑和视频素材

[第三十批](operations-phase1-progress.md#review-ad-create) · [交接](operations-same-account-handoff.md#ops-ad-create)。离线 1274 项通过，未跳过。隔离服务和网页 20 项通过，含既有概览、预算与商务中心回归。

- 数据专项 9 组。商品和视频 ID 保留字符串，核 50、400、512 上限、时间与夏令时、店户和商品范围。五店批次强制带入一家不能建的店，四家成功、一家失败。失联后核对、迟到请求、版本冲突、未登录、异源、设备端、普通服务都覆盖。
- 隔离 Chrome 全选可建的四家后，模拟响应丢失，重载后核对到四家，提交只一次。双窗口先后改同一个计划，旧版本不覆盖新版本。仅邀约不可投，有效达人视频可手选，在对应模拟计划转为排队，同号的其他户未变。三个视频模拟移除后经过 20 分钟变已移除，再加回一个，另过 20 分钟变排队。此处使用模拟时钟。
- 320、390、768、1280、1440 像素及浅、深、系统、两种密度。切外观不丢输入、不发业务请求。截图在 `reports/operations-advertising-JYLS5z/`，测试日志 `reports/ops-1216-paired/studio-{all2,model2,ui2}.log`。公开文字和控件记录 `reports/ops-evidence-1216-1625/ui-ads-{labels-bu,caps-bv,state-bw,controls-bx,limits-ca,limits-cc,limits-cd}.log`。未提交到平台。

<a id="ops-ads-bc"></a>

## 2026-12-16 · 商务中心和广告户计划入口

[第二十九批](operations-phase1-progress.md#review-ads-bc) · [实现范围](operations-same-account-handoff.md#ops-ads-bc)。离线 1265 项通过，含商务中心 5 组。广告本机服务和浏览器 14 项通过，原菜单 15 项通过。

- 北美 4 个广告户有 3 个已连接。6 个 TikTok 号有 2 个可挂车。仅有发新视频权限、未绑、仅绑未连接广告户及未知绑定不显示可挂车。管理员预览排除已绑定或未连接广告户。曼谷 2 个号、2 家店、1 个广告户，成员无绑定操作。区分已知未授权和未知归属。
- 让第一个请求晚于第二个返回，确认切回的中心未被覆盖。伪造错中心的数据不展示，重试成功。看计划只出现目标户 4 条计划，未连接 ID 不退回全户。访客、设备、跨来源和非本机服务分别核对。
- 明暗、跟随系统与密度切换保留中心和页签，320 至 2560 像素六种宽度，无额外请求。截图见 `reports/operations-advertising-adojuk/center-*.png`，日志在 `reports/ops-1216-paired/bc-{ui1,menu1,all1,model1}.log`。公开页面核对见 `reports/ops-evidence-1216-1625/ui-ads-bc-{bn,bo}.log`。

<a id="ops-ad-batch"></a>

## 2026-12-16 · 本机批量调整和双窗口竞争

[第二十八批](operations-phase1-progress.md#review-ad-batch) · [范围](operations-same-account-handoff.md#ops-ad-batch)。离线 1260 项通过，无跳过。隔离网页、服务和浏览器合计 11 项通过。

- 数据专项 8 组。一次改 50 个通过，51 个拒绝。重复编号、格式错误、预算与 ROI 小数、开关、过期版本、遗漏目标、重复回执和延迟到达分别验。未登录、不同来源、设备、非本机及未启用样例均不能写入。
- Chrome 在每页 10 个时全选、跨页取消、缩小筛选，选 16 个模拟改目标时 9 个调整、7 个跳过。两种货币分别改为 233.12 USD 和 345.23 THB，未选同号计划和只能开关的计划未受影响。另一窗口先改后再确认，结果一条成功、一条冲突。回执丢失后第二次核对也模拟超时，重载后查到原结果，写请求始终一次。篡改回执中的广告户后页面也只允许核对。
- 明暗、跟随系统和密度切换保留选择。调整弹窗按 320、390、768、1280、1440 像素复验，窄屏每条列出原值和新值。截图见 `reports/operations-advertising-hC92Sk/`，日志在 `reports/ops-1216-paired/ad-batch-{ui3,all1,model1}.log`。公开控件证据见 `reports/ops-evidence-1216-1625/ui-ads-{batch-bk,conditions-bl,caps-bm}.log`。

<a id="ops-ads-summary"></a>

## 2026-12-16 · 广告概览与每日明细

[第二十七批](operations-phase1-progress.md#review-ads-summary) · [实现和边界](operations-same-account-handoff.md#ops-ads-summary)。全量离线 1252 项通过，含 7 组广告数据核对。隔离浏览器与回环服务验收 6 项，原菜单 15 项、发布页 8 组流程（含总测试共 9 项）通过。

- 同一计划号出现在两个广告户，名称忽略大小写。跨页、按店筛选、旧计划显示、余额不足、授权转走、缺少同步时间、无独占授权、未登录、设备和失效会话均核对。响应乱序时晚到的数据未覆盖新条件，异常报表可刷新重读。
- 模拟 2026-12-15 00:00 UTC，西岸近 14 天截止 14 日，曼谷截止 15 日。混合广告户为 1001 单，分户分别 499、210 和 292 单。西岸成本 1722.97、收入 6805.15、下单成本 3.45 和 ROI 3.95。7、14、365 天均按计划、按日期逐项核对。另验时区跨日、夏令时、空日、未知指标、非 GMV Max 单列和时间倒序。
- 明暗、跟随系统、标准和紧凑，在 320 至 2560 像素七种宽度测试。切换外观保留筛选且无新业务请求。修复窄屏标记变形、日期标签与点错位后，检查标记实际宽高、标签位置与键盘逐日读数。截图见 `reports/operations-advertising-KGq9fQ/`。日志见 `reports/ops-1216-paired/ads-report-{ui3,all1,menu,pub}.log`，官网控件证据见 `reports/ops-evidence-1216-1625/ui-ads-{visible-bc,metrics-be,metrics-bf,metrics-bg,limits-bi}.log`。

<a id="ops-r10-local"></a>

## 2026-12-16 · R10 解压件、发布模拟与四版升级

[交付](operations-same-account-handoff.md#ops-r10-local)基于 `b6dbbca`。本机签名运行时 Node 22.24、离线依赖。整包 558 项，最长路径 109，内包 293 项。R6～R9 的独立副本升级后分别复核旧版备份 283、293、293、293 项，新版四份各 293 项，逐文件字节一致。

- 解压后独立 Chrome 核对 15 条路径、访客与登录隔离、八站资金、保证金七店与八店切换、结束冻结 90 和详情 120、端口冲突、重启换密码和旧会话失效。
- 发布模拟使用随包 4 秒 WebM 236,967 字节及 1440×2560 竖图 74,111 字节。预览与选帧、封面、试听、排期、刷新取消、统计 43 行带 42 张图和退出已验。未做真实发布。
- 原样插件独立加载。登录交接用预授回环地址的临时副本，首次站点授权弹窗尚未实测。截图在本机 `reports/ops-1216-r10/check/R10-*.png`，运行结果见 `reports/ops-1216-paired/r10-*.log`。

<a id="ops-posting-music"></a>

## 2026-12-16 · 本机合成音试听

[第二十六批](operations-phase1-progress.md#review-posting-music) · [实现和边界](operations-same-account-handoff.md#ops-posting-music)。全量离线 1245 项通过，无跳过。含 4 项试听专项。浏览器发布页 8 组流程通过。

- 16 个国家、空列表、拒绝其他账号来源、异常响应、重试、无片段禁止试听。检查两段合成音的 WAV 头、长度、采样值和振幅。浏览器实际解码 8 秒和 10 秒的本机音频，核对播放进度、切换、暂停和地址释放。没有使用麦克风、外部音频或平台上传。
- 默认 50 和 50，检查 0 和 100、100 和 0、全关拦截、越界和非整数。核对换曲、原声还原、切换账号、草稿、保留标题、封面和原视频地址。已复验排期取消与带图导出，查看 320 紧凑深色与 1440 标准浅色。截图在 `reports/operations-publishing-9jZKyW/`，日志见 `reports/ops-1216-paired/music-*.log`，公开依据见 `reports/ops-evidence-1216-1625/ui-publish-{sound-ay,settings-az,inbox-ba,music-bb}.log`。

<a id="ops-posting-time"></a>

## 2026-12-16 · 发布当地时间与模拟排期

[第二十五批](operations-phase1-progress.md#review-posting-time) · [实现和差异](operations-same-account-handoff.md#ops-posting-time)。全量离线 1241 项通过，无跳过。含 6 项排期专项，另通过发布页 7 组浏览器流程与原菜单 15 项。

- 核对 18 个时区的冬夏偏移、跨年、跨日、美国东西部与英法夏令时。窗口两端包含等号，另测相差 1 毫秒。排期确认页停留过久会重新检查时间。修正选时间后旧错误未清的情况。未选时间时聚焦原字段，选好后清除警告。
- 回环模拟服务测试账号隔离、过期、旧版本、时区换算不一致、同一次提交重试、重建服务、到期前 1 毫秒取消和到期拒绝。两个并发取消请求只有一个成功。丢失新增回执后回读核对同一行。丢失取消回执时不把空列表当作本人取消成功。
- 浏览器已核同名账号切换、账号国家修改、草稿模式隐藏编辑区并保留输入、推广对象必选、AI 标记、模拟账号禁用合拍、媒体预览和统计导出。核过明暗、系统主题、两种密度、320 至 1440 像素，截图在 `reports/operations-publishing-aS2j2f/`。日志见 `reports/ops-1216-paired/times-*.log`，公开依据见 `reports/ops-evidence-1216-1625/ui-publish-{schedule-av,timing-aw,quick-ax,sound-ay,settings-az,inbox-ba}.log`。

<a id="ops-video-data"></a>

## 2026-12-16 · 视频数据和带图 Excel

[第二十四批](operations-phase1-progress.md#review-video-data) · [实现和限制](operations-same-account-handoff.md#ops-video-data)。全量离线 1235 项通过，无跳过。含 7 项数据专项。浏览器发布页 6 组流程和原菜单 15 项通过。

- 同名两号分别有 32 和 11 条视频。第三个可读账号没有作品。全部账号得到 43 条、近 7 天播放 20620、点赞 1453、评论 90、新增粉丝 69。核过 2000 条边界、跨账号同名视频、同账号重复行、缺图、缺文案、缺指标和零。模拟读取一半切号、第二段失败后重读、权限变化、过期会话，未允许失败或不完整结果下载。
- 单号按时间导出 11 条和 10 张图。全部按播放降序从第 3 页导出 43 条和 42 张图。初版串行等待浏览器空闲超时，改为分组编码并显示进度。复跑比较下载文件与 3 页的每行账号、文案、时间、时长和四个指标，检查链接归属并逐张比对 PNG 字节、所在行列和引用。另核对标题特殊字符不作公式执行。
- 在明暗、跟随系统、两种密度、320 至 1440 像素切换下核对布局，只有表格本身横向滚动。截图和两份导出见 `reports/operations-publishing-Font5x/`，日志见 `reports/ops-1216-paired/stats-{ui-3,all-1,menu-1}.log`，公开依据见 `reports/ops-evidence-1216-1625/ui-publish-{data-ar,export-as,report-au}.log`。

<a id="ops-video-preview"></a>

## 2026-12-16 · 本机视频预览和封面

[第二十三批](operations-phase1-progress.md#review-video-preview) · [实现和限制](operations-same-account-handoff.md#ops-video-preview)。全量离线 1228 项通过，无跳过。专项离线 13 项、发布页 5 组浏览器流程、原菜单 15 项和原网页 29 项、418 组尺寸、114 张截图通过。

- 仅本机测试。未登录、非模拟服务及设备不能上传。实际通过浏览器传输四秒 WebM 测试色卡和 PNG 转制封面。本机服务核对字节数，不保留文件。另用直接回环连接核过 236967 字节视频。MP4、MOV 只做格式判断，未对两种格式的合法视频与完整 500 MB 文件做传输验收。
- 初次无头录制只写入 110 字节空壳。改用四张固定色卡组成 40 帧样本，核过解码、八张缩略图、首帧和选到 3.9 秒的实际像素变化。内存请求测试补足浏览器拦截时尚未生成的请求长度，另经回环连接核对。模拟取消、错误字节回执和重试。已验选错片保留旧片与封面，换片成功只恢复首帧，保留标题。
- 覆盖最近话题、重复项、移除、2200 字、359 像素拒绝、1440 × 2560 缩至 1080 × 1920、返回修改、禁用发布。核对 320、390、768 和 1440 像素及明暗、跟随系统、标准和紧凑。修正账号选择长备注造成文字重叠，增加内容尺寸断言。切换外观保持输入和选帧，不触发传输。
- 截图在 `reports/operations-publishing-htKdro/`，验收日志在 `reports/ops-1216-paired/preview-*.log` 与 `media-diag33-4.log`，公开字段依据为 `reports/ops-evidence-1216-1625/ui-publish-*.log`。

<a id="ops-publish-groups"></a>

## 2026-12-16 · 账号分组和发布时选择

[第二十二批](operations-phase1-progress.md#review-publish-groups) · [实现范围与依据](operations-same-account-handoff.md#ops-publish-groups)。`npm.cmd test` 1221 项通过，无跳过。网页 29 项、418 组尺寸和 114 张截图通过。另跑原未连接菜单 15 项通过。

- `node operations-service/acceptance-publishing.mjs` 仅用隔离的浏览器和内存服务。浅色标准、深色紧凑、跟随系统标准共 15 组，宽 320、390、768、1024、1440 像素。切换外观保留筛选、勾选且无业务请求。表格独立横滚，弹窗支持 Esc、焦点返回和键盘加标签。
- 五个模拟账号中两个同名。筛选泰国店后只切换筛选内的选择，保留另一个美国账号。批量加标签后原有标签保留，再批量设国家，单独编辑其中一个，确认另一账号名称、备注及标签不串用。只有在发布时可直接搜国家，断开的样本不可选。离线复核可见与已选两组各 32 种组合、空值、上限和重启。
- 第二个窗口无法写入过期资料。第一次写入成功后模拟丢失响应，禁用修改，刷新后读回已保存资料。两窗口共五次写入，依次 200、200、200、200、409。退出后工作区清空。普通服务及设备接口不能读取测试账号。没有连接或撤销真实账号，未上传或发布。
- 证据在本机 `reports/operations-publishing-9AQ2nS/` 的四张截图、`reports/ops-1216-paired/publish-*.log` 及 `reports/ops-evidence-1216-1625/ui-publish-*.log`。

<a id="ops-deposit-marker"></a>

## 2026-12-16 · 仅模拟环境的保证金人工标记

[第二十一批](operations-phase1-progress.md#review-deposit-marker) · [交接和限制](operations-same-account-handoff.md#ops-deposit-marker)。原站公开演示中 6 家未提取、1 家部分提取有入口，1 家已提取没有。只核对显示条件和汇总口径，未执行原站写入。

- `npm.cmd test` 1215 项通过，零跳过。针对标记与授权的 50 项通过，含多重授权、跨店、重复提交、读取时间变化、重启和撤销。另跑菜单 15 项、网页 29 项、418 组尺寸和 114 张截图通过。常规、部分读取和双配置同步验收通过。
- `node operations-service/acceptance-commerce.mjs --markers` 验证本机两站点两个标签页。用 Esc 和取消关闭时零写入，焦点回到原控件。标记泰国店后默认只剩美国店，单筛人工可见日期。泰铢余额 205.01、待补 44.99、两条流水和一笔退款保留。自动提取筛选不含人工。
- 浅色标准和深色紧凑，1440 与 320 像素宽度下确认框可操作。另一标签页持旧版本被拒绝。模拟已撤销但网页未收到响应，按钮禁用，刷新后列表与原值逐项相同。三次写入返回 200、409、200，未重试。证据在本机 `reports/operations-commerce-Ac0tHm/`、`reports/operations-commerce-Kl80fY/`、`reports/operations-commerce-ZLdOqt/`、`reports/operations-phase1-Dh6q3Y/` 和 `reports/ops-1216-paired/marker-*.log`。未使用实际资金或真实店铺。

<a id="ops-shelved-stats"></a>

## 2026-12-16 · 搁置店统计、历史与同步入口

[第二十批](operations-phase1-progress.md#review-shelved-stats) · [原包、官网和实现边界](operations-same-account-handoff.md#ops-shelved-stats)。离线测试 1208 项通过，无跳过。另验 9 项授权场景。两店工单同号，按店已确认的待处理数均为 1。搁置一店，网页合计由 2 减至 1，插件仍计 2。全部搁置时网页无可用合计，还原后为 2，站点快照保持一致。复验并发提交、旧版本冲突、重启、历史查看与模拟解绑拒读。

- 网页 29 项、418 组尺寸、114 张截图通过。浅色、深色、跟随系统、标准和紧凑模式沿用星轨规范。25 个站点中搁置同一授权的两站，23 家在用，22 家已读违规或评价。核对违规总数、已忽略设置、健康历史、两页商品筛选及还原。模拟商品列表另验 29 条中的 28 条来自搁置店，排除后回第一页，明确选择该店可看历史。
- 超过 30 天和还没同步过分别从首页进入店铺管理。整秒边界相等、早 1 毫秒、失败留旧、首次未读、同号跨站、升降序和重置均通过。测试切换样例后须先刷新列表。320 像素紧凑模式下最近同步筛选独占一行。截图见 `reports/operations-web-ui/shelf-sync-compact.png`、`shelf-history-light.png` 及深浅确认框。
- 双扩展同机 50 项通过，见 `reports/operations-phase1-XyCDKL/result.json`。实测搁置与还原时大盘列表、待办、个人中心和账号快照。双站资金商品配套通过，见 `reports/operations-commerce-3qceq7/result.json`。仅用隔离模拟店，未接广州或比特 R5。

<a id="ops-r9-local"></a>

## 2026-12-16 · R9 解压件与三版升级

[交付](operations-same-account-handoff.md#ops-r9-local)基于 `79e534d`。离线依赖及已有签名运行时。整包 534 项，核对路径、解压件、源构建哈希和插件包 293 项。R6、R7、R8 分别只用临时副本升级，旧版备份的 283、293、293 项与原件逐文件一致。升级后均为 293 项，二次运行不覆盖。

使用独立 Chrome 配置验收本机解压件。原样插件能启动后台和个人中心，未预填服务。网页核对 15 条路径、五类违规、两店待补缴、冻结 90 和明细 120、在途八币种、严重组三店、商品筛选、登录及深色紧凑。无站外网页请求。重复启动不抢端口，停止再开后旧密码与登录失效。截图在本机 `reports/ops-1216-r9/check/R9-*.png`。

插件与网页登录交接用仅预授回环地址的临时副本，核对打开 /tk、插件退出不联退网页、网站主动登录交给未登录插件。未实测交付件在普通 Chrome 的首次站点授权弹窗。未操作外部店铺、资金、投放或视频发布。

<a id="ops-deposit-fields"></a>

## 2026-12-16 · 本机大盘资金与保证金

[第十九批](operations-phase1-progress.md#review-deposit-fields)与[原包、公开样例和适用范围](operations-same-account-handoff.md#ops-deposit-fields)。离线 1205 项通过，无跳过。定向 77 项覆盖美元 105.25 封店余额与冻结分项 12.70 不同、两币种相反排序、未知状态、旧明细、独立待缴额和原包九种退款标识。七种退款列表、两种金额形态和冲突留旧值通过。

网页 28 项、417 组尺寸、112 张截图通过。沿用浅色、深色、系统、标准及紧凑验收。悬停、键盘和 390 宽触屏均核到封店 90 美元和明细 120 美元。核对补缴两店、切换封店与搁置、返回和重置。旧测试曾检查演示专用提示，另有两次读取发生在刷新尚未结束。已核对新文案并统一等页面刷新完成后断言。截图见本机 `reports/operations-web-ui/deposits-frozen-touch-390.png`。

配套服务菜单 15 项通过。模拟保证金 100、余额 51.23、待补缴 48.77 分列。正常店明细冻结 12.70 加 3.20，封店汇总仍为 0。原测试只提供总额，现按原字段分别提供，保留对 48.77 的断言。登录、详情按需读取、过期退出和同站工单反查复验通过。未用真店或外部资金接口。

泰国与美国两站端到端使用模拟商家。修正旧模拟返回值中总额与待缴字段混用，保留两店中仅泰国待补 44.99 的断言。额外核对两站明细冻结 9.35、同号退款均为原币 2.00，详情中没有银行字段。另验首读失败、流水限流、跳过退款、三组沿用的金额与原时间。仅查看明细及切换外观时未触发商家读写。

<a id="ops-violation-groups"></a>

## 2026-12-16 · 违规大类和处罚筛选

[第十八批](operations-phase1-progress.md#review-groups)与[对照范围](operations-same-account-handoff.md#ops-violation-groups)。源码离线 1201 项全通过，定向 57 项包含七站 127 种组合。每组核对五类累计和全部 11 个处罚选项。官网示例十类有记录，另用模拟工单验发品受限。组合处罚去重，未识别原文、代码、空值、同号跨店和旧查询均覆盖。

- 网页模拟 28 项，417 组尺寸、112 张截图。浅色、深色、跟随系统和两档密度回归通过。两站同号的三张工单各占 33.3%，发品受限进入一张工单，两条扣分文字归为一个标签。按商品冻结跳转到另一张工单，健康页的严重店群只含一家。查看原文不产生写入。
- 菜单 15 项通过。证据见 `reports/ops-1216-paired/groups-*.log` 和 `reports/operations-web-ui/violations-group-filter.png`。工作簿 206 行复核并重算，未完成编号 91 个无重复。未触碰比特 R5、广州、真店、既有构建和交付包。

<a id="ops-health-flags"></a>

## 2026-12-16 · 健康风险和经营标签

对应[第十七批](operations-phase1-progress.md#review-health-flags)及[原包与官网依据](operations-same-account-handoff.md#ops-health-flags)。测试使用本机模拟店和独立配置，真实商家、比特 R5 和广州服务均未操作。

- 源码离线 1197 项全部通过。站点同号、忽略后刷新、模拟服务重启、缺页、重复号、未知码和失败重试均已验。新增同站关联审核记录在店铺摘要和健康列表之间切换的实测，确认旧的二审状态可被新结果撤销，其他标签原文不传入共享记录。
- 插件共享页 25 项，1440、1366、1024、768、390、320 六种宽度，浅色、深色及两种密度，下载 13 份表。新增 42 条明细与各站待处理数，筛选泰国后账户仍显示 15 条。核对暂无风险、需关注、待处理与关店。当前店双表和过期响应通过。首次定向回归有三项断言仍沿用缺值或仅演示的前提，补齐有字段和无字段两组验证。
- 网页 27 项、417 组尺寸、111 张截图。模拟同一卖家三站，确认马来西亚、菲律宾有限单，印尼每日 200 单列为正常。菲律宾完成申诉后保留二审筛选，结果变空，需关注从 2 降到 1，未发生写入。另测缺失成长码时已结束的历史限单不会再作为当前提示。菜单验收 15 项通过。
- 两个插件配置与一个无插件浏览器联测通过。泰、美两站完整与分项失败场景均通过，金额和商品未串店。证据见 `reports/ops-1216-paired/flags-*.log`、`reports/operations-web-ui/shops-group-risk.png`、`reports/operations-health-ui/pending-cases-*.png`。表格 206 行比对、重算与筛选检查通过，余 94 个编号不重复。

<a id="ops-public-status"></a>

## 2026-12-16 · 七站申诉与差评率、保证金和回款

对应[第十六批](operations-phase1-progress.md#review-public-status)和[原码依据](operations-same-account-handoff.md#ops-public-status)。仅使用本机模拟数据，未请求商家接口或发起资金操作。

- 源码全量离线 1190 项通过，未跳过。核对七站全部 42 条违规、七种状态、短标签、旧明文和原码 0、7。申诉中排除出到期提醒。演示差评率在本地计算 127 种非空组合，单店与三组实际官网读数另对照。个人数据缺字段时保持空白。
- 共享插件 24 项，六种宽度、两种主题、两种密度，12 次实际下载。七个确认比率的降序为越南、菲律宾、印尼、马来西亚、泰国、美国、新加坡，缺值的英国排末。升序缺值仍在末尾。泰国置顶后其余相对顺序不变。导出保持原店序和 40 条差评。当前店双表、旧记录和切换通过。首轮新增测试误用了工作表结构，旧断言仍要求数字 1。已分别改用实际明细表和中文「未申诉」，另验原码 0。
- 登录菜单 15 项、网页模拟 26 项通过，共 417 组尺寸、110 张网页截图。校验 11 笔流水和 1 笔退款、85 笔回款、12 月到 1 月的边界和缺时间。带时间、状态 0 的 621.03 元仅列明细，最近一笔仍为 76.99 元。两站完整和分项失败联测均通过。另验服务只投影到当前时刻的到账记录。
- 本机测试见 `reports/ops-1216-paired/status-*.log` 和 `reports/operations-health-ui/reviews-seven-sites-*.png`。工作簿重算后 206 行均与文档一致，未完成编号 100 个无重复。未覆盖广州服务、比特 R5、旧包或实体机计时。

<a id="ops-csv-scope"></a>

## 2026-12-16 · 93、142、153 导出与演示权限

见[交接与官网演示依据](operations-same-account-handoff.md#ops-csv-scope)。复用原有弹窗、安装地址和登录路径。标题栏关闭按钮与正文普通按钮使用各自尺寸。

- 登录前后菜单 15 项通过。访客 320 × 610 下用触屏关掉提示，已登录演示 1440 × 900 深色紧凑用回车、Esc。核对违规严重组、保证金部分提取、泰国在途三页，关闭后焦点返回，表格和筛选保持。没有导出、下载或额外业务请求。
- 首轮新断言错误地要求登录后保留演示店。原本的登录隔离会清除该标识。调整测试后确认仍在在途页，退出单店筛选恢复八家演示店。另验临时安装站点不预取，新页不带会话及来源。未配置时按钮停用，已有账号实数页面不打开演示引导。
- 全量离线 1185 项、网页模拟 26 项通过，共 417 组尺寸、110 张截图。记录在 `reports/ops-1216-paired/csv-{menu-b,suite-a,ui-b}.log`。206 项表的三行进度更新，原分类保留。未覆盖 R8、比特 R5 或广州环境。

<a id="ops-r8-local"></a>

## 2026-12-16 · R8 整包解压验收

见[下载位置和启动方法](operations-same-account-handoff.md#ops-r8-local)。仅用本机回环地址、临时账号、隔离浏览器和测试版副本。构建时核对 Node.js 22.24.0 的签名和 15 个依赖的锁定版本。网页演示及插件分别验证。

- 整包 532 项，解压后逐文件核对。内层 293 个文件，扩展清单与账号页版本为 0.2.118.8。检查了压缩项路径、数据库、私钥、日志、浏览器配置和广州服务地址。另用 PowerShell 复核 R7、R8 及内层压缩包摘要。R7 原摘要不变。
- 用包内更新脚本分别升级解压的 R6 和 R7 临时目录，各重复运行一次。第二次均不覆盖。两份备份分别为 283 和 293 个文件，逐个字节与旧版本相同。两个更新结果均与 R8 手工解压的 293 个文件一致。未改用户的扩展目录或浏览器配置。
- 从解压后的启动命令运行服务，关闭自动打开后用独立 Chrome 打开本机页。访客和临时登录共 15 条不同路径，无页面异常或站外页面请求。保证金默认 7 家，改全部 8 家。冻结 90.00，提示明细合计 120.00。核对在途 8 个币种滚动、健康严重组 6.5% 与未回复组 3.7%、商品筛选及登录后的深色紧凑选品页。
- 在原插件解压件核实工作线程、账号页和可填写的空地址。无头浏览器未验原生权限弹窗。仅联测临时副本预授本机访问，验证插件登录、进入本机网页、独立退出和主动网页登录交接。交付包未预授。重复启动时提示端口已占用，原会话可继续使用。正常关停重开，旧密码和会话失效，新临时账号登录成功。
- 实图在 `reports/ops-1216-r8/check/R8-*.png`。过程见 `reports/ops-1216-paired/r8-{extension,web,pair,update,lifecycle}.log`。源码验收见[健康页](#ops-health-display)。未用本机结果替代两台实体机、商业授权或部署验收。

<a id="ops-health-display"></a>

## 2026-12-16 · 健康筛选、单店差评率和概览卡

[原版依据和范围](operations-same-account-handoff.md#ops-health-display)对应一期 68、77、89 与增补 104、122、123、126。店铺四卡、健康六卡和违规四卡沿用模板 C 和星轨线性图标。标签带明确文字。保留链接、筛选、未同步和读取不全提示。

- 全量 `npm.cmd test` 1185 项通过，无跳过。核对同一站点概览与行内差异，缺失、样本改变、未知分组和本人账号都不套用演示比率。登录前后菜单另验 14 项通过。
- `node tests/operations-web-ui-smoke.mjs` 通过 26 项、417 组尺寸、110 张截图。复验浅色、深色、标准和紧凑密度。健康页 320 像素两列，宽屏六列，筛选、回退、详情和待办跳转保留。完整搜索说明保留在输入框名称和悬停提示中。
- `node operations-service/acceptance.mjs` 及 `node operations-service/acceptance-commerce.mjs` 均通过。覆盖跨窗口读回、同号商品、店铺资金、异步回退和关键词隔离。报告在 `reports/operations-phase1-vxjzv7/result.json`、`reports/operations-commerce-KBRIg7/result.json`。未接触真店或比特 R5。
- 原站访客截图在 `reports/ops-1216-paired/` 的 `health-*.png` 和 `metrics-*.png`，本机可看 `reports/operations-web-ui/health-severe.png`。没有登录原站或发起写入。工作簿核对全部 206 行，104 项未完成，分类保持不变。

<a id="ops-deposit-day"></a>

## 2026-12-16 · 两页资金卡片、流水和冻结时分

[交接与证据](operations-same-account-handoff.md#ops-deposit-day)对应 [135～141、149～150](operations-inventory-items.md)。两页沿用模板 C，保留星轨本机演示和登录后的独立引导。

- 全量 `npm.cmd test` 1184 项通过，无跳过。其中资金页面 19 项。核过北京时间同日重开、本机跨日临界点、原有月回款归属，验证演示顺序不改账号排序。旧记录、缺金额、缺状态及未同步不标为已提取。
- `node tests/operations-web-ui-smoke.mjs` 通过 26 项、417 组尺寸、109 张截图。标准、紧凑、浅色与深色下检查图标、冻结和提取金额、平台不足额和待补缴、标签及筛选。1440 宽度标题与筛选同一行，320、390 下卡片两列。检查滚动后的工具栏、未遮挡表头、横向末列及 End、Home 到达币种表末行和首行。390 触屏实测冻结说明切到估算说明，再轻触静态卡片关闭。
- 浏览器实图见 `reports/operations-web-ui/` 中的 `deposits-wide-2560.png`、`deposits-frozen-touch-390.png`、`funds-dark.png` 和 `funds-details.png`。常规回归与日期样例使用不同固定时间，跨月回款金额可能不同。
- `node operations-service/acceptance-commerce.mjs` 和 `--partial` 分别核对泰美同号、两页、四笔流水和两笔退款、无汇率及旧值。见 `reports/operations-commerce-XTFrpt/result.json`、`reports/operations-commerce-v1tpOr/result.json`。分项时间未串店，展开和切主题未触发商家读写。菜单 14 项通过，日志在 `reports/ops-1216-paired/day-*-6.log`。206 项与工作簿一致。

<a id="ops-first-install"></a>

## 2026-12-16 · 首次使用的下载入口

[一期第十三批](operations-phase1-progress.md#review-install)和[增补 98](operations-inventory-items.md)。[原版核对与配套要求](operations-same-account-handoff.md#ops-first-install)分别记录访客演示和星轨的配置。以下均使用本机模拟店和隔离浏览器。

- `tests/operations-handoff.test.mjs` 复核配置转义、缺省值、账号密码、非 HTTPS 地址、参数和片段。服务实际启动时用三份临时内存库，分别有配置、未配置和带查询参数。根页、大盘、保证金、在途、发布共 15 次读取符合预期。见 `reports/ops-1216-paired/install-start-2.log`。
- `node operations-service/acceptance-menu.mjs` 共 14 项通过。390 × 760 访客轻触、1440 × 900 深色紧凑已登录演示按回车、本人空列表点击，各新开一个模拟安装页。未预取，未发送来源页、会话或授权头。地址无法由查询参数或浏览器存储覆盖。原页保留。无配置的十个访客页面保留停用按钮，受限页无新增引导。
- `node operations-service/acceptance.mjs` 在两份本机插件配置和一份无插件浏览器中完成 50 项检查，含账号切换、表格、未绑定、首次引导、登录交接、搁置与旧快照。见 `reports/operations-phase1-JBkNhA/result.json`。其中 15 小时边界使用测试时钟，与自然计时分列。
- 网页模拟复验 26 项、417 组尺寸和 109 张截图。深浅色、跟随系统、标准和紧凑密度均保留。全量 `npm.cmd test` 1181 项通过，未跳过。日志见 `reports/ops-1216-paired/install-*.log`。206 项 Excel 与两份逐项记录一致。正式安装站点和实际发包待验。

<a id="ops-freeze-view"></a>

## 2026-12-16 · 资金演示与登录账户隔离

[136、138、148](operations-inventory-items.md)对应[两次公开演示复核](operations-same-account-handoff.md#ops-freeze-view)。模拟环境沿用看板和数据表、金额提示、主题和密度控件。

- `tests/operations-finance-web.test.mjs` 共 16 项通过。复验默认、只看封店、只看未封店、不含搁置、已提取和待补缴。缺店、重复站点、替换店、改金额、本人模式均无演示汇总。月初前一毫秒与恰好零点，相差一笔英国回款，总笔数始终 85。
- `node tests/operations-web-ui-smoke.mjs` 共 26 项、417 组尺寸、109 张截图。深浅、跟随系统、标准和紧凑密度回归。核对明细 7、1、6 行及仅搁置时英镑一组。悬停、Tab、Esc、轻触可查看和关闭演示差额说明。见 `reports/operations-web-ui/` 中的 `deposits-wide-2560.png`、`deposits-dark.png`、`deposits-dark-compact-320.png` 与 `deposits-frozen-touch-390.png`。
- `node operations-service/acceptance-commerce.mjs --partial` 和 `node operations-service/acceptance-menu.mjs` 通过。两站模拟店首读失败、仅有回款、新余额搭配旧流水等场景均保留各自时间。演示、账号菜单和换肤无额外商家读取。见 `reports/operations-commerce-Ytr1W0/result.json`。
- `npm.cmd test` 共 1180 项通过，未跳过。日志见 `reports/ops-1216-paired/freeze-*.log`。206 项工作簿与逐行进度一致，验证汇总、公式、筛选和原格式。不将演示差额当作本人规则。

<a id="ops-product-preflight"></a>

## 2026-12-16 · 静默商品同步预检

[增补 155、156、158](operations-inventory-items.md)仅在本机以模拟条件调用调度函数。未登录原作者账号、调用真实卖家或增加线上入口。未更改页面外观。

- `node --test operations-service/acceptance-product-preflight.mjs` 使用内存数据库、真实系统时间及服务的请求处理程序，无外部请求。泰国模拟店两个计时器在 60 秒后只开始一次，首次允许读取发生在 60,037 毫秒，数据库仅一份完成记录。马来西亚同号店的旧回执逐字段不变。已有完整缓存、已离开和其他模式不发起读取。见 `reports/ops-1216-paired/preflight-live-1.log`。
- `tests/operations-product-preflight.test.mjs`、`tests/operations-product-sync.test.mjs` 用独立时钟检查 6 小时、20 小时、7 天与服务指定时间前一毫秒及恰好到期。另验预检返回期间改变卖家、站点、绑定、开关、模式或账号，以及手动读取、登录轮换、写入失败和未确认回执。各项均不会用过期条件启动商品读取。
- `npm.cmd test` 共 1178 项通过，未跳过。独立 Chrome 配置另跑 `node operations-service/acceptance-commerce.mjs` 及其 `--badges`、`--partial` 两种模式。十件商品、同号跨站、词库、授权失效、资金旧值及正常手动提交通过。运行记录见 `reports/ops-1216-paired/preflight-*.log`，`preflight-red-1.log` 是修复前的失败样本。

<a id="ops-paired-checks"></a>

## 2026-12-16 · 同账号并发和自然计时

各轮都在临时数据库和独立浏览器中使用模拟店。没有替换时钟、修改 R5 或访问真实商家。以下时点为北京时间，原始记录保存在本机各 `reports/` 子目录的 `result.json`。

| 入口及证据 | 操作、预期与实际结果 |
| --- | --- |
| `--five`，`operations-clock-TpFM5g` | 逐一首绑美、泰、马、菲、越，再并发登录。五个会话各自读到五店，泰马同号。并发修改和混选恢复只影响所选站点。退出一份其余四份保留，重登后五份都看到关停与重开。五站同时打开，没有重复读取健康数据或改写快照。 |
| 双配置 `--natural`，`operations-clock-8bLUXl` | 美泰重登、关闭商家页后保留原时钟。14:43:06 完成两站 6 小时复核。只重查健康开关，原快照、健康读取次数和到期时间未变。 |
| `--badges --natural`，`operations-commerce-t4sA5z`、`operations-commerce-uWLdu1` | 两轮泰美同编号商品各显各店结果，开关关闭后两页清空。第二轮泰国待检测满 15 分钟后于 13:52:23 重开，美国常规缓存满 1 小时后于 14:37:43 重开。到期前无后台重读，重开仅取本站新记录。未重交商品或变更健康、财务数据。 |
| 分项 `--natural`，`operations-commerce-xd0zW5` | 美国 SPS 连续失败，实际经过 5、15、30、60 分钟四个窗口，10:47:55 记录恢复。每次立即重开仅更新计数。到期后只有失败的 SPS 额外读取。 |
| `--limits --natural`，`operations-commerce-QB3q7c` | 泰国结算摘要返回 429，暂停本组和后续健康、违规，不发起回款读取。14:45:53 到期前仅更新商品数。14:46:59 已到期，除计数外只补在途、健康、违规，立即重开不重复。美国保证金流水 429 仅跳过退款，余额与其他组正常。两站完整商品均未重交。 |

保留[双机 R5 记录](#ops-03-09-14)。本次没有用模拟测试代替五台实体机或真实卖家时钟，也没有操作外部检测、广告或支付。

<a id="ops-money-partial"></a>

## 2026-12-16 · 资金读取失败、部分成功与 R7 解压验收

业务变更见[交接](operations-same-account-handoff.md#ops-money-partial)。原包 P3、P4 约束取数分组。展示依据为星轨已读到的值和各自时间。刷新未取得新值时，用户能辨认哪些记录仍为上次结果。

1. `node operations-service/acceptance-commerce.mjs --partial`。泰国模拟店第一次保证金和在途摘要读取失败，仅回款成功，页面显示 400.34 元及时间，无虚构零值、沿用上次或整店未同步。美国模拟店先写入前一天的记录，再由扩展读取 310.29 美元新余额和 45 美元新在途。流水受限，本次跳过退款，回款请求失败。旧流水、退款和 17.75 元回款仍标明原时间，两店单号互不出现。
2. 浅色标准下核对首页提示、保证金抽屉与行内回款。深色紧凑下以 320、390 × 760 横移内外表，两表各自滚动，旧回款说明在可视区内。切换外观无额外请求。展开查看不重读商家，前后快照一致。证据为 `reports/operations-commerce-bSHy0R/` 中的 `result.json`、`partial-deposit-history.png`、`partial-funds.png` 与 `partial-funds-dark-390.png`。
3. `reports/ops-1216-paired/partial-*.log` 记录修复前的用例和修复后结果。网页模拟 25 项、417 组尺寸、108 张截图。配套读取、限流短测、菜单及离线 1171 项通过。长期自然计时独立记录。
4. `reports/ops-1216-r7/check/` 重新解压 R7，核对压缩包路径、清单及文件字节。隔离 R6 副本升级，备份 283 个文件逐一吻合，升级后 293 个文件与手工解压一致，再运行跳过覆盖。原样加载内层扩展，版本、后台进程、个人中心和空白可编辑服务地址通过。命令脚本禁用自动唤起浏览器后，以随包 Node 22.24.0 启动本机站点，核对 15 个站内入口和临时登录。保证金默认 7 行，包含已提取后 8 行，在途资金 8 行。浅色标准及深色紧凑截图见 `R7-dashboard.png`、`R7-deposits.png`、`R7-funds.png`、`R7-selection-dark.png`。
5. 无头 Chrome 无法确认首次系统权限弹窗。配套测试只在独立副本为 `127.0.0.1` 预先授予主机权限。已验插件登录、菜单进入 `/tk`、退出互不影响，及从插件主动发起网站登录后一次性交接。未改交付包权限。未测试真实卖家、系统默认浏览器自动打开、云端或比特 R5。

<a id="ops-check-receipts"></a>

## 2026-12-16 · 读取历史检测结果

开发版 0.2.118。见[原包及保留范围](operations-same-account-handoff.md#ops-check-receipts)。本次更改既有回执解析及服务归集，不改变页面布局。单次识别结果用隔离样本，徽标及资金复验另走完整本地浏览器。

| 验收项 | 结果与记录 |
| --- | --- |
| 故障复现 | `reports/ops-1216-paired/check-red-1.log` 的三个新增用例分别复现二次读取丢失作废标记、核对账号期间取消仍返回成功、商品和凭据同时缺图文导致误报。 |
| 回执与历史 | 标题作废后只保留独立的主图命中。无主图命中则标明作废。已验 15 天边界、旧时间、换号、中止、任务替换、状态缺失、概率错误、请求不匹配与未知任务。没有自动提交或清理。 |
| 两站同号 | 本地服务插入四份模拟回执。仅一份与商品和有效主图命中相符。新加坡店标明 AI 检测，泰国店提示其他店铺同款。重启后结果一致。模拟 20 小时后改名并增量更新，两站提示撤下，四份记录仍在。商品、网页概览及徽标均不含查询账号、任务号、原始原因或综合概率。 |
| 离线 | `node --test tests/operations-product-catalog.test.mjs tests/operations-product-service.test.mjs tests/operations-product-risk.test.mjs` 共 32 项及 `npm.cmd test` 全部 1168 项通过，见 `reports/ops-1216-paired/check-service-2.log` 和 `check-full-1.log`。 |
| 联动 | `node operations-service/acceptance-commerce.mjs --badges` 和不带参数的普通配套验收通过。泰美同号未串店。已验跨会话停用、模拟单店撤权及商品、资金、健康和个人词库回归。见 `reports/operations-commerce-fwxcbp/result.json` 和 `reports/operations-commerce-DGWlGu/result.json`。 |

<a id="ops-badge-clock"></a>

## 2026-12-16 · 原商品页风险徽标和多站点缓存

开发版 0.2.118。见[原包位置和实现范围](operations-same-account-handoff.md#ops-badge-clock)。使用本机独立的无头 Chrome、回环服务和临时数据库。检测证据由模拟数据提供。无真实卖家请求、外部检测、广告或付费操作。

| 验收项 | 结果与记录 |
| --- | --- |
| 商品页交互 | 首次复现悬停与键盘展开两个面板。修复后 `node tests/native-product-tools-smoke.mjs` 16 项通过。Tab、Esc、回车、空格、触屏、外部点击、复用行、宽 320/390 像素、深浅色及跟随系统和两档密度均已复验。未改宿主勾选，无额外读取。见 `reports/native-product-tools-check.json`、`native-product-risk-dark.png`、`native-product-risk-320.png`。 |
| 泰美同号 | `node operations-service/acceptance-commerce.mjs --badges`。两个模拟站共用首件商品编号，分别显示图片相似和标题相似。没有检测时间的站点不显示检测摘要。关闭、重开不重新提交商品。 |
| 跨会话停用 | 首次复现第二会话关闭后已有标签页残留。修复后首次读回设置就清空两个页面。单独撤销模拟泰国授权后，重新打开仅泰国标签和缓存清空。美国站和已保存的两店快照不变。见 `reports/operations-commerce-4tmKDI/result.json`。 |
| 自动测试 | 专项 44 项，含后台重启、延迟查询和已停用时的迟到回执。全量离线 1164 项通过。见 `reports/ops-1216-paired/badges-auth-1.log` 和 `badges-full-1.log`。 |
| 关联回归 | 当前源码的 MV3 上传、丢回执、限流及人工验证通过，健康页 23 项含 11 次本地下载，外部请求为零。普通配套服务复测两站商品、保证金、在途、退款及词库通过。详见 `reports/ops-1216-paired/badges-{mv3,health,commerce}-1.log`、`reports/operations-commerce-wUjud7/result.json`。 |

`node operations-service/acceptance-commerce.mjs --badges --natural` 另在普通本地服务验证实际经过 15 分钟与 1 小时。首轮在交互与跨会话修复前启动，第二轮使用修复后源码。按独立报告的检查点记录自然时间，和单测模拟时钟分开。

原包真实检测源和授权加载模式未接入。未操作广州服务、比特 R5、真实店铺、TUN 或已有构建。

<a id="ops-violation-list"></a>

## 2026-12-16 · 违规记录筛选、排序和处罚原文

开发版 0.2.118。见[本次证据和范围](operations-same-account-handoff.md#ops-violation-list)。只在本机回环服务与模拟店验收，原站只查看演示和切换只读筛选。

| 验收项 | 结果 |
| --- | --- |
| 待办与期限 | 42 条记录分组，按 3、7、30 天、严重及交集核对。临期单勾按违规时间。大盘待办按截止时间。截止降序、升序、复位及违规时间两种顺序均通过，已截止、缺日期分别置后。 |
| 筛选和输入 | 保留未提交关键词，切换临期、严重和排序不误发查询。回车提交「侵犯商标」为 5 条。原因计数、国家、申诉、处罚选项和清除后的地址均复验。 |
| 原文和无障碍 | 四标签组合在悬停、回车、手机触摸下可查完整处罚。Esc 收起，按钮保留焦点并清理描述关联。未知处罚及特殊字符原样安全显示。 |
| 视觉 | 复验浅色标准、深色紧凑、跟随系统及窄屏。截图在 `reports/operations-web-ui/`，含 `violations-urgent-dark.png`、`violations-wide-2560.png` 和 `violations-touch-390.png`。 |

首次单测发现排序返回的新数组未被使用，修正后专项 77 项、全量离线 1161 项均通过。网页模拟 25 项、417 组尺寸、108 张截图，登录前后菜单 13 项和两个独立 Chrome 配置 50 项通过。记录在 `reports/ops-1216-paired/violations-{unit-3,full-1,web-2,menu-1,pair-1}.log` 与 `reports/operations-phase1-JEYmBM/result.json`。两配置同机运行。未验真实申诉和原站文件导出，未更改广州服务、比特 R5、旧构建或正式包。

<a id="ops-risk-view"></a>

## 2026-12-16 · 侵权商品与判罚查阅

开发版 0.2.118。对照[原站演示及数据范围](operations-same-account-handoff.md#ops-risk-view)。本机无头 Chrome、回环服务、临时数据库与合成店铺，未对真实店铺执行操作。

| 验收项 | 结果 |
| --- | --- |
| 统计和筛选 | 七店逐项核对。美国含下架 4 件，输入关键词后提交只剩 1 件，分组数量不变。泰国中风险疑似项切到高风险时为空，分组仍为 2、2、1、2。越南无已检测商品时可看到已判罚商品。 |
| 搜索与排序 | 草稿切中风险 4 件，含下架 7 件，切到全部 208 件，页大小改为 50，选新加坡剩 22 件。返回侵权页保留 50，提交后切标签清空。风险、售价、上架时间和品牌出现次数依次验证降序、升序及恢复默认。 |
| 判罚查看 | 模拟 7 件共 9 张工单。查看泰国商品的两张工单，打开早期工单，返回原商品链接。单条详情、被罚商品大图依次按 Esc 原位返回。未跨站关联，未把服务指标工单误当成商品。 |
| 界面 | 浅深两色、标准与紧凑、1440 至 320 像素。筛选按钮无双行挤压。宽屏并排看本人判罚和两条品牌证据，窄屏不溢出。演示不外跳，已下架显示无需处理。 |
| 本人范围 | 泰美模拟店使用相同商品编号。已验证登录后异步列表、选店草稿、返回时两个滚动轴与排序焦点、重复个人词去重和删除后完整列表。 |

本地日志见 `reports/ops-1216-paired/` 下的 `risk-full-1.log`（全量 1156 项）、`risk-target-3.log`（72 项）、`risk-web-4.log`（24 项、416 组尺寸、105 张截图）、`risk-menu-4.log`（13 项）和 `risk-commerce-4.log`。双站记录在 `reports/operations-commerce-wlEw20/result.json`。截图见 `reports/operations-web-ui/` 下的 `products-light.png`、`risk-brand-origin-dark.png` 与 `risk-history-ticket-dark.png`。

<a id="ops-health-detail"></a>

## 2026-12-16 · 健康与评价详情

开发版 0.2.118。依据和缺证边界见[交接](operations-same-account-handoff.md#ops-health-detail)。本机无头 Chrome 使用测试账户和合成数据，外部图片在浏览器内拦截，未联系实际店铺。

| 验收项 | 结果 |
| --- | --- |
| 记录范围 | 菲律宾最近违规与差评各 5 条，分别可看全部 8 和 11 条。未回复 5 条。越南有 6 条未回复，最近仍只显示 5 条。已验严重组 2 / 3、首尾停用、单店两个方向都停用。 |
| 待办路径 | 大盘进入仅有待回复的 6 家，评价初始仍选中差评。模拟同号不同站点切换无串图，超过 30 天的已存明细仍可在全部中查看。 |
| 预览和键盘 | 点击主图、键盘打开第二张晒图，Esc 返回照片、评价入口和原店铺。未回复筛选与滚动位置保持。长名称按文本显示，未知来源只给手动链接，失效主图或晒图不影响正文。 |
| 布局和请求 | 通过 22 项网页模拟检查、415 组尺寸与 103 张截图，包含深浅色、两种密度及 320 像素长标题。无意外外部请求。`reports/operations-web-ui/` 下见 `reviews-demo-light.png`、`review-photo-light.png` 和 `review-detail.png`。 |

记录在 `reports/ops-1216-paired/` 下的 `review-units-1.log`（56 项）、`review-ui-1.log`、`review-menu-1.log`（13 项）和 `review-full-1.log`（1,153 项离线测试）。未涉及实际账号的商家读取、回复或导出。

<a id="ops-money-view"></a>

## 2026-12-16 · 按店铺查看资金、估算和两月回款

开发版 0.2.118。仅限本机模拟 Chrome、数据库和测试账户，原站演示用来核对页面。见[交接及金额差异](operations-same-account-handoff.md#ops-money-view)。未查询本人店铺或接入第三方汇率。

| 验收项 | 操作与预期 | 结果及本机证据 |
| --- | --- | --- |
| 选店和统计范围 | 通过店名和店码筛选，Tab 退出不提交。回车选中、清除、后退和再次后退。只选一家不改变全店汇总。 | 两页均通过。只看搁置时汇总为 1 家，币种只剩英镑，店铺候选仍为 8 家。 |
| 金额说明 | 悬停合计，在表格按店查看四项，Tab 到回款，Esc 关闭。焦点在外观栏时，悬停后也能关闭且不跳焦点。 | 配套首轮发现键盘焦点在工作区外时关不掉，改为仅监听已打开的提示，重测通过。缺汇率的账户看不到演示汇率，失败时使用摘要原时间。 |
| 账目 | 12 月 16 日 11:47 快照按各币种、两个月与八家店复算。核对待处理扣款、空流水、退款单以及封店回款。 | 通过。保证金 12,194.00 元，在途 111,043.10 元，12 月与 11 月回款分别为 44,906.36 和 95,311.35 元。12 月 15 日布局用例另有一组滚动日期。 |
| 明暗与尺寸 | 浅色、深色、跟随系统，标准与紧凑。320、390、768、1024、1440 像素和 2560×1306。触摸查看、点空白关闭、按店码选店。 | 通过。窄屏表格可横向滚动，展开箭头与店名垂直居中，说明不越过窗口。`reports/operations-web-ui/` 下 `deposits-wide-2560.png`、`funds-wide-2560.png`、`funds-rates-light.png`、`funds-touch-390.png`、`funds-breakdown-dark-320.png`。 |

本机 `reports/ops-1216-paired/` 的 `money-ui-3.log` 记录 21 项操作、414 组尺寸和 101 张图。`money-commerce-3.log` 验证已登录泰、美两站各自的四项、四条流水和两张退款单。`money-menu-2.log` 通过 13 项，`money-units-1.log` 通过 56 项，`money-full-2.log` 通过全部 1,153 项离线测试。历史确认、导出、真实状态码及实际换汇规则仍待核对。

<a id="ops-shop-scope"></a>

## 2026-12-16 · 按店铺筛选、全店汇总和键盘返回

开发版，本机隔离浏览器与模拟店。原站依据及边界见[交接](operations-same-account-handoff.md#ops-shop-scope)。工作区采用浅色、深色、跟随系统以及标准、紧凑两档。原站只看标有演示的页面，未操作比特端、真店或广州服务。

| 复核项 | 操作和预期 | 结果和本机证据 |
| --- | --- | --- |
| 同卖家两站 | 从资金店名进入墨西哥，按同号查找、点需关注、后退、再选泰国。不能跳到另一站。取消只看后同号可查两站。 | 修复前返回两行，修复后 25 站模拟只列目标站。取消、重置、搁置、旧修订冲突和丢回执保护均通过。 |
| 选店与焦点 | 用店码、备注、店名和重复卖家 ID 验证。无匹配按回车不提交，Esc 返回触发器。切店不提前提交其它输入。 | 通过。`shop-picker-light.png`、`shop-picker-dark-320.png`。资金与商品保留原有搜索和 Tab 顺序。 |
| 名称与复制 | 从长表右下键盘聚焦首店，Tab 到复制，Esc 回原店，Enter 打开菜单，关闭后用户滚动收卡。 | 1280×720 和 320×640 通过。`shop-copy-keyboard-1280.png`、`shop-copy-keyboard-320.png`。无备注不显示空备注行。 |
| 当前与全部 | 健康页选店、只看未回复或严重，再进入违规。管理与违规汇总应保留全部。切换页容量和重置筛选。 | 通过。演示四卡 7／265／7／3 与 42／15／5／4。105 家分页单测及 81 家含 51 条的原例均核对 20、50、100 档。`summary-full.png`、`shop-sps-retained.png`。 |

`reports/ops-1216-paired/` 下 `station-demo-3.log` 54 项、`station-full-2.log` 全量 1,151 项、`station-demo-ui-2.log` 19 项操作与 414 组尺寸、`station-menu-1.log` 配套菜单 13 项均通过。`reports/operations-web-ui/` 留 96 张截图。工作簿 18 项说明及一项汇总已核对，测试副本变更一个状态后还原，206 行与进度表一致。导出、真实汇率、授权外资料均未从演示推定。

本机配套复验也已通过。`operations-phase1-64E1ha/result.json` 共 50 项，两套插件配置和无插件网页分别核对登录、单站操作、搁置及撤权。`operations-commerce-Gx5Ddq/result.json` 从两站商品首屏读入，实测同号隔离、4 条保证金流水、2 条退款、回款明细、旧搜索保留、词库导入与删除。两者均在 `reports/`，不代替实体双机或真实间隔结果。

<a id="ops-sync-receipts"></a>

## 2026-12-16 · 商品丢回执和指标中断

对应[交接记录](operations-same-account-handoff.md#ops-sync-receipts)。星轨 0.2.118 源码，临时库和模拟店。本批无页面和样式改动，模拟时钟与服务答复只在独立测试中使用。

| 复验 | 结果 |
| --- | --- |
| 158 到期新列表 | 修正前只查旧回执，未提交新列表。修正后旧回执只查一次，确认到期后另开任务，只上传新增行，以完整 ID 表确认移除。另一设备占用时，距离到期还差一毫秒仍不写入。旧本机记录缺序号、未知结果和同轮读取不重放。 |
| 157、158 断批 | 201 件在第一批 200 件保存后断线，重启仍显示上次完整数据。等待一小时以前只查状态。到期后重新读取，用新任务按 200、1 件上传，将新标题一并提交。9,999 件、10,000 件、时间较早的新编号及换设备回执仍通过。 |
| 128、129 人工验证 | 修正前保证金验证叠加失败上报超时，会继续读取资金、健康和违规。修正后 HTTP 503 或 429 均停止后续读取，前者按首次失败退避五分钟，后者让剩余到期项一起等一小时。已保留同轮观察时间与各组旧值。 |
| 插件配套 | `node tests/operations-summary-mv3-smoke.mjs src` 使用单独 Chrome 配置。实测三页五件、旧服务不上传、乱序翻页、回执和待检测缓存。模拟确认到期后，新列表取得新编号。保证金弹出人工验证且回执中断时不再请求退款、在途、健康与违规。 |

`npm test` 1,145 项全过，跳过 0 项。商品六组 44 项，摘要与资金六组 58 项，含原包离线对照。本机日志在 `reports/ops-1216-paired/`，修正前见 `receipt-before.log`、`challenge-before.log`，复验见 `receipt-2.log`、`challenge-1.log`、`receipt-mv3-1.log` 和 `receipt-full-1.log`。不计入实体机联测或真实经过时间。

<a id="ops-selection-tree"></a>

## 2026-12-16 · 截流选品三级类目

复核 175～179、181，详见[官网可见范围与本地实现](operations-same-account-handoff.md#ops-selection-tree)。星轨只用临时库、无头 Chrome 和本地页面做交互验收。

| 操作与预期 | 实际与证据 |
| --- | --- |
| 泰国默认折叠，按层级选中与取消。保留同名项及筛选前选择，不用伪造的平台编号 | 通过。`npm.cmd test` 1,140 项，无跳过。`tests/operations-selection.test.mjs` 覆盖 26、177、1,518 三层数量和顺序样本、半选、同名和跨分支选择 |
| 登录星轨，检查九站、三级搜索、开关、回退和重置，不触发外部查询和授权 | 通过。`node operations-service/acceptance-menu.mjs` 共 13 项，站点和筛选变化无业务请求。白牌开关仅按官方指南验证本地排序指示 |
| 键盘展开、空格选择、搜索后 Esc 返回、深浅色与跟随系统、标准和紧凑密度。滚动后弹层完整可见 | 通过。`node tests/operations-web-ui-smoke.mjs` 17 项、413 组、91 张截图。选品弹层在 1440×900、1280×720、1024×768、768×442、390×844、320×640 检测边界。`reports/operations-web-ui/selection-tree-light.png` 与 `selection-tree-dark-320.png` |

复验中修正短窗口滚动时锚点带走弹层的问题。窄屏和低高度窗口使用原生居中弹层，宽屏沿用控件下方定位。未对原站提交查询、导出、收藏或授权。其他站点类目和真实榜单回执待核。

<a id="ops-penalty-link"></a>

## 2026-12-16 · 被罚商品与违规记录

专项 125、163、172，关联一期 73。使用当前源码、临时 PGlite、本机 Chrome for Testing 和模拟店。证据边界见[开发交接](operations-same-account-handoff.md#ops-penalty-link)。

| 操作与预期 | 实际与依据 |
| --- | --- |
| 同一工单有多件商品，同号跨站不互串。未经确认的外链、冲突工单及样本不作为本站判罚 | 通过。`npm.cmd test` 1,138 项，无跳过。`operations-product-service.test.mjs` 和 `operations-product-catalog.test.mjs` 覆盖长编号、改名、仅标题、仅图、重复、过期授权与插件概览隔离 |
| 登录后先不做整店同步，从违规页和已违规商品分别打开同一工单，过期后清空详情 | 通过。`node operations-service/acceptance-menu.mjs` 13 项。实际网页、服务和临时库配套运行，打开详情无额外业务读写 |
| 演示商品、直达违规、健康详情三个入口，主图放大后逐层 Esc 归还焦点。深浅色、标准紧凑和窄屏长标题不横溢 | 通过。`node tests/operations-web-ui-smoke.mjs` 16 项、394 组、89 张截图。全页覆盖 320～2560 像素，抽屉重点检查 1440 和 320。`reports/operations-web-ui/penalty-demo.png`、`penalty-multiple.png`、`penalty-multiple-narrow.png`。长标题内的标签按文字呈现，图片由本地路由返回 |

本轮未访问真实商家或改动联测环境。原服务线上清单、实时补查、真实截图与平台处置待核。

<a id="ops-paired-local"></a>

## 2026-12-16 · 本机配套与长表复验

开发版 0.2.118，从 `a820267` 接续。对应[第九批](operations-phase1-progress.md#review-paired)和[开发交接](operations-same-account-handoff.md#ops-paired-local)。以下均为回环服务或离线拦截的合成数据。输出目录只保存在本机。

| 验收方式 | 操作与预期 | 本次结果 |
| --- | --- | --- |
| `npm.cmd test` | 原功能及新增统计回归。仅商品首屏有分时须区分零分、未读和健康明细 | 1,136 项通过，无失败或跳过 |
| `node operations-service/acceptance.mjs` | 独立扩展 A、B 及无插件浏览器。拒绝错账号和过期操作。首次启用不绑定。两入口直达，旧内页仍能跳转。主动本地读取不上传 | 50 项通过，`reports/operations-phase1-zSHyYm/result.json`。覆盖同网址换店取消、关页、重启、退出、搁置及模拟解绑 |
| 同上，插件两表 | 切换国家和分数门槛，核验地区、时间与建议。核对默认导出、显式选择和被隐藏选择。混合忽略后从另一端恢复 | 5 个 XLSX 均按汇总和明细逐行核对，跨店重号不串。主请求失败、可选项失败、429 保留各自旧值。模拟到期与实际经过分开 |
| `node tests/operations-health-ui-smoke.mjs --source` | 浅深色、标准与紧凑，1440、1366、1024、768、390、320。建议弹窗、筛选、导出、手动读取和关停 | 23 项、11 次下载通过，外部请求 0。一次未传 `--source` 的旧构建检查超时，未将旧包计为本轮通过 |
| `node operations-service/acceptance-commerce.mjs` | 两站同商品号，插件到普通本地服务再到网页登录。比对 10 件商品、两个币种、四行流水、两行退款、分站回款。个人重复词只应命中一个站点 | 通过，`reports/operations-commerce-WhiPN3/result.json`。页面未触发额外卖家读取。610 像素宽下排序、返回保留滚动与焦点，刷新保留两个输入草稿 |
| `node tests/operations-web-ui-smoke.mjs` | 浅深色、标准与紧凑，1440、1024、768、390、320。另在 320、768、1024、1280、1440、2560 滚动商品、店铺、在途和选品表 | 15 项、392 组布局、86 张截图。商品翻页返回恢复两轴，窄屏可横向滚动。选品仅临时加入 20 行做几何检查，撤回后空表保留，导出禁用，无云榜请求 |

真实间隔另用 `node operations-service/acceptance-natural.mjs --natural` 及 `node operations-service/acceptance-commerce.mjs --natural`。前者核对 6 小时缓存与关页后 900 分钟闹钟，后者在各间隔前后从商品管理打开首屏。时间以实际请求日志为准。未测真实店、TUN、五台实体机或原私服，也未操作广州及比特 R5。

<a id="ops-funds-review"></a>

## 2026-12-15 · 保证金、回款与原币排序

对应[交接](operations-same-account-handoff.md#ops-funds-review)和[专项检查点](operations-inventory-items.md)。仅用本机模拟店和内存数据库，无外部财务读取或写入。

- `npm test` 共 1,135 项通过，无跳过。包含 `node --test tests/operations-finance-web.test.mjs` 的 9 项。造出上月最后一毫秒读取的空回款，本月摘要成功而回款失败，预期本月未知、上月为零，实际符合。切换为本月零点起的空记录后上月显示未知。正、负、零、混币、缺金额和四位小数均按可比范围排序。
- 模拟上次部分提取、本次余额为零但流水失败。保留最近流水，待核对仍在默认列表，已提取数不增。下一次完整读取时按新结果判定。仅有未开户且缺币种的在用店时，首页不会要求再次同步。
- `node --test operations-service/acceptance-menu.mjs` 12 项通过，含外层测试。已到账 76.99 元和未来时间 999.88 元都可见于回款明细，后者显示待核对，不进列表合计和最近到账。登录失效后停止读取。
- `node tests/operations-web-ui-smoke.mjs` 14 项通过，392 组尺寸、74 张截图，覆盖浅色、深色、跟随系统、标准及紧凑和 320～2560 宽。在保证金和在途页输入「海风」后按 Tab，候选只剩海风百货，焦点、条件、地址与历史均符合预期。选定才筛到 1 家，后退恢复原列表。截图在 `reports/operations-web-ui/`，日志在 `reports/ops-1215-funds-review/`。

<a id="ops-auth-pages"></a>

## 2026-12-15 · 登录后菜单、截流选品、广告与视频和词库导入

本轮接续 `6903602`。官网使用已有登录，仅核可见内容，未提交、查询、授权、下载或使用真店。星轨在内存数据库、隔离浏览器和模拟账号下验收。参见[原站观察](operations-inventory.md#ops-auth-pages)、[开发交接](operations-same-account-handoff.md#ops-auth-pages)与[逐项进度](operations-inventory-items.md)。

- `npm test` 1,131 项全部通过，无跳过。含受限页路由、选品初始值和站点、个人词两种分隔符、1,000 条边界、拒收全局词和插件凭据、整批校验、重复词不覆盖、无效回执及中断不重发。
- `node tests/operations-web-ui-smoke.mjs` 14 项通过，392 组尺寸，74 张截图。覆盖 320～2560 宽、浅色和深色、标准和紧凑、顶栏和侧栏。登录后五个页面切换外观、菜单和发布标签没有新增业务请求。保留保证金、在途、健康、商品、违规及多店回归。
- `node --test operations-service/acceptance-menu.mjs` 12 项通过，含外层测试。检查 13 / 15 个入口和货盘外链、直达与登录、返回、退出隔离、三种主题切换、规则与商务中心站内转向、发视频三标签、店铺绑定不授予广告或发布权限。模拟会话到期后原草稿不可见。保证金流水、退款和在途回款只在需要时读取，失效后拒读。
- 选品预期为默认泰国、销量降序、每页 10 条。核过 26 个一级类目搜索、多选、Esc 归焦、九站切换清空类目、每页 20 条、排序和重置。浏览器后退保留条件，菜单重新进入恢复默认，未把条件带入地址或历史状态。查询未联网，不能勾选或导出空表。
- 导入弹窗在宽 320、390、768 下无横向溢出，缩放保留文本。模拟 TXT 和 CSV 的选择、取消、编辑、错误格式及无效 UTF-8。读取失败后保留原稿并禁交，修改默认原因不能解锁。文件内去重、库内重复由服务确认。用 2,001 条模拟第二批断开，第一批新增 999 条、重复 1 条，第二批 1,000 条待核对，最后 1 条未发送。提示离开词库后清除。
- 本机证据在 `reports/operations-web-ui/` 的 `signed-rail.png`、`signed-selection-light.png`、`signed-selection-dark-compact-320.png`、`signed-publish-accounts.png` 和 `result.json`。测试日志在 `reports/ops-1215-ego-1930/`。未验云榜数据、真实投放和发布、全局词审核、员工权限、正式环境与跨机计时。

<a id="ops-products"></a>

## 2026-12-15 · 商品与风险 155～174、选品及权限 175～206

- 最终 `npm test` 1124 项全部通过，无跳过。商品及判罚使用本地模拟、PGlite 和原包离线样本。核过 9999 件分 50 批、10000 件仅计数、空列表不误清、分批缺页不发布、跨账号与设备隔离、同站多授权、搁置与撤销、延迟回执不延长间隔。判罚给定清单的普通、连续失败和限流三组与原包比对，核请求次序、间隔、提交和冷却。主图按原包比对 RGB、RGBA、裁边、低信息及距离。
- `node tests/operations-web-ui-smoke.mjs` 13 项，291 组尺寸，57 张截图。含深浅色、标准及紧凑、320～2560 宽、两种导航。核过大盘第四卡、店名到商品、默认 5 件、交叉筛选、下架和等级、来源及大图、词库范围和品牌词状态。宽屏输入提示无遮挡。保留店铺首屏示例 295 件及最近完整列表在架 208 件，两者可能不同步，商品页给出统计口径。
- `node --test operations-service/acceptance-menu.mjs` 6 项通过。独立网页会话检查访客、登录、失效、个人词、受限入口及资金明细。服务模拟核对同站有效授权，解除授权保留原记录且拒绝迟到批次。无商品在架状态时显示未知。没有给未核实的广告、规则和发布操作增加执行入口。
- 在 `reports/ops-1215-products/` 独立复制插件源码并构建，`tests/operations-summary-mv3-smoke.mjs` 经 Chrome 验证首屏和七项摘要、旧服务、乱序与失效令牌、三页五件按 2＋2＋1 批次提交、丢回执只查状态、待检测约 15 分钟。健康与配置、原生商品工具、`tests/selection-panel-smoke.mjs` 分别验证开关和徽标、榜单地区与消息来源、超时手动外跳、三处同款抽屉及恢复原操作。外站内容均用拦截样例。
- 本地证据见 `reports/ops-1215-products/` 的 `full3.log`、`smoke5.log`、`menu4.log`、`mv3v4.log` 及 `reports/operations-web-ui/`。原服务检测、静默加载、真实商品或资金、外站登录与广告权限未验。广州及比特 R5 未更新。[开发交接与缺口](operations-same-account-handoff.md#ops-products)

<a id="ops-dashboard"></a>

## 2026-12-15 · 数据大盘和原五页 96～116、121～126本机模拟验收

- 当前分支本机 `npm test` 1072 项全部通过，含北京时间边界、同店重复、跨店同号、材料缺失、待办、未知分类、多罚跳转与两向排序。`node --test operations-service/acceptance-menu.mjs` 5 项通过，配套服务与浏览器验证七页直达、访客隔离、登录后跳转、会话过期及私有资金明细。
- `node tests/operations-web-ui-smoke.mjs` 11 项、151 组布局、36 张截图。1280 顶部布局、2560 顶栏及两种侧栏宽度按 U1 复核。320、390、768、1024、1440 另核深浅两色和标准、紧凑。检查待办 12／4、18 条涉及 6 店，正常 4、二审 1、近 7 天违规 11，处罚分布点击后 27 条，最近记录双键定位，严重违规 3 店和抽屉返回焦点。搜索、复制反馈、介绍页示例及键盘旋转只用本地数据，访客期间只有首次会话查询。
- 证据在 `reports/ops-1215-dashboard/` 下 `full2.log`、`smoke4.log`、`menu2.log` 和 `reports/operations-web-ui/overview-*.png`。真实经营标签、普通差评率、真实导出列和跨端部署未验。

<a id="ops-finance"></a>

## 2026-12-15 · 保证金、在途与回款 130～154本机模拟验收

[逐项记录](operations-inventory-items.md) · [来源及配套说明](operations-same-account-handoff.md#ops-finance)。沿用模板 C 和星轨主题密度。报告在 `reports/ops-1215-finance/`，网页图片在 `reports/operations-web-ui/`。

| 操作 | 预期与实测 | 证据 |
| --- | --- | --- |
| 模拟商品首屏，关闭健康开关 | 隔离 MV3 构建读取全部七组，账主体不外发，第二次只计数，翻页不触发 | `tests/operations-summary-mv3-smoke.mjs` |
| 比较 v3.3.2 原函数 | 请求、金额解析和资金归一化通过。验混币、负调整、跨年月、500 笔覆盖、两组流水、退款、429、旧时间与长号 | `tests/operations-finance-*.test.mjs`、`tests/operations-summary-service.test.mjs` |
| 补缴、筛选、明细、关闭与排序 | 8 店概览，默认列 7 店，补缴 2 店且平台不足额优先。抽屉排序不关闭。退款不自动记提取，回款可展开收起，演示未发业务请求 | `deposits-light.png`、`deposit-refund.png`、`funds-details.png` |
| 浅深、跟随系统、标准和紧凑 | 10 项网页检查通过，147 组布局，30 张截图。网页覆盖 320、390、768、1024、1440 宽，另测 1280、2560 店铺页。外观改变保留回款展开及筛选 | `tests/operations-web-ui-smoke.mjs` |
| 真实代码和模拟库 | 7 页直达、店名跨页、明细按需读取及会话过期共 5 项，授权、会话、历史及并发 19 项均通过。完整离线 1066 项通过，零跳过 | `menu2.log`、`services.log`、`offline1.log` |

真实服务、双机自然计时和财务上游未测试。未核实项见开发交接，不将演示金额、成功码或导出假设用于本人数据。

<a id="ops-shop-summary"></a>

## 2026-12-15 · 第 117～120、127～129 项本机模拟验收

[专项执行表](operations-inventory-items.md) · [请求和版本边界](operations-same-account-handoff.md#ops-shop-summary)。以开发版源码和 `reports/ops-1215-summary/` 内独立构建验证。网页沿用模板 C、原表格和原生弹窗。未使用外部商家账号或在用浏览器配置。

| 对象及操作 | 预期及实测 | 复验入口和证据 |
| --- | --- | --- |
| 插件商品管理读取模拟泰国店首屏 | 关闭健康统计仍登记总数及五组非财务指标。同轮时间相同，翻页、探测和未启用上报的读取不触发。再次首屏仅刷新总数。面板不含内部回执，服务无商品清单及私有字段 | `tests/operations-summary-mv3-smoke.mjs`，独立 Chrome for Testing 配置，禁用外部解析 |
| 原包字段及缓存 | 0、长 ID、6 万以上总量、SPS 切版、暂无评分、成长身份、同号跨站、挑战、限流和分页缺失符合预期。30 秒缓存复用、切换隔离及过期重读通过 | `tests/operations-summary-read.test.mjs`、`tests/operations-summary-sync.test.mjs` |
| PGlite 模拟服务与两台模拟设备 | 七组独立写入，保证金未开户和空回款均为注入样本。SPS 失败后只补读该组。撤权、同毫秒、迟到、未绑定、跨设备在计数前后插入旧请求均不破坏新数据。原健康快照不变 | `tests/operations-summary-service.test.mjs`，另跑并发、授权、历史及会话 19 项 |
| 首页 → 每日上限或限单记录 → 重置 → 店铺详情 | 模拟店 30 单、0 单均可定位。重置后 7 家中 6 家有总数，合计 295。SPS 0 分、未知与失败保留旧值可区分。点击店名查看分项时间，Esc 关闭，切换跟随系统保留筛选且不发业务请求 | `tests/operations-web-ui-smoke.mjs` 共 9 项检查、106 组布局、22 张截图。见本机 `reports/operations-web-ui/summary-full.png`、`summary-details.png` 和 `summary-dark-compact-320.png` |
| 外观及原功能 | 浅色、深色，标准、紧凑，1440、1024、768、390、320 宽。摘要补测 1280、2560 宽，表格内滚动，页面无横向溢出。搜索提示已修正。原五页会话、插件绑定、忽略恢复、排序筛选与 11 次双表导出均通过 | `operations-service/acceptance-menu.mjs`，`tests/operations-dashboard-ui-smoke.mjs` 和 `tests/operations-health-ui-smoke.mjs --source`。健康页脚本首次传构建路径读旧版超时，按脚本指定模式复验源码通过 |

`npm test` 1050 项通过，无失败或跳过。报告为本机 `reports/ops-1215-summary/offline-final.log`。自然 15 小时及双机时钟、真实平台样本、原版成长状态含义、私服覆盖策略和财务实际读取仍未验证。未更换比特 R5 或部署服务。

<a id="ops-94-95"></a>

## 2026-12-15 · 第八批 94、95 · 历史和菜单

[全表复核](operations-phase1-progress.md#review-95) · [原包依据及待核边界](operations-same-account-handoff.md#ops-94-95)。使用本机临时数据库、模拟店铺和隔离 Chrome。本轮未改 UI 样式、未更换比特端 R5、未访问广州服务和真实商家。报告路径相对本机仓库。

| 检查 | 预期与实际 |
| --- | --- |
| 94，历史保护 | 修正前 6 组中有 4 组失败，见 `reports/ops-94-history-before.txt`。修正后扩大到 7 组。跨设备旧序号、其他设备冒用同序号、成功后重复提交、服务重启均不能改写已有结果。读取失败或部分完成时保留上次完整记录和时间，完整空结果及零值可以保存。 |
| 94，恢复期间的旧回执 | SG 忽略后重启服务再恢复，旧请求返回未保存。同一授权的 MY 在途结果可正常保存。插件关闭账号统计、网页再开启，两设备两站点的旧回执均未写入。新同步成功。 |
| 94，违规明细完整性 | 总数为 2 却返回空列表、仅一条或两条重复编号，均返回 400，四段数据未变。评价总数含中好评，验证三条中好评且无差评明细时仍可正常保存。 |
| 94，新旧顺序 | 同毫秒内第二个有效序号能将 201 分更新为 202 分，同时更新经营状态、违规、评价和商责统计。重发同序号不改写。服务时钟回拨 1 毫秒时拒绝保存，重启不改变旧值。旧快照只有成功时间也受保护。 |
| 95，网页可见范围 | 五个入口未登录时概览均返回 401，只显示登录。登录保留原入口，切换演示及本人空列表仍只见五项和唯一当前标记。店名菜单只含两条带站点键的链接。模拟会话过期后刷新，菜单、数据和弹窗清空，后退未恢复登录内容。 |
| 关联 16，当前店切换 | 违规和差评两页均先置顶 B、勾选 B、打开 C。切换当前店为 A 后，仅 A 显示当前标记并置顶，B 保持勾选，详情仍属于 C。 |

- `npm test` 1014 项通过，未跳过。`node --test --test-concurrency=2 operations-service/acceptance-concurrency.mjs operations-service/acceptance-sessions.mjs operations-service/acceptance-grants.mjs operations-service/acceptance-history.mjs` 19 项通过。报告见 `reports/ops-94-95-offline.txt` 和 `reports/ops-94-95-service.txt`。
- `node --test operations-service/acceptance-menu.mjs` 通过 3 个子场景。测试在无扩展的临时 Chrome 默认视口中运行，请求全部由内存服务处理。`node operations-service/acceptance.mjs` 本机双插件配置、无扩展浏览器及服务重启等 42 项通过，见 `reports/operations-phase1-E3uNko/result.json`。本轮覆盖菜单行为，外观矩阵沿用[第七批记录](#ops-78-85)。
- 按原始 Excel 逐行核对 01～95，编号、名称、原表建议与原验收边界保留。极光服务端留存、重绑和角色权限未验证，星轨本机验收不得替代上述证据。

<a id="ops-78-85"></a>

## 2026-12-15 · 第七批 78～85 · 授权与会话

[专项执行进度](operations-phase1-progress.md) · [原包依据、星轨实现及待核范围](operations-same-account-handoff.md#ops-78-85)。只用本机模拟商家、隔离浏览器和临时数据库。未动 R5、广州服务、真实商家、两处 dist 或正式包。下列证据路径均相对本机仓库。

| 操作及预期 | 实际结果 |
| --- | --- |
| 首绑取消不写，个人中心按授权显示，同一授权关联多个站点 | 取消无绑定或同步写入，确认只绑定一次。当前授权置顶，列出全部站点和日期，搁置后在用列表不再列出该项。无归属、归属冲突、旧版替代键均不能操作。 |
| 搁置或还原整个授权，保留站点忽略及历史 | 网页从筛选结果发起时确认框仍列全关联站点。A 店搁置后，30 天临期、3 天临期、未回复从 3／2／2 变成 2／1／1。还原后恢复，快照和忽略标记不变。模拟 409、刷新失败和已写入但回执超时，均先刷新核对。演示和旧服务未发写请求。 |
| 解绑二次确认、身份变化及迟到写入 | 取消无写入。确认解绑当前 A 店后，仅 A 插件退出并清本地身份，网页和 B 插件仍能读取原 B 店。单测覆盖非当前店、切店、换账号、退出未确认、重复确认。数据库保留原快照，拒绝迟到同步、旧忽略、重绑及其他授权继承，普通服务返回 403。 |
| 独立网页登录、分别退出和重开 | 两个插件配置直达无会话网站均需登录。独立禁用扩展的 Chrome 登录星轨后读到两店，刷新后快照、店铺键和待办一致，退出重开需登录。网站退出不清插件，插件退出不清网站，旧页面不能接回插件。 |
| 会话边界和旧库升级 | 用服务时钟验证交接码 60 秒、网页 24 小时、插件 7 天。到期前 1 毫秒可用，到期时失效，读取不续期。按旧结构建立临时表再升级，原站点、快照和忽略均保留，查状态或关闭统计不建关联，带明确授权的同步请求建立关系，重启后仍一致。 |

- `npm test` 共 1013 项通过，未跳过，见 `reports/ops-78-85-offline.txt`。`node --test operations-service/acceptance-concurrency.mjs operations-service/acceptance-sessions.mjs operations-service/acceptance-grants.mjs` 共 12 项通过，含五设备会话并发，见 `reports/ops-78-85-service.txt`。
- `node operations-service/acceptance.mjs` 本机两套插件配置及一个无扩展浏览器共 42 项通过，见 `reports/operations-phase1-pK91xJ/result.json`。使用模拟时钟和独立服务，没有验证极光私服规则、实体双机新版或自然等待到期。
- `node tests/operations-dashboard-ui-smoke.mjs` 通过，覆盖 1440、1366、768、390、320 像素，浅色、深色及 320 像素跟随系统紧凑模式。切换外观时解绑确认保留且无新增业务请求，超时后只能先刷新。24 张截图见 `reports/operations-dashboard-ui/`，包括 `account-bindings-light.png` 和 `account-unbind-system-dark-320.png`。
- `node tests/operations-web-ui-smoke.mjs` 通过 8 项、84 组尺寸、17 张截图。覆盖浅色、深色、标准、紧凑，宽度 1440、1024、768、390、320。见 `reports/operations-web-ui/shelf-confirm-dark.png` 等。
- `node tests/operations-health-ui-smoke.mjs --source` 通过，覆盖浅色、深色、标准、紧凑与 1440、1366、1024、768、390、320 像素。复验三店筛选、忽略和恢复、排序及导出，11 份双表 XLSX、10 张截图见 `reports/operations-health-ui/`。

<a id="ops-68-77"></a>

## 2026-12-15 · 第六批 68～77 · 数据规则

[原包依据及未核范围](operations-same-account-handoff.md#ops-68-77) · [专项执行进度](operations-phase1-progress.md)。只用本机模拟数据，未动比特联测窗口、R5 包、广州服务、真实店铺及两处 dist。下列报告路径均相对本机仓库。

| 操作 | 验收结果 |
| --- | --- |
| 差评率默认排序、手选排序和导出 | 普通率降序时 3.7%、0%、缺值，升序时 0%、3.7%、缺值。全缺时保持原序，当前店置顶。账号普通率 1.8% 与店铺商责率 2.4% 独立。切换商责、差评数，复验搜索、混选和双表顺序。 |
| 违规状态和待处理 | 独立验证明确风险、关店、无风险来源和未知状态。账号待处理 1 条、单店 0 条，空标签原码 0 可导出。待处理明文、可申诉、两档期限独立。缺页、记录总数大于已读、部分店未读、出现未知标签时不显示精确待处理合计。 |
| 原版补查清单和详情 | [离线用例](../tests/operations-penalty-details.test.mjs)验证未提供清单、停用、近期已查、分组限量、长编号、切换账号与店铺、响应记录号不符、安全图片及标题长度。无商家请求、实际调度或上传。 |
| 评价、分页和汇总 | 合成含买家名的旧响应，跨店页面与导出不含买家名。本店仍可读。第 81 店的 51 条违规在网页分 20／20／11 行，跨站同号各归原店。商责问题 1／6 显示 16.7%，进度 17%，零与未知分别复验。 |
| 防止历史记录被截断 | 本机 5 个模拟设备会话和网页完整读回 51 条违规、1000 条差评。提交 1001 条及缺少记录编号的样本分别收到 413、400，旧快照完整保留。 |

- `npm test` 全部 999 项通过，无跳过，见 `reports/ops-68-77-offline.txt`。另运行 `node --test operations-service/acceptance-concurrency.mjs` 通过。独立双 Chrome 模拟店、临时服务、重启回读等 39 项通过，见 `reports/operations-phase1-1cqSz4/result.json`。
- `node tests/operations-health-ui-smoke.mjs --source` 通过，覆盖浅色、深色、标准和紧凑，窗口宽度 1440、1366、1024、768、390、320。检查 11 份双表 XLSX 和 10 张截图，含 `reports/operations-health-ui/reviews-ordinary-light.png` 与 `violations-dark.png`。
- `node tests/operations-web-ui-smoke.mjs` 通过 7 项、83 组尺寸、15 张截图。`node tests/operations-dashboard-ui-smoke.mjs` 通过 5 店及 20 张截图回归。证据在 `reports/operations-web-ui/`、`reports/operations-dashboard-ui/`。

<a id="ops-03-09-14"></a>

## 2026-12-15 · 运营中心专项 03、09～14

[95 项进度](operations-phase1-progress.md) · [开发交接](operations-same-account-handoff.md#ops-03-09-14)。在第四批提交 `12c0e7e` 上增加验收。未改业务流程、定时间隔或界面。截图和响应均来自模拟店，以下相对路径为本机报告。

| 专项 | 预期与操作 | 实际结果 |
| --- | --- | --- |
| 03、04～08、12 | 两份独立 Chrome 从违规与差评分别首绑，取消一次再确认，随后手动重读。 | 取消无绑定和保存，确认各绑定并保存一次，已授权再次同步不重复确认。保持开关、身份和站点隔离。 |
| 09～11、40～43 | 取 A 已写入的真实计时，以验收时钟触发到期前 1 毫秒、恰好到期、关页定时读取。比较 B 快照和请求。 | 900 分钟闹钟已注册。差 1 毫秒时只复核过期的开关，无采集，恰好 15 小时自动发起并保存各一次，B 原样保留。关闭标签模拟触发后重新识别身份，四段读取通过。未调整操作系统时间。 |
| 13、14、45、46、88～90 | B 忽略 A 店，A 端网页刷新，核对两档申诉、未回复和旧明细。另一端恢复，再跨端刷新。 | 30 天到期、其中 3 天临期、未回复由 3／2／2 变为 2／1／1，恢复后回到 3／2／2。忽略期间仍能查看 A 店原明细。除忽略标记外快照一致，无附加同步。此结论仅适用于星轨。 |
| 03、60～62 | 同账号 5 个模拟设备和网页并行回读，再并发绑定同店，交错提交和单端退出。 | 新增的共用店仅一行。10 次自动请求取得 5 个编号，仅最新编号和对应设备可提交，同编号重交保留原值。忽略后拦截在途回执，复登保留计时。 |

- `npm test` 982 项通过。另运行 [五会话用例](../operations-service/acceptance-concurrency.mjs) 1 项通过。见 `reports/ops-1215-r5/offline.txt` 与 `concurrency.txt`。用例使用内存 PGlite 直接调用服务处理器，无法验证物理网络和外部 PostgreSQL 锁竞争。
- [双 Chrome 验收](../operations-service/acceptance.mjs) 39 项通过，见 `reports/operations-phase1-ySm2hm/result.json`。保留登录、网页与插件分离、浅色标准和深色紧凑、1440／768／390／320 像素及服务重启回读检查。
- `reports/ops-1215-r5/service/local-rYEspG/result.json` 记录 8 组模拟迁移。由 R4 写入临时库，新版重开后检查原会话、两店、开关、旧计时、网页资源和二次重启。实体双机结果见下节，15 小时自然到期和实体五机另验。

### 广州 R5 模拟验收

- **配套文件**。R5 专用插件使用隔离目录构建，打包后解压逐件核对 284 个文件。C、D 沿用原身份，E、F 使用不同的新模拟身份。C／D／E／F 分别为 202／203／204／205 分，违规 1／2／3／4 条，未回复差评各 1 条。专用插件限制精确页面地址，附加查询和真实商家地址均不匹配。服务及静态页压缩包在本机与云端的 SHA-256 一致。
- **公网旧库比对**。切换后 `/tk`、介绍、店铺、健康、违规和各页资源可用。切换前后 C、D 店快照逐店哈希及健康开关一致。本机证据 `reports/ops-1215-r5/baseline.json`、`updated.json`。
- **本机 E 店首绑**。北京时间 13:51:05，独立 Chrome 加载 ZIP 解压版，经个人中心和模拟 E 店确认，首绑、同步开始和完成均各一次。星轨网页单独登录，按店筛选得到 204 分、30 天内 3 条、未回复 1 条。刷新后时间和记录 ID 一致。旧 C、D 店校验值不变。首轮在个人中心等待超时，尚未绑定，修正隔离测试对验收地址及设备请求的放行后通过。临时会话和配置已清理。见 `plugin/cloud-check-dmak3z/result.json`、`E-shop.png` 及 `peer2.json`。
- **另一台电脑的比特窗口**。用户在模拟 F 店完成操作。截图显示 R5 扣分违规页有四店，F 为当前店铺，泰国、205 分、4 条违规，四店共 10 条违规。广州回读从三店增至四店，F 的违规采集时间为 13:59:48，C、D、E 的校验值不变。忽略前比特端尚未核对网页，下表首行取自本机读取的广州汇总。插件的「待处理/可申诉」显示 `—`，不据此计算网页临期数。

以下时间均为北京时间，证据路径相对 `reports/ops-1215-r5/`。3 天内到期是 30 天内到期的子集。

| 时间与回读文件 | 绑定店铺 | 忽略店铺 | 30 天内申诉 | 其中 3 天内 | 未回复差评 |
| --- | ---: | --- | ---: | ---: | ---: |
| 14:01:06 · `peer5.json` | 4 | 无 | 10 | 3 | 4 |
| 14:02:33 · `peer7.json` | 4 | 仅 F | 6 | 1 | 3 |
| 14:03:53 · `peer8.json` | 4 | 无 | 10 | 3 | 4 |

比特端忽略 F 后，本机在独立 Chrome 加载同一解压版。插件和网页读回相同的四店，F 仍绑定。打开 F 的健康详情可见旧违规和差评，同记录 ID 的其他店铺内容未混入。在插件「差评管理」按已忽略筛选，单选 F 移除忽略，服务确认一次。刷新网页后四店的快照、时间和记录 ID 不变，独立回读的四店校验值也与忽略前一致。见 `plugin/restore-check-uy4Zlm/` 中 `result.json`、`F-ignored-history.png` 与 `F-restored.png`。此次验证星轨的统计范围，极光网页规则仍待核。

**比特端恢复后复核**。用户截图显示已忽略筛选中仍有 F，账号栏和差评区同时显示 `signal timed out`。14:07:56 再次从广州回读 `peer9.json`，四店均未忽略，与 `peer5.json` 的四店校验值一致。用户随后确认刷新后 F 出现，网页为 4 店、10／3／4。仅凭截图无法判断当时哪个环节超时。恢复后的确认与忽略前的网页核对分开记录。

<a id="ops-r5-timeout"></a>

### 双机联测后修正 · 已绑定店铺请求超时

仅改开发源码的共享列表提示。R5 专用 ZIP、广州服务与数据库未随提示修正再次更新。插件访问运营中心时单次请求限时仍为 20 秒。接收不到写入确认时先刷新核对，不自动重发。账号变更、登录失效、冲突处理、已确认保存但回读失败的提示均沿用原路径。

- **复现**。本机两个独立 Chrome 的模拟店 A、B 在另一端恢复 A 后，给差评管理的下一次汇总读取注入一次浏览器超时。失败时已忽略列表仍保留 A 和勾选，原界面显示两条红字。取消选择、切换未忽略后刷新，两店已可见，账号区仍残留一条。见 `reports/operations-phase1-9909PB/result.json`。这个测试说明界面为何保留旧数据，无法确定比特端网络超时的原因。
- **修正后**。在同一情景下，1280×720 浅色页面只在店铺列表显示一条中文提示，刷新成功后两店可见、零条残留。无额外写入或同步，原双 Chrome 验收继续通过。见 `reports/operations-phase1-99DXNM/` 下的 `result.json`、`timeout.png`、`refreshed.png`。
- **回归**。`npm test` 984 项通过、无跳过。新增[两条用例](../tests/operations-health.test.mjs)覆盖旧列表、忽略状态写入回执丢失、确认保存后刷新失败。`node tests/operations-health-ui-smoke.mjs --source` 复验深浅色和标准／紧凑密度，覆盖 1440、1366、1024、768、390、320 像素、9 份导出及忽略恢复，外部请求为零。提示修正版尚未在另一台比特窗口复测。

<a id="ops-86-93"></a>

## 2026-12-15 · 运营中心专项 86～93

[官网及原包依据](operations-same-account-handoff.md#ops-86-93) · [95 项执行进度](operations-phase1-progress.md)。0.2.118 开发源码，模拟店、隔离 Chrome、本地服务和临时数据库。报告路径相对仓库，仅保存在本机。

| 范围 | 操作与预期 | 实际与证据 |
| --- | --- | --- |
| 86、38 | 空账号登录、查看介绍、切换本人空列表、刷新和开启统计。演示不能写入，账号取得绑定后清除演示。 | 错误登录清空密码。弹窗有演示标识，查看演示未产生 POST，未改绑定或开关。开启失败后刷新重试，取得绑定后显示本人店。见 `reports/operations-web-ui/first-run-guide.png`。 |
| 87、90、92 | 分开绑定、在用、已同步、有健康数据。检查忽略、关店、零分、缺值、失败后重试。 | 25 站点中 24 家有同步及健康数据，23 家纳入待办覆盖。忽略不减绑定，未知显示横线。失败保留原值和时间，退出失败可重试。见[统计测试](../tests/operations-web-metrics.test.mjs)和 `home-light.png`。 |
| 88、70～72 | 点击两档申诉、低分和近 7 天入口，区分待处理、过期、不可申诉与未知代码。 | 演示 42 条中 15 条待处理，30 天内 12 条含 3 天内 4 条。双端联测对应为 3 条和 2 条，按截止升序。0 分保留，90 分不计入偏低，未知代码 0 不推断。见[筛选测试](../tests/operations-web-filters.test.mjs)。 |
| 89、65、75 | 未回复应先选店，再开详情、评价、未回复差评。逐层 Esc 返回、前后切店，保留旧明细。 | 演示 18 条涉及 6 店，筛一店后浏览器后退恢复 6 店。模拟店 31 天前未回复的记录不进入待办，全部评价仍能查看。见 `review-detail.png`。 |
| 91、93、50 | 直达子页、带筛选刷新、店名菜单、组合筛选、翻页、同号记录和建议弹窗。 | 20＋5 家分页正确，跨站同卖家号、同违规号未串店。建议保留加粗及列表，未加载图片或脚本。商家标签打开和全部关闭后均可刷新查看。见 `violation-detail.png` 及[双端验收](../operations-service/acceptance.mjs)。 |

`npm test` 通过 982 项，失败和跳过均为 0，见 `reports/check-ops-86-93/offline.txt`。同目录隔离副本 `npm run build` 通过。`node operations-service/acceptance.mjs` 同机两个独立 Chrome 配置通过 36 项检查，见 `reports/operations-phase1-EhjK3I/result.json`。

`node tests/operations-web-ui-smoke.mjs` 通过 7 组流程、83 次布局检查，15 张截图与 `result.json` 在 `reports/operations-web-ui/`。四个主页面覆盖 1440、1024、768、390、320 像素，浅色、深色及标准、紧凑密度，另验介绍及弹窗。保留表格内横向滚动，未见整页或弹窗越界。沿用第三批 7 组回归命令，构建路径换为 `reports/check-ops-86-93/dist`。共享健康、本店健康、工作区、63 组响应式布局、个人中心、外观和原生工具均通过。

额外复跑 `BNkOhY` 在验收服务重启阶段等待，结束该轮两个临时浏览器后才生成报告，不计为独立通过。全新目录 `EhjK3I` 无需干预通过。验收脚本为本地浏览器等待设置超时，并在模拟服务停止接收请求后关闭剩余连接。此处理仅用于本机测试，未修改实际服务的重启逻辑。调整后独立复跑 36 项通过，服务重启后核对店铺、快照和开关一致，见 `reports/operations-phase1-FzE0WN/result.json`。

同机模拟只证明星轨行为。第 90、92 项、原版待办精确时间边界、CSV 字段及范围、普通差评率和留存规则待核。未做新版双实体机联测、真店访问、TUN、发布或试用机部署。

<a id="ops-45-52"></a>

## 2026-12-15 · 运营中心专项 45～52

[原包依据与适配说明](operations-same-account-handoff.md#ops-45-52) · [95 项执行进度](operations-phase1-progress.md)。0.2.118 开发源码。仅用模拟商家响应、隔离 Chrome 配置、本地回环服务与临时数据库。下列证据路径相对仓库，测试报告保留在本机。

| 范围 | 操作与预期 | 实际结果和证据 |
| --- | --- | --- |
| 45、46 | 先忽略一家，另一端混选两家。数量与请求范围应一致，全部已忽略时才可恢复。 | 两端提交的键均为对应两店，成功回读显示 2 家，取消或完成后恢复排序，旧快照未变。失效键、重复提交和筛选外勾选另有覆盖。见[双端验收](../operations-service/acceptance.mjs)和[交互用例](../tests/operations-health.test.mjs)。 |
| 47～49 | 核对零分、未知、筛空、地区、关店、搜索和门槛。对照列表与详情的相对时间和悬停标题。 | 最多组满宽，模拟数量 3、2、1、1、2 对应 100、67、33、33、67。筛空五条为 0。80／180 边界、地区名称、未知代码、秒与毫秒、整分至整年和本地时分通过。见[模型用例](../tests/shop-health.test.mjs)和 `reports/operations-health-ui/violations-light.png`、`violations-dark.png`。 |
| 50 | 检查本店与共享记录、长文、无建议、清理后为空、键盘关闭、退出与焦点。 | 正文可滚动，段落、列表、加粗及有效 HTTPS 链接保留。无建议时不显示按钮。Esc 和关闭按钮均回到触发项，退出账号移除弹窗。未加载内嵌脚本或外部资源。见 `reports/operations-health-ui/suggestion-{light,dark}-{320,1366}.png`。 |
| 51 | 先置顶、再切换排序，分别在勾选、筛选、搜索未防抖完成和已选失效时导出。 | 实际下载共享 9 份、本店 2 份 XLSX。按行核对汇总与明细两张表，长 ID、建议原文及时间保留，失效选择不能扩大范围。见[多店](../tests/operations-health-ui-smoke.mjs)和[当前店](../tests/tk-health-ui-smoke.mjs)。 |
| 52 | 组合主请求中断、可选失败、限流、身份变化、并发与人工验证。 | 主请求 500 后未发可选请求，四段旧数据和观测时间保留。健康分 429 时仅更新已读全的违规，其余三段沿用前次内容并标失败。评价翻页失败不上传半批，限流和验证没有自动重试。见[异常](../tests/shop-health-errors.test.mjs)、[缓存](../tests/shop-health-cache.test.mjs)与[同步](../tests/operations-sync.test.mjs)。 |

隔离目录 `reports/check-ops-45-52/` 的 `npm run build` 通过。仓库 `npm test` 通过 966 项，失败和跳过均为 0，见该目录 `offline.txt`。其中 6 个相关测试文件共 70 项。`node operations-service/acceptance.mjs` 同机双 Chrome 33 项通过，见 `reports/operations-phase1-oAyDrA/result.json`。

7 组浏览器回归沿用第二批命令，构建目录换为 `reports/check-ops-45-52/dist`。健康页覆盖浅色、深色、标准和紧凑，宽度 320、390、768、1024、1366、1440 像素。工作区另验 63 组布局。原生商品工具并行首轮等待「已选 0 件」超时，保持原脚本和断言单独复跑通过。

同机两份配置只证明模拟端间行为。新版配套更新、实体双机、实际账号字段和极光私服留存仍待验。

<a id="ops-39-44"></a>

## 2026-12-15 · 运营中心专项 39～44、55、56

[原包依据与适配说明](operations-same-account-handoff.md#ops-39-44) · [95 项执行进度](operations-phase1-progress.md)。环境为本机 0.2.118 开发源码、独立 Chrome 配置、回环服务、临时数据库与模拟商家响应。时间边界使用可控时钟。

| 范围 | 实测结果 | 本机证据或脚本 |
| --- | --- | --- |
| 39、55　打开健康页 | 两页进入及刷新共享列表不请求本店健康接口，当前店置顶按账号和页面隔离。未登录时可主动读取。测试包含切换来源、未绑定取消和旧请求迟到。 | `reports/operations-health-ui/result.json`、[健康页用例](../tests/operations-health.test.mjs) |
| 40、56　计时和触发 | 自动检查未到期不请求同步，切回标签不重新查询卖家。授权、实际店铺和地区分别计时，重新登录沿用本账号间隔。模拟时钟到期后可再次同步。旧 R4 计时与两份授权往返均通过。 | [同步边界](../tests/operations-sync.test.mjs)、[服务端联调](../tests/operations-binding.test.mjs) |
| 41　定时检查 | 关闭商家标签，用实际 Chrome 闹钟触发扩展后台，模拟接口完成身份核验和四类读取。缺少身份、授权变化、读取中切店和最后复核失效时均无快照写入。 | [双浏览器验收](../operations-service/acceptance.mjs)、[同步边界](../tests/operations-sync.test.mjs) |
| 42、43　缓存 | 成功违规列表及健康分独立计时 30 秒。验证并发、分页失败、失效来源、限流与账号隔离。评价和差评率重读。开关正负状态分别测试 6 小时边界，刷新失败不延长缓存，过期与手动各重新检查一次。 | [数据读取](../tests/shop-health-cache.test.mjs)、[同步边界](../tests/operations-sync.test.mjs) |
| 44　手动同步 | 两店首次绑定后分别显示 1 条、2 条。另核实 0 条、部分失败、未保存和回执后的列表刷新失败。差评失败时保留上次完整记录，显示本次已读全的违规条数。 | `reports/operations-phase1-kPHvIu/result.json`、[健康页用例](../tests/operations-health.test.mjs) |

隔离目录 `reports/check-ops-39-44/` 执行 `npm run build` 通过。仓库 `npm test` 通过 951 项，0 跳过，结果见该目录 `offline.txt`。同机两个独立 Chrome 配置的 `node operations-service/acceptance.mjs` 通过 29 项，含退出隔离、重启回读和 35～38 回归。

7 组浏览器回归通过。健康页运行 `operations-health-ui-smoke.mjs --source` 和 `tk-health-ui-smoke.mjs --source`，含三店、深浅色、标准与紧凑、320～1440 像素六档宽度及共享 6 份和本店 2 份 XLSX。源码运行 `parity-workspaces-smoke.mjs`、`workspace-responsive-smoke.mjs`，后者核对 63 组布局。以隔离构建目录作为参数运行 `operations-dashboard-ui-smoke.mjs`、`ui-appearance-smoke.mjs`、`page-tools-integration-smoke.mjs`。

新版配套双实体机和实际会话仍待复验。原 R4 双机结论按原日期保留。

<a id="ops-35-38"></a>

## 2026-12-15 · 运营中心专项对照表 35～38

验收对象为 R4 之后的源码。[依据与待核项](operations-same-account-handoff.md#ops-35-38)按运营中心专项编号记录。构建只使用本机 `reports/check-ops-35-38/dist`，未替换安装目录。网页使用临时数据库与本机回环地址。全部为模拟数据。

| 场景 | 预期及结果 | 本机证据（在 reports 下） |
| --- | --- | --- |
| 35 · 固定站点、通用版与新标签 | 预填地址只读且可直接开网页。无地址先到个人中心，已有地址直达 `/tk`，保留商家工作区、旧深链和网页登录边界。通过。 | `operations-dashboard-ui/`、`operations-phase1-VLw70l/result.json`、[嵌入面板回归](../tests/page-tools-integration-smoke.mjs) |
| 36 · 个人中心 | 直接登录、账号与地址显示、退出确认、Esc 取消、退出后账号回填与空密码通过。登录、已登录和退出确认均测试深浅色，检查 1440、1366、768、390、320 像素宽度。 | `operations-dashboard-ui/account-{login,logout}-{light,dark}.png` 及 `account-{light,dark}.png` |
| 37 · 网站向插件登录交接 | 真实加载本地扩展。普通网页登录不接回。插件主动发起的网页登录仅交接一次，已有网页会话等待用户确认。退出插件后刷新旧页不再提供交接，重新发起可用。退出网页不影响已登录插件。并发重放、非当前页面、缺少授权和已有账号拒收均通过。 | `operations-phase1-VLw70l/result.json`、[服务端测试](../tests/operations-handoff.test.mjs)、[插件测试](../tests/operations-website-login.test.mjs) |
| 38 · 健康统计 | 两个健康页只有在明确关闭时展示引导，刷新失败、账号过期和手动查看本店均已覆盖。网页验证浅色标准、深色紧凑和 1440、768、390、320 像素四档宽度。切换外观不写开关，点击开启只写一次，不改变店铺或历史记录。通过。 | `operations-dashboard-ui/health-enable-{light,dark}.png`、`operations-phase1-VLw70l/website-enable-{light,dark}.png`、[健康页测试](../tests/operations-health.test.mjs) |

全量离线 `node --test "tests/*.test.mjs"` 通过 930 项，0 跳过，记录在 `reports/check-ops-35-38/offline.txt`。运行 `node operations-service/acceptance.mjs`，同机两个独立 Chrome 配置通过 25 项检查，覆盖逐店确认、自动同步与去重、忽略与恢复、会话隔离和数据库重启。模拟时钟会快进以验证同步间隔。

另跑 `tests/operations-dashboard-ui-smoke.mjs`、`tests/operations-health-ui-smoke.mjs --source`、`tests/ui-appearance-smoke.mjs` 与 `tests/page-tools-integration-smoke.mjs`，均通过。除带 `--source` 的用例外，均传入上述隔离构建路径。健康页保留 3 店双主题、两种密度和 6 份 XLSX 校验。未操作真实店铺、用户浏览器、广州主机或正式包，配套版本跨实体电脑复验待安排。

<a id="health-p01"></a>

## 2026-12-14 · 运营中心一期 P0 / P1

R3 后开发源码在 `reports/ops-1214-p01-verified/build` 隔离构建。使用带模拟商家数据的 Chrome 验收原有“店铺管理”内两个健康页。沿用星轨主题、密度、键盘焦点、主从列表和已有导出入口。桌面留图 1440 × 900，另查宽度 1366、1024、768、390、320。两种明暗主题均检查标准和紧凑密度，未发现横向溢出。

| 页面与数据 | 操作与预期 | 实际结果 | 浅色 | 深色 |
| --- | --- | --- | --- | --- |
| 扣分违规，正常、未知、关店各 1 家 | 选“正常”仅排除关店。选“关店”仅展示该店。提高健康分门槛应只缩小列表 | 顶部 3 家、关店 1 家。正常筛选 2 家，未知有标识。健康分大于 180 时列表剩 1 家，分布仍为 3 家。申诉标签、代码 91 和无状态分别回读 | [扣分违规](ui-v2/operations/p0-p1/violations-light.png) | [扣分违规](ui-v2/operations/p0-p1/violations-dark.png) |
| 差评管理，3 家店，含旧快照 | 依次筛选店名、差评数量、回复状态，切换排序。缺普通差评率时保留缺失，商责差评率单独显示 | 搜索后全局仍 3 条，按未回复筛选后分布从 6 条变为 2 条。单店商品问题 3 / 4 为 75%，服务问题沿用接口 0.60%。旧中好评计数为 —。同步时间与最近差评时间区分展示 | [差评管理](ui-v2/operations/p0-p1/reviews-light.png) | [差评管理](ui-v2/operations/p0-p1/reviews-dark.png) |

### 隔离构建回归

- [三店多店页](../tests/operations-health-ui-smoke.mjs)和[当前店](../tests/tk-health-ui-smoke.mjs)通过。多店下载 6 份 XLSX，对照每份汇总和明细。当前店另验违规及差评导出。已选项消失后禁止扩大导出范围，输入搜索词后立即导出按当前搜索生效。已知正常的当前店关店数为 0，无状态时为 —。切店丢弃旧回执。
- [五店看板](../tests/operations-dashboard-ui-smoke.mjs)复验登录、空状态、首次确认与取消、汇总、两类待办和单条详情。原 R2 截图单独保留。报告分别见上述构建目录下的 `reports/operations-health-ui/result.json` 和 `reports/operations-dashboard-ui/result.json`。
- `ui-appearance-smoke`、`workspace-responsive-smoke`、`page-tools-integration-smoke`、`platform-drawer-smoke` 和 `browser-smoke` 通过。复查 63 种布局、19 页菜单及 11 种尺寸、商家抽屉另开运营中心、妙手任务详情关闭及多鸿面板。关闭详情后保留 2/3 待核验进度和原勾选，未触发任务写入。
- [共享服务验收与私服缺项](operations-same-account-handoff.md#health-p01)另列。未在真店或两台实体机上验证，也未部署到原 Windows 主机。

<a id="task-drawer-r3"></a>

## 2026-12-14 · 妙手内嵌任务详情关闭

在独立 Chrome 配置加载插件，使用[嵌入面板测试](../tests/platform-drawer-smoke.mjs)的模拟妙手页面和 2/3 核验中任务。R2 点击详情按钮中心时，外层按钮收到点击，工作台框架随之卸载。R3 在已绑定的妙手面板同步当前工作台弹窗的开关状态。复验时保留外层页面、浮层和扩展框架，用鼠标坐标点击，避免脚本直接触发按钮而漏掉遮挡。

| 场景 | 预期和实测 |
| --- | --- |
| 2560 × 1305 浅色标准、390 × 844 深色紧凑 | 点击「×」仅关详情，重开后按 Esc 也可返回。工作台和勾选保留，仍显示 2/3，没有提交或停止任务请求。关闭后外层按钮可用 |
| 桌面外侧遮罩、延迟读取 | 点击工作台外侧不会销毁有弹窗的工作台。读取详情中途关闭，迟到的记录不重新弹窗 |

R3 本机截图位于 `reports/ops-1214-r3/build/reports/task-drawer-desktop.png`、`task-drawer-narrow.png`。仅验证交互，原批次是否入箱仍按[进度 04](project-progress.md)核实。

<a id="ops-r2"></a>

## 2026-12-14 · 运营中心联测 R2

基线为工作台 `0299a01` 和保留的同账号接入代码。以下图片由本机 Chrome 使用模拟店铺生成。新版沿用模板 C，电脑端 1440 × 900 留图，另查 1366、768、390、320 宽度。独立服务网页和插件分别登录，截图取自插件。

| 场景 | 验收点 | 浅色 | 深色 |
|---|---|---|---|
| 插件登录 | 地址、账号、密码及首次使用步骤，切换外观保留输入 | [登录](ui-v2/operations/login-light.png) | [登录](ui-v2/operations/login-dark.png) |
| 尚未绑定 | 指明到商家后台开启统计和同步的路径 | [空状态](ui-v2/operations/empty-light.png) | [空状态](ui-v2/operations/empty-dark.png) |
| 首次绑定 | 账号、店名、店铺 ID 和站点，Esc 取消不写入 | [确认](ui-v2/operations/binding-light.png) | [确认](ui-v2/operations/binding-dark.png) |
| 多店看板 | 5 家已绑定，4 家有数据。未同步显示 —，健康分为 0 的店铺保留 0。单项失败显示上次时间 | [看板](ui-v2/operations/dashboard-light.png) | [看板](ui-v2/operations/dashboard-dark.png) |
| 临期申诉 | 多店同记录 ID，按店铺和记录同时定位 | [违规详情](ui-v2/operations/appeal-light.png) | [违规详情](ui-v2/operations/appeal-dark.png) |
| 单店明细 | 筛选 MX 后选店，切到差评并返回，保留筛选和原店位置 | [差评详情](ui-v2/operations/reviews-light.png) | [差评详情](ui-v2/operations/reviews-dark.png) |
| 扣分违规 | 已绑定店铺与当前店切换，健康分、筛选、勾选、忽略及恢复 | [多店违规](ui-v2/operations/health-violations-light.png) | [多店违规](ui-v2/operations/health-violations-dark.png) |
| 差评管理 | 有未回复的店铺、已读 1～2 星、按已选或筛选结果导出 | [多店差评](ui-v2/operations/health-reviews-light.png) | [多店差评](ui-v2/operations/health-reviews-dark.png) |

### 复验范围

- [看板模拟](../tests/operations-dashboard-ui-smoke.mjs)在隔离来源验证 6 个页面状态、两种主题、5 组宽度、筛选范围与待办数量。商家页面和账号使用模拟响应。
- [多店健康页](../tests/operations-health-ui-smoke.mjs)在三家模拟店中设置相同记录 ID、两站点相同卖家 ID，解析 5 份实际下载的 Excel。包含刚输入搜索词就导出、勾选后切换数据来源、刷新丢失已选店铺、混合忽略状态、退出后旧请求才返回。另用[当前店测试](../tests/tk-health-ui-smoke.mjs)复核单店和双表导出。
- [本机双浏览器联测](../operations-service/acceptance.mjs)使用本机回环、隔离配置和模拟数据库，17 项通过。含网页和插件登录隔离、忽略后跨页恢复、配置开关重开回读及服务重启。另用安装后的扩展核实表格标准 64 px、紧凑 54 px，切换外观时表单保留。
- 原有工作台配置、导航、页面工具集成和商品机会模拟通过。未部署第二台电脑，未连实际商家，未执行 TUN 或正式发布操作。[待验 01、02、07、08、29](project-progress.md)保留。

<a id="step-8-usability"></a>

## 2026-12-13 · 第 8 步第二轮易用性复验

开发分支 `codex/operations-v0.2.116`，基线 `3a5e6df`。独立体验包继续使用 0.2.118，扩展卡片名称为「星轨 · 工作台 UI 体验」，版本说明带提交号。以下截图来自隔离浏览器的模拟页面。测试不使用真实浏览器配置、真实商家数据或付费 AI。

### 先试这四个操作

1. 打开「商品折扣」，确认全店范围。勾选两件后筛掉一件，检查右下角与确认页都提示隐藏的 1 件。核对店铺、起止时间、折扣和限购，点击取消。
2. 在 TK「商品管理」重复两件选一件可见的场景。核对导出范围为 2 件，批量下架只包含 1 件，批量删除要求先核对勾选。无需提交。
3. 在「商品机会」搜索，打开选品弹窗，跨页选两件。查看本页、其他页和筛选外的数量。确定仅保存选择，返回列表可核对提报范围。改过筛选条件时先搜索，再导出或批量采集。
4. 在妙手「商品管理」查看三个来源。空箱可新建采集，已有商品可直接改品，待上架仍可再次改品。入箱 2/3 时先看是否还有核验中的商品。

### 模拟结果与截图

| 操作 | 复验结果 | 浅色 | 深色 |
| --- | --- | --- | --- |
| 13 商品折扣 | 首屏可见店铺时间、88 天、折数与范围。113 件可参与，1 件已排除。每页仍为 1000 件，行高 84 | [首屏](ui-v2/usability/discount-main-light.png) | [首屏](ui-v2/usability/discount-main-dark.png) |
| 限购与高级设置 | 每个 SKU 总限购、每人每个商品限购分开。未保存的分组值不改变预计活动数 | [展开](ui-v2/usability/discount-expanded-light.png) | [展开](ui-v2/usability/discount-expanded-dark.png) |
| 创建确认 | 113 件按已保存的 1000 件一组，预计 1 个活动。看不到秒杀场次或自动续。取消未创建 | [确认](ui-v2/usability/discount-confirm-light.png) | [确认](ui-v2/usability/discount-confirm-dark.png) |
| 批量设置 SKU | 20 项一页，跨页全选 226 个。只设置折扣和限购，保留单独设置 | [批量](ui-v2/usability/discount-bulk-light.png) | [批量](ui-v2/usability/discount-bulk-dark.png) |
| 任务进度 | 关闭、重新打开或切换外观均未再次提交。回执不明显示待核对，核对后仍不计成功。无权限时标题与明细都显示失败 | [进度](ui-v2/usability/discount-progress-light.png) | [进度](ui-v2/usability/discount-progress-dark.png) |
| 10 TK 商品管理 | 64 件模拟商品。筛选保留勾选，导出包含隐藏 ID，批量下架按交集，删除遇到隐藏勾选时拦截 | [范围](ui-v2/usability/tk-products-selection-light.png) | [范围](ui-v2/usability/tk-products-selection-dark.png) |
| 11 商品机会 | 58 件分两页，勾选跨页保留。全部所选 ID 缺失时提示先重新加载 | [选品](ui-v2/usability/tk-opportunities-picker-light.png) | [选品](ui-v2/usability/tk-opportunities-picker-dark.png) |
| 04 妙手商品管理 | 2/3 核验中与任务已关闭有缺口分别显示。修复无阶段文字时打开详情读取空值报错，另验空箱、待核对、待认领和 3/3 完成 | [入箱](ui-v2/usability/workbench-goods-light.png) | [入箱](ui-v2/usability/workbench-goods-dark.png) |
| 09 采集管理 | 无匹配与没有记录分开提示。翻页或重新搜索清空勾选。未选同步所有匹配页 | [列表](ui-v2/usability/tk-collection-light.png) | [列表](ui-v2/usability/tk-collection-dark.png) |
| 14 AI 标题 | 生成预览和修改标题指向不同核对位置。清除可清条目时保留未决任务 | [标题](ui-v2/usability/ai-titles-light.png) | [标题](ui-v2/usability/ai-titles-dark.png) |
| 14、15 图片工作室 | 当前页含无法换图的断连任务时只说明一次。结果未明保留服务商核对提示 | [历史](ui-v2/usability/ai-studio-light.png) | [历史](ui-v2/usability/ai-studio-dark.png) |

商品折扣[隐藏勾选](ui-v2/usability/discount-selected-light.png)场景实际核对模拟创建请求中的两个商品 ID。两件商品各两个 SKU，折扣分别为 30%／20% 和 25%／20%。单独设置总限购 3，商品级客户限购 7。[回执超时](ui-v2/usability/discount-pending-dark.png)仅提交一次。模拟后台在重读时返回同一待核对活动，核对按钮在任务与页面均可达。

### 测试范围

本轮隔离构建分批复验 27 个浏览器脚本，均通过。未执行全套浏览器测试。下面按脚本名列出复验范围。除 `promotion-layout-diagnostic` 需要 `--assert`，其余均用 `node tests/脚本名.mjs` 在隔离构建目录运行。不要在正式插件目录构建或加载真实商家会话。

| 范围 | 脚本 |
| --- | --- |
| 促销与弹窗 | `flash-ui-smoke`、`tk-promotions-ui-smoke`、`promotion-narrow-filters-smoke`、`flash-config-smoke`、`promotion-progress-smoke`、`promotion-filter-controls-smoke`、`flash-sale-end-smoke`、`promotion-layout-diagnostic`、`promotion-loading-smoke`、`app-dialog-gallery-smoke` |
| 集成、商品与商机 | `page-integration-smoke`、`core-data-performance-smoke`、`tk-products-ui-smoke`、`tk-opportunities-ui-smoke`、`tk-secondary-ui-smoke` |
| 妙手和 AI | `workbench-product-management-smoke`、`workbench-settings-ui-smoke`、`workbench-task-history-smoke`、`workbench-publish-preview-smoke`、`title-workspace-smoke`、`title-app-integration-smoke`、`studio-workspace-layout-smoke`、`product-image-replacement-app-smoke`、`ai-history-race-smoke` |
| 其他界面 | `ui-appearance-smoke`、`tk-health-ui-smoke`、`duohong-ui-smoke` |

- `npm test` 载入参考源码，898 项通过，失败和跳过均为 0。保留旧标题缓存与原版函数逐字段对照。标题行仅隐藏与待核对冲突的重试提示。
- [促销联合检查](../tests/flash-ui-smoke.mjs)使用 1536×960、1366×768、1280×800、1024×768、768×880、390×844、320×640，覆盖双主题和两档密度，页面和弹层合计 85 组布局检查、27 张截图。另验配置保存、窄屏筛选、加载、进度、排除与恢复、停止、972 件布局与原生页面集成。
- [TK 商品](../tests/tk-products-ui-smoke.mjs)检查 20 个曝光条件、23 项指标，表格保留桌面 80 和触控 168 行高。[大数据回归](../tests/core-data-performance-smoke.mjs)使用 1000、5000、10000 件。[商品机会](../tests/tk-opportunities-ui-smoke.mjs)列表含 28 组布局，选品弹窗复验桌面与 390、320 窄屏。
- [妙手](../tests/workbench-product-management-smoke.mjs)、[采集与工具](../tests/tk-secondary-ui-smoke.mjs)、[标题](../tests/title-workspace-smoke.mjs)、[工作室](../tests/studio-workspace-layout-smoke.mjs)各用原场景及补充样本检查。任务关闭与回执不明分别验，恢复旧任务不得重复提交。

**保留的边界**　商机修改条件后未搜索即导出，页数可能仍取上次结果。选品弹窗中已选商品全部缺失时，确认空选择会恢复全店，提报执行时的失效保护另行保留。清理无流量按全体已读商品匹配，缺失曝光按 0 计算。本轮把这些影响写到操作前，保留业务判断。正式包、更新助手及运营中心联机验收均未纳入。业务待验继续看[项目总表](project-progress.md)。

<a id="flash-v2"></a>

## 2026-12-13 · 12 秒杀管理双主题独立验收

以开发分支的 `d25c618` 为基线，复用星轨 UI 规范 V1 的模板 B、外观变量、原生表单和弹窗。秒杀使用独立样式，商品折扣沿用原样式。下面是隔离构建的浏览器截图，店铺、商品与回执均为模拟数据。未访问真店，未发布。

| 操作 | 预期及模拟结果 | 浅色 | 深色 |
| --- | --- | --- | --- |
| 打开秒杀管理 | 商品列表与活动设置同屏。未勾选时全店可参与 113 件，另有 1 件已排除 | [主页面](ui-v2/flash/main-light.png) | [主页面](ui-v2/flash/main-dark.png) |
| 展开限购和高级设置 | 可修改限购并单独保存分组。调整折扣时同步换算，17.5% OFF 显示 8.25 折 | [展开](ui-v2/flash/expanded-light.png) | [展开](ui-v2/flash/expanded-dark.png) |
| 查看创建确认，再取消 | 113 件按 70 件一组拆为 70 和 43，6 场预计 12 个活动。取消没有创建请求 | [确认](ui-v2/flash/confirm-light.png) | [确认](ui-v2/flash/confirm-dark.png) |
| 单独设置 SKU | 保留价格模式、数值、限购和预览。确认提交后按 SKU 核对模拟请求 | [SKU](ui-v2/flash/sku-light.png) | [SKU](ui-v2/flash/sku-dark.png) |
| 查看排期 | 可查看覆盖时间、续期及提醒设置，时间标注与原规则一致 | [排期](ui-v2/flash/schedule-light.png) | [排期](ui-v2/flash/schedule-dark.png) |
| 关闭后重新查看创建进度 | 请求进行时可重开进度，任务继续且不重复提交。完成与回执不明分别显示 | [进度](ui-v2/flash/progress-light.png) | [进度](ui-v2/flash/progress-dark.png) |

跨页选两件，筛选隐藏其中一件后仍能看到[隐藏提示](ui-v2/flash/selected-hidden-dark.png)，提交 ID 与原勾选集合一致。模拟回读核对两项价格 75.00 和 96.00、单独总限购 3、客户限购 7。[成功](ui-v2/flash/success-light.png)与[回执超时](ui-v2/flash/pending-dark.png)分开验证。超时只提交一次，保留待核对记录。

### 复验方法

本轮构建通过。配置本地原版参考目录后，`npm test` 共 898 项通过，0 失败，0 跳过。以下 12 个相关浏览器脚本全部通过。未运行完整浏览器套件。

- 在独立目录构建后运行 [flash-ui-smoke](../tests/flash-ui-smoke.mjs)。浅色和深色、标准和紧凑密度，窗口为 1536×960、1366×768、1280×800、1024×768、768×880、390×844 和 320×640。页面与弹层共检查 45 次，保存 15 张图。
- 同时复验 [配置](../tests/flash-config-smoke.mjs)、[窄屏](../tests/promotion-narrow-filters-smoke.mjs)、[加载](../tests/promotion-loading-smoke.mjs)、[筛选](../tests/promotion-filter-controls-smoke.mjs)、[两种促销](../tests/tk-promotions-ui-smoke.mjs)、[进度](../tests/promotion-progress-smoke.mjs)、[结束活动](../tests/flash-sale-end-smoke.mjs)、[弹窗](../tests/app-dialog-gallery-smoke.mjs)和 [972 件布局](../tests/promotion-layout-diagnostic.mjs)（启动参数 `--assert`）。
- [整页联测](../tests/page-integration-smoke.mjs)在模拟商家后台中加载扩展。修复嵌入面板外层关闭按钮遮挡抽屉关闭按钮、1440 像素宽窗口截断操作列的问题。实际点击关闭并重载后，待核对记录仍在。泰国本地及跨境模拟店检查泰铢符号、SKU 与权限回执，另核对 1000 件虚拟列表首尾、部分读取及冲突恢复。[外观联测](../tests/ui-appearance-smoke.mjs)复验跟随系统和密度切换。
- 手工体验请使用独立测试配置，载入整包里的 `dist`，只看界面时在创建确认页取消。真实活动 ID、价格、冲突、自动续期及结束后的平台状态继续按[总表第 12 项](project-progress.md)验收。

## 先确定范围

- [ ] 写明模块、入口、版本、原版依据、共用组件及模板 A / B / C / D。对照入口、默认值、条件、筛选、分页、导出和动作，列出必须保留的能力。
- [ ] 记录独立工作台、网页面板、原生工具、侧栏或运营中心网页中实际涉及的环境。用隔离配置与模拟数据。脱敏店铺、订单、账号、密钥、路径和日志。
- [ ] 每个受影响的界面都核对浅色、深色。涉及公共样式的变更再覆盖两种密度、跟随系统、同页多控件和跨容器场景。没有覆盖的项标记待验并说明原因。

## 画面与输入

| 编号 | 操作 | 通过条件 |
| --- | --- | --- |
| V01 | 首次打开，依次选深色、浅色、跟随系统，改变系统偏好并重开 | 首次浅色，设置页与侧栏一致。手动模式不随系统改变，跟随模式能响应且重开仍是跟随 |
| V02 | 勾选 2 件，打开表单填写 12，在未提交时切换主题和密度 | 选择、输入、焦点、任务与滚动锚点有效。无新增业务请求、保存商品或 AI 调用。宿主页面不变色 |
| V03 | 检查面板、抽屉、表头、禁用态、占位文字、下拉框、提示和图标 | 两个主题下文字与背景可辨，状态另有文字或图标。没有遗漏的浅底、暗字或被遮住的操作 |
| V04 | 对照 1280 × 800 稿，在 1366 × 768 和较宽桌面窗口检查标准、紧凑 | 标题、筛选栏、表格同边对齐，主操作明确。切换密度后表头与行列不漂移，数字和完整 ID 可读 |
| V05 | 在 1024、768、390、320 CSS px 及实际窄面板、短高度窗口打开长表单、长商品名和连续无空格错误 | 文档宽度不超可用宽度，表格可在自身区域横滚到末列并操作。弹窗有可达的关闭、主操作和错误信息，内容未被裁切 |
| V06 | 用键盘打开详情及上层确认框，逐次按 Esc，再用鼠标关闭 | 每次关闭一层，焦点回到触发控件。未保存修改有保护，关闭详情不停止任务，关闭工作台遵守原有确认 |
| V07 | 编辑字段后立即单击相邻按钮。网络回包安排在按下和抬起之间。下拉框用指针点真实选项 | 首次点击准确执行一次，展示名与提交值均正确。异步刷新不丢光标、不串行、不抢焦点 |
| V08 | 用滚动列表核对首行、中段、末行和分页，切换密度再重测 | 虚拟窗口、实测行高、定位和表尾相符。专用行高保留。筛选、勾选、导出数量不随挂载行数变化 |

## 业务交互

| 编号 | 模板与用例 | 通过条件 |
| --- | --- | --- |
| A01 | 妙手三个来源来回切换，搜索、重置、刷新、勾选两件、翻页 | 标签直接可见，状态单独筛选。未选时单件可操作，批量不执行。确认框列明商品、范围和数量。本页选择不带往新页 |
| A02 | 勾选后部分或全部 ID 失效。再检查 TK 导出、商机跨页和促销范围 | 不能把失效选择扩大到全店。空选导出、跨页商机、筛选全部按[范围表](ui-interaction-guidelines.md#batch-scope)分别核对请求或导出内容 |
| A03 | 从待上架再次改品。核对预览、确认与取消。模拟另一个店铺或修改内容 | 可继续改品。旧确认失效，不能误发布。错误店名被拦截，正确且有效的确认只提交一次，保留原回执 |
| A04 | 逐项打开本机回收站、妙手删除、店铺下架及付费 AI 确认 | 目标、数量、去向、后果可辨。取消不写入、不扣费。预览、手工保存、读取历史不自动生成 |
| B01 | 模拟提交 3 件，仅两件在未发布箱查到，关闭并重开详情，再回填最后一件 | 显示 2 / 3，剩余 1 件核验中。公用箱已认领不足以算成功。核实后仅原批次变为 3 / 3，明细、卡片和历史同步 |
| B02 | 模拟仅采集未决满 5 分钟、重启、迟到回执和旧待核对任务 | 提示待核对并保留名额。后台仍可核验，不能二次提交、补采占用中的名额、覆盖旧记录或误报失败 |
| B03 | 模拟登录失效、验证、停止、断网、提交超时或 AI 结果未知 | 恢复前核实原任务身份。读取可按条件重试，未知写入只查询。无暂停能力的任务不提供虚假暂停。不能把已提交当已上架 |
| C01 | 模拟 5 店已绑定，4 店有结果，1 店从未同步，其中一店结果均为 0 | 已登录、已绑定、已同步分开。未同步显示「—」，真实零显示 0。示例总数为 3 条违规、5 条差评，按店明细可复算 |
| C02 | 切账号、切店，模拟旧请求晚到、上次成功后同步失败、单类数据缺失 | 旧身份不能污染新页。按数据类型分别保留上次有效值和时间，标清覆盖范围。刷新列表不会替代逐店绑定 |
| D01 | 外观即时保存、业务配置显式保存，分别测试放弃、保存失败和重开 | 生效范围明确，失败不丢输入或误报成功。外观偏好不修改密钥、店铺或任务 |
| 通用 | 覆盖加载中、空列表、无匹配、部分读取、断网、无权限、未接入 | 每种情况给出准确原因与可用操作。未接入不能假装空结果。关提示后仍能从原入口找到未决问题 |

## 复用现有测试

按[开发与发布](../CONTRIBUTING.md)准备环境。实施代码后按仓库约定执行 `npm run build`、`npm test`，涉及页面联动再执行 `npm run test:browser`。保护现有安装目录和正式发布包，构建在隔离的开发验证目录进行。新模块在下列脚本中补充自己的业务场景。

| 关注点 | 现有脚本与已知差异 |
| --- | --- |
| 外观与隔离 | [偏好读写](../tests/ui-appearance.test.mjs)、[隔离安装与跨页面同步](../tests/ui-appearance-smoke.mjs)、[原生弹窗双主题](../tests/native-dialog-appearance-smoke.mjs) |
| 页面、面板与短窗口 | [入口适配](../tests/page-entry-responsive-smoke.mjs)、[工作区适配](../tests/workspace-responsive-smoke.mjs)、[原生弹窗](../tests/native-dialog-gallery-smoke.mjs) |
| ERP 弹窗 | [弹窗布局](../tests/erp-dialogs-smoke.mjs)保留独立加载时的浅色回退检查，核对文档宽度、清单滚动、焦点、固定页脚和默认地区。明暗模式另由原生弹窗测试覆盖 |
| 任务回填与提交 | [采集回填](../tests/workbench-flow-ui-smoke.mjs)、[工作台提交](../tests/workbench-workspace-smoke.mjs)。进度 03 核对店名与 ID，04 的模拟过程不能替代用户 3、8、12 件实测 |
| 默认站点和抽屉 | [工具联动](../tests/extra-tools-integration-smoke.mjs)、[平台抽屉](../tests/platform-drawer-smoke.mjs)。进度 05 核对 US 与另一站点，20 分别核对文案和件数 |

旧失败保留复现记录。若断言对象随视觉规范变化，记录原断言、替代断言与理由，不能删除对业务行为的检查。实测结果写回[项目进度总表](project-progress.md)对应原编号及业务笔记。截图和日志使用脱敏内容。

<a id="step-6"></a>

## 第 6 步 · 公共组件与外观

2026-12-12，`codex/operations-v0.2.116`，0.2.118 本地开发版，基于 `d2ce21b` 与本机已有的运营中心改动。使用独立 Chrome for Testing 配置、隔离构建、模拟店铺和本地回执。以下结果只覆盖列出的场景。

| 范围 | 实测结果 |
| --- | --- |
| 偏好和配置 D | 首次浅色、标准。侧栏和设置可切换明暗，跟随系统响应偏好变化，重开保持。切换不保存其他表单。单元测试覆盖保存失败、并发更新及无可用存储时的回退 |
| 入口与宿主 | 已加载扩展验证工作台、设置、图库侧栏和网页工具的外观同步。原网站背景保持不变，未新增业务请求。设置页在 1366、1024、768、390、320 px 下分别检查深浅色。独立页与网页工具弹窗都验证两种主题 |
| 列表与任务 A / B | 切换后 2 条勾选、未保存输入、选区、滚动位置和已打开的弹窗保留。原任务详情保持打开，模拟迟到回执从 0 / 1 回填至 1 / 1。未触发重复提交 |
| 运营中心 C | 在插件内用模拟数据呈现 5 家已绑定、4 家有数据，真实零显示 0，未同步显示「—」。样例行实测标准 64 px、紧凑 54 px。未改独立运营中心服务或执行双机验收 |
| 导航与布局 | [导航用例](../tests/browser-smoke.mjs)原先把开发版新增的运营中心算入 14 个原菜单。现在分别核对原 14 项、4 个工作台入口和独立的 TK 运营中心入口，确认新标签页与折叠图标。19 个入口覆盖 11 组窗口尺寸，工作区另有 63 组布局检查通过 |
| 窄屏弹窗 06 | 改动前 390 px 文档宽达 494 px。改动后 7 个妙手、2 个 Mercado 弹窗在 390 和 1440 px 下共 18 组文档等宽，头部和页脚位置稳定。删除、下架、重复处理、导出预览的表格可获取焦点，在自身区域横滚至末列。核对导出初始焦点和 AI 标题异步恢复后的地区焦点 |

隔离构建通过。`npm test` 通过 893 / 893。[浏览器清单](../tools/test-browser.mjs)按脚本分批执行并复跑受影响项，合计 52 / 56 通过。以下 4 个脚本仍失败，对应[总表](project-progress.md)中的 3 个已有问题。

| 编号 | 未通过的脚本与证据 |
| --- | --- |
| 03 | `workbench-workspace-smoke` 的模拟店名与店铺 ID 不一致，确认按钮未启用 |
| 05 | `extra-tools-integration-smoke` 与 `erp-dialogs-smoke` 的默认地区实测为空，预期 `US`。后者保留原地区断言，在记录全部布局后检查，因此 06 布局已通过而脚本整体仍失败 |
| 20 | `platform-drawer-smoke` 期望“有效货源 1 件”，页面显示“有效 1 件”，计数一致 |

本机证据在 `reports/ui-v1-step6-1212/`。`baseline/` 保存改动前复现，`unit-final.log` 记录离线结果，`final/reports/` 保存复跑日志、`erp-dialogs-check.json` 与 `ui-v1-light.png`、`ui-v1-dark.png` 两张 1366 × 800 实测图。未覆盖每个模块的所有主题与密度组合。商品管理改版、其他模块逐页迁移和用户 3、8、12 件实测分别按第 7、8 步及业务 04 跟进。

<a id="step-7"></a>

## 第 7 步 · 妙手商品管理验收记录

2026-12-12，0.2.118 本地开发版。按[模板 A](ui-page-templates.md)验收[商品管理](product-workbench.md#ui-step-7)。隔离构建，Chrome 测试使用模拟商品、模拟店和本地回执。原安装目录和发布包保持原状。

| 范围 | 核对结果 |
| --- | --- |
| 入口和范围 | [商品管理用例](../tests/workbench-product-management-smoke.mjs)从工作台打开三个来源。搜索和重置可用，切换来源清空勾选。单件操作只传该商品，批量传已选 ID。混选 3 件时处理 2 件、跳过 1 件并展示原因，取消不发送任务 |
| 采集和改品 | 只采集和采集后改品分别发起一次模拟请求，只采集不传店铺。待上架商品能再次改品，已上架行不提供该入口。另勾一件再点行内预览，预览仅包含本行，取消后仍保留原勾选 |
| 进度和回填 | 任务显示 2 / 3，另 1 件正在核验。桌面详情贴右并定位到入箱核验，显示等待中的货源和可展开的日志。[流程复验](../tests/workbench-flow-ui-smoke.mjs)检查延迟回填与旧任务的核对、恢复入口 |
| 主题和布局 | 1440 × 900 记录浅色、深色和紧凑确认框，切换外观后勾选和数量保留。390 × 844 复验三种来源及任务详情，检查文档和弹窗横向溢出 |
| 03 模拟确认 | [工作台用例](../tests/workbench-workspace-smoke.mjs)修正模拟店名。保留发送店铺 ID、错误确认被拦、正确确认仅提交一次的检查。实际引擎与上架确认规则未改 |
| 20 指定货源 | [平台抽屉](../tests/platform-drawer-smoke.mjs)预置本地机型目录以隔离外部请求。货源数为 1、重复数为 1，另在商品管理用例核对无效数 1 → 0 |

离线测试通过 893 / 893。本轮按改动范围分批验证的 12 个浏览器脚本均通过，未重跑整套浏览器清单。用例名均以 `-smoke.mjs` 结尾。

- 商品工作台覆盖 `workbench-product-management`、`workbench-workspace`、`workbench-flow-ui`、`workbench-store` 和 `workbench-app`。已加载扩展在隔离环境分别模拟 1、2、3 件自动采集，对应点击 1、2、3 次。另测回执延迟和关闭工作台后的后台核验。新建采集默认聚焦件数，切换粘贴链接后聚焦输入区。
- 妙手页面覆盖 `miaoshou-workspace`、`miaoshou-page-tools` 和 `miaoshou-image-history`。外观与入口覆盖 `ui-appearance`、`platform-drawer`、`workspace-responsive` 和 `browser`。

本机证据位于 `reports/ui-v1-step7-1212/`。`unit.log` 记录离线测试，`final/reports/` 保存浏览器日志与 11 张 `workbench-goods-*.png`。`light`、`dark`、`records`、`store` 为列表，`selected`、`confirm`、`confirm-dark`、`mixed` 为勾选和确认，`collect`、`task` 和 `390` 为新建采集、详情与窄屏。

本轮未连接真实店铺，未实采或真实上架。业务 04 的实际 3、8、12 件入箱和完整模拟流程仍待验，05 的默认地区问题仍未解决。其他模块按第 8 步逐项迁移。

<a id="goods-v2"></a>

## 商品管理 V2 · 双主题复验

2026-12-12，开发分支 `codex/operations-v0.2.116`。从拟提交文件生成隔离构建，排除本机运营中心工作，使用 Chrome for Testing、独立配置、模拟账号和本地回执。沿用 UI 规范 V1 的颜色、间距、明暗主题和密度。原测试包与正式安装目录均未更新。

下表按 V2 预览的 72 个场景归类，记录功能入口以及实际检查范围。浏览器脚本按用例执行，未对每张设计图逐像素比对。

| 预览编号 | 入口与保留行为 | 本轮复验 |
| --- | --- | --- |
| 01～09 采集与进度 | 新建采集、指定链接、可选自动改品、进度卡、任务详情 | [商品管理](../tests/workbench-product-management-smoke.mjs)核对默认仅采集、重复与无效链接、数量、2 / 3 件待核验。[任务流程](../tests/workbench-flow-ui-smoke.mjs)覆盖旧任务、5 分钟提示和迟到回填 |
| 10～18 改品与核验 | 单件、跨页勾选、混选跳过、再次改品、核验及处理记录 | 混选 3 件，实际处理 2 件，跳过已上架 1 件。行内预览不带入另勾的商品，取消保留勾选。切换来源清空勾选，切换外观保留输入和勾选 |
| 19～27 预览与上架 | 按 ID 选店、标题差异、预览过期、重验、手输确认和提交回查 | [上架预览](../tests/workbench-publish-preview-smoke.mjs)两种主题检查差异阻断、过期和一次性确认。[引擎](../tests/workbench-backend.test.mjs)与[执行器](../tests/workbench-executor.test.mjs)检查草稿和目标范围。无法匹配的字段保留待核验 |
| 28～36 采集箱工具 | 更多、详情、查重、保留项及远端删除 | [妙手列表](../tests/miaoshou-page-tools-smoke.mjs)覆盖勾选、查重与操作确认，取消不写入。待核对请求沿用既有处理规则 |
| 37～45 AI 与手工编辑 | 标题、修图、套图、历史复用、手工保存、调用记录 | [工具联动](../tests/extra-tools-integration-smoke.mjs)与[弹窗布局](../tests/erp-dialogs-smoke.mjs)复验公用箱 US 缺省值。手选 TH 重开保留，主动清空阻止生成。历史回执使用离线样本 |
| 46～54 店铺与筛选 | 店铺商品、搜索、下架范围、导出、机型及问题筛选 | 模拟窗口检查店铺与采集箱的操作边界。[查询检查](../tests/workbench-workspace.test.mjs)覆盖跨页妙手 ID、完整机型、未识别、账号和已选范围 |
| 55～63 记录与回收站 | 更多、导入导出、本机移除、恢复、彻底删除、处理记录、独立工作台 | [工作台](../tests/workbench-workspace-smoke.mjs)核对本机操作和详情。另在最后一行展开菜单取消本机移除，确认未误发妙手删除 |
| 64～72 设置与异常 | 连接状态、AI 额度、模板、验证恢复、任务日志、空态、重读和账号隔离 | [外观](../tests/ui-appearance-smoke.mjs)检查偏好和跨页同步。[重叠读取](../tests/workbench-flow-optimization.test.mjs)验证每个窗口独立读取身份，只有同账号可以复用店铺清单。[已加载扩展](../tests/workbench-app-smoke.mjs)验证 1,000／5,000／10,000 件分页与账号切换 |

**结果**　离线测试 898 / 898 通过，无跳过。按[浏览器脚本清单](../tools/test-browser.mjs)分批运行和复跑，58 / 58 通过。脚本中两项固定读取仓库旁极光参考目录，使用同一套工作区源码运行。其余使用隔离构建。长任务按实际耗时单独复跑。已加载扩展模拟 1、2、3 件自动采集，覆盖迟到入箱回执和关闭工作台后重新核验。未操作真实店铺、未付费调用、未真实上架。业务 04 的实际 3、8、12 件入箱验重及同一件完整链路仍待验。

**截图**　[浅色采集箱](ui-v2/inbox-light.png) · [深色采集箱](ui-v2/inbox-dark.png) · [深色工作台商品](ui-v2/records-dark.png) · [混选确认](ui-v2/mixed.png)。本机其余证据在 `reports/goods-ui-v2-1212/final/reports/`，主视口 1440 × 900，窄屏 390 × 844，含标准及紧凑密度。

<a id="step-8-workbench"></a>

## 第 8 步首批 · 上架管理、任务记录与插件配置

开发分支 `codex/operations-v0.2.116`，基线 `99803ff`，0.2.118 开发代码。按[原入口清单](product-workbench.md#ui-step-8)复核。在独立 Chrome for Testing 配置中，用模拟账号、本地数据和回执运行。界面截图来自实际代码，展示的是模拟商品和批次。

| 模板 | 操作和预期 | 实测结果 | 1440 × 900 截图 |
| --- | --- | --- | --- |
| A 上架管理 | 默认待上架。跨页混选、单行预览及回查各自限定目标，取消不写入 | [上架专项](../tests/workbench-publish-preview-smoke.mjs)两页选 7 件。预览只带 2 件，查结果只带已提交和结果不明的 2 件。行内另选 1 件只带该件。已上架、准备未完成和失败记录未混入预览。8 种状态、机型、妙手 ID、问题筛选、无结果重置、导入导出入口和取消恢复／彻删通过 | [浅色](ui-v2/publish-light.png) · [深色](ui-v2/publish-dark.png) |
| B 任务记录 | 选批次、换流程、翻页、查看日志。摘要、详情对应同一批次，空筛选清空旧详情 | [任务专项](../tests/workbench-task-history-smoke.mjs)模拟 21 批，确认 2 / 3 件时显示待核验。继续只指向指定暂停批次。验证、停止和待核对 AI 入口保留。打开任务详情前没有请求逐件记录，打开后只查一次该批。窄屏返回保留选择 | [浅色](ui-v2/tasks-light.png) · [深色](ui-v2/tasks-dark.png) |
| D 插件配置 | 五个分区往返，输入和勾选保留，外观不提交基础配置或密钥 | [配置专项](../tests/workbench-settings-ui-smoke.mjs)验证基础配置保存与默认草稿、3 组禁用项、9 个页面开关、7 项缓存中 6 项可选。模拟清除后待核对记录保留。服务商和地址变化清空原 Key，模拟模型列表只读一次。会话 Key 未写入本地配置。工作台快捷入口和键盘定位通过 | [浅色](ui-v2/settings-light.png) · [深色](ui-v2/settings-dark.png) |

**布局与回归**　检查浅色、深色及标准、紧凑密度，覆盖 1440、1366、1024、768、390 和 320 px。按场景抽查，没有穷举所有组合。[完整妙手面板](../tests/workbench-product-management-smoke.mjs)从商品管理进入上架管理，保留 2 件勾选，切换外观、打开任务抽屉、取消选店均未丢失。原测试只允许保存外观，增加切页后还收到一次侧栏折叠偏好写入，现单独断言这一次写入的值。其他非预期写入仍判失败。

**离线及本地兼容检查**　拟提交代码隔离构建成功，离线测试 898 / 898 通过，无跳过。另取独立副本叠加本机已有的运营中心插件改动，复跑商品管理、任务记录、插件配置、外观同步和菜单导航，5 / 5 通过。运营中心改动单独保留。本机证据位于 `reports/ui-step8-workbench/` 下，`acceptance/reports/` 保留本次截图，`local/reports/` 对应含本机改动的兼容检查。

**浏览器回归**　按[脚本清单](../tools/test-browser.mjs)分批运行，60 / 60 通过。包含本次新增的任务记录、插件配置专项，以及扩展的商品管理和上架预览用例。工作台相关脚本使用本次拟提交版本。两项固定从仓库旁读取原版参考材料的原生工具脚本在原仓库用独立测试浏览器执行。其余脚本在隔离副本中运行。

**范围**　未操作用户浏览器、真实店铺或付费服务。无实际采集与上架。业务 04 的 3、8、12 件验重及单件完整模拟链路、16 的真实平台上架回执仍待验。原安装目录与正式包不变。

<a id="step-8-tk"></a>

## 第 8 步第二批 · TK 商品管理、商品机会、扣分违规和差评管理

开发分支 `codex/operations-v0.2.116`，基线 `08dc96c`，0.2.118 开发代码。先按[四页保留项](ui-coverage.md#step-8-tk)核对旧入口，再用独立 Chrome for Testing 和模拟平台回执检查界面。截图来自隔离构建，图中店铺、订单、商品、评价和时间为模拟样本。

| 模板与专项 | 操作及预期 | 实际结果 | 1440 × 900 截图 |
| --- | --- | --- | --- |
| A　[商品管理](../tests/tk-products-ui-smoke.mjs) | 空选、整页选、筛选隐藏、翻页、手动重新加载。导出提示、勾选数和 CSV 应一致 | 64 件样本每页 50 件。全选导出当页 50 件，取消批量删除后翻页清空。另选 1 件再筛掉，导出仍含该 ID。另加 1 件可见商品，文件中有且仅有这 2 个 ID。空选只筛到 1 件时仍导出全部 64 件。手动重载清空勾选并移除批量栏，导出 64 个 ID。保留 20 项曝光条件、4 列默认指标、6 个行内位置及末行操作 | [浅色](ui-v2/tk-products-light.png) · [深色](ui-v2/tk-products-dark.png) |
| A　[商品机会](../tests/tk-opportunities-ui-smoke.mjs) | 列表搜索与提报范围各自独立。选品后翻页不丢，清空恢复全店，旧提交待核对时阻止再报 | 选择 1 件、切换主题、清空搜索词、翻至商机第 2 页，仍保留该件。清空选品后显示全店。模拟待核对时提报禁用，核对入口保留。双平台批量采集菜单可用，私服提报记录禁用。未实际提报 | [浅色](ui-v2/tk-opportunities-light.png) · [深色](ui-v2/tk-opportunities-dark.png) |
| C　[扣分违规](../tests/tk-health-ui-smoke.mjs) | 健康分 188 在大于 188 时排除、大于 187 时保留。详情能对照记录与申诉时间 | 2 条逐项比对违规类型、原因、处罚、官方建议、记录 ID、执法 ID、申诉状态代码、可否申诉与期限。期限分别输入秒和毫秒。下载表中店铺汇总 16 列、违规明细 10 列逐格一致。期限只补到页面，原有导出列不变 | [浅色](ui-v2/tk-violations-light.png) · [深色](ui-v2/tk-violations-dark.png) |
| C　[差评管理](../tests/tk-health-ui-smoke.mjs) | 近 30 天边界，差评数至少 2 条，按店筛回复状态，核对图片与工作表 | 2 条差评含边界时间和一条已回复记录。筛「有未回复」仍保留两条。「已全回复」筛出空结果。买家图片预览、回复、订单、SKU、评价 ID 与商责差评率 1.4% 一致，普通差评率保留 —。店铺汇总 16 列、差评明细 14 列逐格一致。切店后旧响应未回填 | [浅色](ui-v2/tk-reviews-light.png) · [深色](ui-v2/tk-reviews-dark.png) |

**布局和交互**　检查浅色、深色、标准与紧凑密度。覆盖 1440、1366、1024、768、390、320 px，按场景抽查。商品机会另含 1296 px，覆盖 7 种宽度 × 2 种主题 × 2 档密度。商品列表保留 80 / 168 px 虚拟行高，窄列将两个日期分行，完整时间仍可悬停查看。主题切换保留输入草稿、选择与焦点。店铺切换单独验证旧响应隔离。

**发现与复验**　开发中复现重载后仍显示「仅导出已选 1 件」，实际已导出 64 件。现由同一次局部刷新同步范围提示和批量栏。原[面板集成检查](../tests/page-integration-smoke.mjs)直接寻找侵权筛选时找不到，现先展开「待接入工具」，仍检查比例和侵权按钮禁用、授权说明及收起状态。

**构建与回归**　隔离构建成功，离线测试 898 / 898 通过，无跳过。[浏览器清单](../tools/test-browser.mjs)分批运行，含修改后复跑共 63 个不同脚本通过。两项需要相邻原包目录的原生工具测试从仓库运行，其他测试在 `reports/ui-step8-tk/acceptance/` 和 `final/` 隔离副本执行。三个新专项默认读取构建目录，传 `--source` 可改测源码。八张实图来自 `final/reports/`。

**本地兼容性**　另在 `reports/ui-step8-tk/local/` 叠加本机原有运营中心开发文件，复跑三个新专项、商机控件、外观同步、页面工具及浏览器基础检查，7 / 7 通过。初次健康检查遇到模拟环境缺少的运营中心连接查询。健康专项现只在当前店页面已有账号面板时模拟未登录，本场景核对 4 次连接查询。独立插件要求 0 次查询。其余非预期消息仍报错。本机运营中心业务代码保持独立。

**验收边界**　未加载真实用户资料，未连接真实店铺、运营主机或付费 AI，未实际下架、删除或提报。08、10、11 仍按[总表](project-progress.md)保留待验。两项原有边界另列复核。其一是同一批违规创建时间混有秒和毫秒时，原最近时间取值可能错误。其二是修改商机筛选条件未搜索就导出时，页数可能仍沿用上次结果。未改这两处业务逻辑。

<a id="step-8-rest"></a>

## 第 8 步第三批 · 促销、采集、AI、多鸿和工具页

开发分支 `codex/operations-v0.2.116`，基线 `8542050`。沿用 0.2.118 开发版本号。按[入口和功能保留项](ui-coverage.md#step-8-rest)与[四种桌面模板](ui-page-templates.md)复查。下列 24 张界面截图来自隔离构建，商品、店铺、时间、汇率和回执均为测试样本。

| 模块及专项 | 实际操作与复验结果 | 两种外观 |
| --- | --- | --- |
| 12　[秒杀管理](../tests/tk-promotions-ui-smoke.mjs) | 可参与 113 件。按页勾选、跨页保留，筛选隐藏 1 件时显示提示。排除 1 件后显示 112 件，恢复和搜索后重核范围。取消不提交，确认单件仅发送该 ID，拒绝后记失败 | [浅色](ui-v2/tk-flash-light.png) · [深色](ui-v2/tk-flash-dark.png) |
| 13　[商品折扣](../tests/tk-promotions-ui-smoke.mjs) | 核对起止时间、两种限购、折扣和独立活动入口。复查末行操作、确认和停止入口。模拟提交结果不明时显示待核对并保留核对入口 | [浅色](ui-v2/tk-discount-light.png) · [深色](ui-v2/tk-discount-dark.png) |
| 09　[采集管理](../tests/tk-secondary-ui-smoke.mjs) | 1688 的 24 条中本页勾选 20 条，可同步 18 条。空选跨页匹配可同步 22 条。验证选中导出、取消删除、同步后保留、未知结果锁定。Amazon 搜索后清空确认仍提示该货源全部 3 条 | [浅色](ui-v2/tk-collection-light.png) · [深色](ui-v2/tk-collection-dark.png) |
| 14　[AI 标题](../tests/studio-workspace-layout-smoke.mjs) | 选择、翻页再返回、切外观和编辑指令，检查选中 ID、焦点与滚动。继续运行[原标题流程](../tests/title-workspace-smoke.mjs)及[面板集成](../tests/title-app-integration-smoke.mjs) | [浅色](ui-v2/ai-titles-light.png) · [深色](ui-v2/ai-titles-dark.png) |
| 14、15　[图片工作室](../tests/studio-workspace-layout-smoke.mjs) | 核对单图、结果 1／2／3 和待核对任务，检查切换外观后输入和历史。另跑[套图](../tests/studio-set-workflows-smoke.mjs)、[换图](../tests/product-image-replacement-app-smoke.mjs)及[历史隔离](../tests/ai-history-race-smoke.mjs)。未调用真实模型 | [浅色](ui-v2/ai-studio-light.png) · [深色](ui-v2/ai-studio-dark.png) |
| 19　[多鸿订单](../tests/duohong-ui-smoke.mjs) | 2 单对应 3 条子单，本页全选为 15 单 16 条子单。原生翻页清空勾选。独立检查 48 单样本，1080 × 540 完整显示 4 单，1440 × 900 显示 7 单 | [浅色](ui-v2/duohong-orders-light.png) · [深色](ui-v2/duohong-orders-dark.png) |
| 19　[录单与型号](../tests/duohong-ui-smoke.mjs) | 草稿进入图库后返回。关闭草稿或型号确认后焦点回到原菜单。取消不保存，确认后模拟未决结果，再只读核验，调用恰好一次保存、一次回查。另跑[原生型号模拟](../tests/duohong-model-save-smoke.mjs) | [浅色](ui-v2/duohong-draft-light.png) · [深色](ui-v2/duohong-draft-dark.png) |
| 18　[汇率](../tests/tk-secondary-ui-smoke.mjs) | 双向换算、交换、切换时间段及外观，趋势跟随主题，外观操作不重读汇率 | [浅色](ui-v2/tk-currency-light.png) · [深色](ui-v2/tk-currency-dark.png) |
| 18　计算器 | 切换模式、整行切换币种和查阅历史 | [浅色](ui-v2/tk-calculator-light.png) · [深色](ui-v2/tk-calculator-dark.png) |
| 18　跨境资源 | 核对保留的 10 个外链、6 种插件操作、视频与工作台入口。另对照 1688 原 iframe 地址，在本地拦截外部请求 | [浅色](ui-v2/tk-resources-light.png) · [深色](ui-v2/tk-resources-dark.png) |
| 17、18　销量榜单 | 保留原有跳转与未接入提示。商家原生榜单的选择及登录提示另在网页弹窗中核对 | [浅色](ui-v2/tk-rankings-light.png) · [深色](ui-v2/tk-rankings-dark.png) |
| 18　更新动态 | 逐项比对随包版本号和顺序。未发布的开发记录不冒充新版本，页面不读外部更新源 | [浅色](ui-v2/tk-versions-light.png) · [深色](ui-v2/tk-versions-dark.png) |

**布局取样**　秒杀和折扣覆盖六种宽度。标题、图片工作室各覆盖 1440、1366、1024、768、390、320 px × 浅深两色 × 标准和紧凑密度。采集、汇率、计算器、资源、榜单和更新覆盖 1440、1280、768、390、320 px × 两主题 × 两密度，共 120 组。多鸿另核对 1080 × 540 短屏和 320 px 下弹窗可用性。

**网页工具**　[九个实装弹窗](../tests/native-dialog-gallery-smoke.mjs)检查四种窗口下的浅色回退、浅色与深色、焦点、滚动及关闭。[达人邀约](../tests/affiliate-workspace-smoke.mjs)另测 24 组，保留 90% 右侧抽屉，不额外重读店铺身份或加载私有 CRM。[商品曝光](../tests/native-product-tools-smoke.mjs)切换外观不重建分析条、不重读指标、不改宿主颜色。[图库目录](../tests/native-dialog-appearance-smoke.mjs)模拟取消后可重新选择，检查状态文字和按钮高度。

**发现和修复**　完整工作台的共用弹窗拦截了采集管理的原生确认，单独挂载模块时无法发现。两类采集确认表单现在各自处理提交，保留原返回值和取消语义。多鸿 1080 × 540 的长备注样本一度只显示 2 单，已恢复 3 单。原「已选 N 单」节点保留，子单计数单列，原断言不变。达人抽屉和曝光栏原先有固定浅色样式，现跟随星轨外观。

**构建与回归**　隔离构建通过，离线测试 898 / 898 通过，无跳过。按[浏览器清单](../tools/test-browser.mjs)分批运行并复验改动，合计 66 个不同脚本通过。主要副本位于 `reports/ui-step8-next/verify/` 和 `final/`。依赖相邻原包目录的两个原生工具专项从仓库运行。首次并发运行[妙手采集模拟](../tests/workbench-app-smoke.mjs)时，1 件样本在详情页加载环节超时，145 秒内未触发采集点击。保持原脚本、超时上限和业务代码复跑，正常 1、2、3 件样本分别点击 1、2、3 次并完成。首次超时原因未确定，保留观察，不据此判定真实批量采集稳定。

**本机兼容**　另在 `reports/ui-step8-next/local/` 叠加本机已有运营中心文件，复跑外观、当前店健康、促销、多鸿、采集与工具、AI 工作台、达人入口和曝光工具，8 / 8 通过。开发分支提交不包含本机运营中心改动。

**验收边界**　既有任务和本地运营中心改动独立保留。没有操作真实店铺、付费模型、正式包或局域网主机。私有服务、真实创建活动、真实写入和跨机验收继续按[原业务编号](project-progress.md)处理。

## 可复制的验收记录

| 项目 | 填写内容 |
| --- | --- |
| 版本与范围 | 日期、分支、提交或构建、模块、模板、变更入口 |
| 环境 | 浏览器版本、独立页或注入面板、视口与容器尺寸、缩放、主题、密度 |
| 用例 | 编号、测试数据、原始状态、操作、预期结果 |
| 实际结果 | 状态、数量、请求次数、回读证据、焦点和布局测量值 |
| 结论 | 通过 / 未通过 / 待验 / 不适用及理由。分别记录离线、浏览器模拟、授权实测 |
| 证据与后续 | 报告或截图相对路径、历史问题编号、未验证范围、下一步 |
