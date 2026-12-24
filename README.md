# 星轨 · Personal TK Assistant

星轨是用于 TikTok Shop、多鸿 ERP 和妙手的浏览器扩展。当前开发构建为 **0.2.118.41**，上次正式发布为 0.2.116。商品工作台按 phonecase-workbench 规则迁移。AI 使用本人配置的服务。

**2026-12-24 · .41 源码同步。** 浏览器配置保持运行且商家登录、绑定和对应开关有效时，插件可在关闭商家页面后同步健康、资金、保证金、商品及经营数据。运营中心增加客户未读数提醒，不采集聊天正文。见[版本记录](CHANGELOG.md)和[验收范围](notes/ui-acceptance-checklist.md#ops-tabless-live-1223)。

公开源码未预设私人服务地址。部署路径、店铺和金额示例已脱敏，历史笔记中的提交号及包摘要对应原始本地记录。请使用自己的运营中心地址。扩展清单版本为 `0.2.118.41`，npm 包采用预发布版本 `0.2.118-dev.41`。从干净检出运行离线测试前，先执行 `npm ci --prefix operations-service --ignore-scripts`。

**开发进度**见[项目进度总表](notes/project-progress.md)。按 01～36 查看每项的验收记录、下一步和极光私服依赖。完成或复验一项时，同步更新该编号。

**2026-12-19 · R34。** [完整扩展 0.2.118.34 与运营中心配套服务](notes/operations-portable-kit.md#r34)合并当前商品工作台、运营中心和自用 AI 初筛。含本机自用服务和隔离的模拟店入口。

**TK 运营中心**见[206 项盘点和建议顺序](notes/operations-inventory.md)、[可筛选总表](notes/operations-inventory.xlsx)与[新增 96～206](notes/operations-inventory-items.md)。在原五页之外补录保证金、在途资金、商品与侵权、选品、广告等缺口。插件 v3.3.2、当前公开演示和后续网站公告分别标注。保留[一期 95 项进度](notes/operations-phase1-progress.md)及[原始五表 Excel](notes/operations-phase1-95.xlsx)。

**2026-12-19 运营中心开发分支。** [本机视频预览和混音](notes/operations-same-account-handoff.md#ops-local-15)支持本人音频及 WebM 下载。[工单、选品和报价](notes/operations-owner-data.md#本机表格)支持 CSV。两项均在 R34 之后加入。原有[商品侵权初筛](notes/operations-ai-check.md)继续使用本人 AI 配置。自用进度 185/206，原版核对 147/206。[52 项执行表](notes/operations-personal.md)列出 38 项本机通过、6 项支持自备资料、6 项含模拟环节和 2 项待接入。实体机长测另列。

**2026-12-19 运营中心。** [未结 59 项复核](notes/operations-same-account-handoff.md#ops-offline-verification)列明本轮推进的 12 项、仍缺依据的 40 项和最后联测的 7 项。插件与网页按店核对重复评价和工单，模拟草稿换片或取消后可以继续核对。

**2026-12-19 选品与侵权商品。** [本机模拟榜单](notes/operations-same-account-handoff.md#ops-choice-proofs)可取消本页勾选并保留筛选、排序和收藏。判罚库工单和品牌词同时命中时，按钮与详情会列出两种来源。

**2026-12-19 自动规则。** [模拟试运行](notes/operations-same-account-handoff.md#ops-rule-conflicts)能提示多条规则合计剔除后可能低于最低保留数的情况。未启用自动投放。

**2026-12-19 词库核对。** [已登录模拟词库](notes/operations-same-account-handoff.md#ops-library-evidence)可查看已有的审核说明和判罚国家。旧数据没有明确适用范围时保留原记录，避免误报跨国风险。

**2026-12-19 首次使用。** [第 86 项](notes/operations-same-account-handoff.md#ops-first-use-complete)核对网页四卡、空账号、演示切换和首绑刷新。专题已完成 147 项，[未结 59 项](notes/operations-open.md)。正式安装地址和人工授权仍待验。

**2026-12-19 商品同步预检。** [本机模拟](notes/operations-same-account-handoff.md#ops-preflight-timing)按原包区分空结果和请求失败，切换账号或店铺不再沿用旧预检。未开启真实商家页自动读取。

**2026-12-19 商品风险提示。** [检测摘要](notes/operations-same-account-handoff.md#ops-badge-readback)按开始读取时的时间计算。浏览器存储写满时，刷新商品页不会把已消失的提示重新读出来。

**2026-12-19 资金分页。** [退款与回款](notes/operations-same-account-handoff.md#ops-finance-coverage)按原包核对单号顺序和十页回溯。模拟退款重单时保留旧明细与时间，其他分项可独立更新。

**2026-12-19 自店判罚。** [已确认的商品号](notes/operations-same-account-handoff.md#ops-penalty-list)可在补图前查到对应的违规记录。无在售依据的商品可在「已违规」和「含已下架」下查看。

**2026-12-19 违规与商品。** [只读工具](notes/operations-read-sample.md)和[网页核对](notes/operations-same-account-handoff.md#ops-read-evidence)只关联同站有效工单。搜索、健康排序和最近违规不重复计单。见[未结清单](notes/operations-open.md)。

**2026-12-19 发布记录。** [本机发布和排期](notes/operations-same-account-handoff.md#ops-publish-history)补验双窗口删除、断开和重连。断开后刷新记录隐藏账号名，未向 TikTok 投递。

**2026-12-19 广告管理。** [本机修改记录](notes/operations-same-account-handoff.md#ops-ad-history)可查计划和素材，按广告户区分受理、失败与生效。试运行与手动修改分开，未接真实投放。

**2026-12-19 店铺授权。** [模拟解绑和搁置核对](notes/operations-same-account-handoff.md#ops-grant-receipt)保留原来的网站与插件退出范围，已提交的解绑在失联时只查询本次回执。未增加使用次数限制。

**2026-12-18 选品。** [本机模拟销量榜](notes/operations-same-account-handoff.md#ops-ranking-panel)在配套联动服务中使用插件和网页共用的九站筛选、收藏和货源。原站入口保留，未接入真实榜单或导出。

**2026-12-18 资金核对。** [退款停止条件、回款精度和旧页面](notes/operations-same-account-handoff.md#ops-finance-pages)按相同样本对照极光 v3.3.2。星轨同一毫秒内的不同资金记录须先刷新再打开或标记。未调用真实财务接口。

**2026-12-18 · 0.2.118.33。** [完整扩展更新](notes/operations-portable-kit.md#r33-extension)已核对最新商品工作台分支，包含整页匹配和备注筛选。更新原测试扩展请保留内层 ZIP，运行随包的「更新助手.cmd」，然后在原扩展卡片重新加载。[含运营网站的离线体验](notes/operations-portable-kit.md#r33)可另行使用。两者共用相同的扩展。未动正式下载、比特 R5 或广州试用机。

**2026-12-18 商品风险。** [旧任务归属和主图核对](notes/operations-same-account-handoff.md#ops-risk-task-scope)在插件、运营中心和徽标中复查旧检测。错店、错商品和无法识别的历史图片不作相同证据，独立判罚仍保留。未调用真实检测。

**2026-12-18 截流选品。** [九个站点的三级类目](notes/operations-same-account-handoff.md#ops-selection-countries)均可搜索和多选。切换站点会清空旧选择。个人使用不设次数、会员或充值门槛。[本机只读助手](notes/operations-read-sample.md)使用内置模拟数据，真实平台的授权与限流照常处理。

**2026-12-18 判罚商品。** [同店商品反查](notes/operations-same-account-handoff.md#ops-penalty-links-check)可用当前工单自身的商品号。搜索和抽屉一并核对店铺和工单归属。同一工单可关联多件商品。原单移出后不能用其他单代开详情。

**2026-12-18 健康与评价。** [卡片和明细保留当前店铺筛选](notes/operations-same-account-handoff.md#ops-health-link-scope)。用户已确认这里与官网演示的跳转有差异。模拟违规样表按生效的明细范围生成。原版文件和真实账号行为仍按[未结清单](notes/operations-open.md)核实。

[双机分项保存及最终验收安排](notes/ui-acceptance-checklist.md#ops-metrics-observed)。运营中心 146 项完成，60 项未结。所有长测已暂停，统一移至最终验收。继续使用 R32 时无需启动联测工具。

[R32 运营中心与商品工作台](notes/operations-portable-kit.md#r32)保留一键启动和工作台直达，加入带数字尾号的旧编码匹配修复和两组离线练习。已有 R31 原始 ZIP，可使用单文件更新页在本机生成 R32。见[复验范围](notes/ui-acceptance-checklist.md#ops-r32-portable)。

R31 首次体验请优先用[含工作台直达的整包](notes/operations-portable-kit.md#使用含工作台直达入口的版本)。从工作台侧栏可回到当前本机运营中心。旧 R31 可追加两个启动文件，插件、服务、模拟资料均保留。见[使用检查](notes/ui-acceptance-checklist.md#ops-preview-navigation)。

[R31 运营中心与商品工作台离线包](notes/operations-portable-kit.md)可在 Windows x64 双击体验。第一个标签页已登录本机模拟运营中心，第二个是含 7 张样例订单的工作台。包内另附双行旧单的匹配、核对和补齐图解。源码 `codex/operations-workbench-r31` 的 `b8a4b8d` 包含 522921a 修复。详见[验收](notes/ui-acceptance-checklist.md#ops-r31-portable)。

R30 的本地整合源码为 `codex/operations-workbench-r30` 的 `ec815c5`。见[版本与验收范围](notes/operations-same-account-handoff.md#ops-r30-source)。

[R30 运营中心和新版商品工作台](notes/operations-integrated-kit.md)支持本机双击体验，也可解压 Windows 测试包。插件含 5075e9f 的订单匹配与推单及运营分支能力。首次试用请选择「本机模拟」，无需授权多鸿。真实店铺、广告和发布授权仍分项待核。参见[整合验收](notes/ui-acceptance-checklist.md#ops-integrated-kit)。

[R29 双机模拟验收](notes/ui-acceptance-checklist.md#ops-two-hosts)核对 4 个绑定、5 个健康站点。44、45、87 转为已完成。主机另用 R30 复验同一列表和商品工作台入口。两台电脑的自然计时单独记录。

[R29 本机测试整包](notes/operations-same-account-handoff.md#ops-r29-local)包含插件和配套服务。修复同店多工单、保证金退款和断开后返回旧报表的问题。旧包的三个入口共用本机端口 18450。进度页、工作簿和未结事项是构建时快照。

[13 项原版依据与缺口](notes/operations-original-evidence.md)列出极光已公开的行为和每项仍需核对的事实。商城采集的导出模板已离线核对，未用于云端榜单。

[运营中心未结 61 项](notes/operations-open.md)可按进度、编号和主要缺口查阅。当前有 38 项部分实现、9 项待验证、13 项缺少原版依据、1 项尚未实现。另见[模拟广告和发布账号断开复验](notes/operations-same-account-handoff.md#ops-disconnect-reads)。

[同店多工单与保证金退款](notes/operations-same-account-handoff.md#ops-penalty-refund)修复两个问题。商品主工单移出后仍可查同站其他有效工单。退款单里已展开的金额和币种现在能成对读取。这两处改动晚于 R28。

[R17、R18 和 R20 计时记录](notes/operations-same-account-handoff.md#ops-observed-17-20)分开记载同机多配置的实测结果。退出再登录保留原先的定时时间，另列实体多机和原服务待验范围。

[R28 本机测试整包](notes/operations-same-account-handoff.md#ops-r28-local)含插件和配套服务。先解压到新目录。看资金可直接启动本机运营中心。下载星轨样表请改用本机店铺操作模拟，按命令窗口里的账号和临时密码登录。三个入口共用本机 18450 端口。

[登录和访客菜单](notes/operations-same-account-handoff.md#ops-signed-menu)已在 390 像素宽复核。登录后从左上角打开菜单，向下滚动可见「广告与视频」里的发布与商务中心。

[本机助手](notes/operations-read-sample.md)的八项只读工具只访问内置模拟数据。无需筛选时省略相应参数。单店回款和保证金流水须原样使用同一行的店铺 ID 和地区。

[分项同步等待与刷新](notes/operations-same-account-handoff.md#ops-metric-backoff)在商家页返回限流后保留原店的等待时间。另一端已经保存的数量和回款不会被旧页面覆盖。

[保证金标记、账号分组和网页登录交接](notes/operations-same-account-handoff.md#ops-final-marker-session)在写入完成前核对原登录期限。过期保留原数据和任务。提取标记仅本机模拟使用，不会操作资金。

[R27 本机测试整包](notes/operations-same-account-handoff.md#ops-r27-local)使用本机 18450 端口。按说明解压到新目录，可直接查看在途资金。切换到本机店铺操作模拟，登录模拟账号即可按当前筛选下载保证金、在途资金和违规记录三种星轨样表。原版 CSV 仍待核。

[在途单店估值](notes/operations-same-account-handoff.md#ops-transit-values)与同币种小计均直接折算到分。回款按北京到账月统计，星轨样表保留原币和原始精度。

[广告连接和素材接收](notes/operations-same-account-handoff.md#ops-sample-grants)在等待结束时复核原登录和连接时限。超时不会改变广告账户，视频和封面仅在本机核对字节数。

[处罚商品补查](notes/operations-same-account-handoff.md#ops-penalty-login)在等待店铺和批量保存期间复核设备登录，过期保留原资料。仅在有模拟清单时演练，真实待补清单仍待核。

[本机选品](notes/operations-same-account-handoff.md#ops-selection-quotes)在售价或商品变化后移除旧手查利润。更新销量和收藏可保留原报价。收藏写入期间登录到期不会覆盖原记录。R26 未含此修正。

[R26 本机测试整包](notes/operations-same-account-handoff.md#ops-r26-local)用 18449 端口。解压至新短路径，双击「启动本机运营中心.cmd」查看功能介绍。关闭访客窗口再开「启动本机店铺操作模拟.cmd」可导出星轨样表。R26 含新版介绍、退款字段核对和到期保护。使用本机模拟店时，等待下载结束再切换登录。

[星轨样表](notes/operations-same-account-handoff.md#ops-sample-download)按已应用的筛选和排序导出全部匹配页。仅本机指定模拟店可用。首次生成期间换登录、数据变化或重新筛选时，原下载停止。此项在 R26 之后，原版 CSV 格式待核。

[跨店同款提示](notes/operations-same-account-handoff.md#ops-linked-product-warning)在「AI检测」下方注明「其他店铺同款」。已检测件数仅统计有检测时间的商品。此项在 R26 之后，尚未接入原站检测服务。

[操作时登录失效](notes/operations-same-account-handoff.md#ops-late-shop-changes)会撤回尚未提交的绑定、统计开关、商品批次和个人词更改。回执不明仍请先刷新核对。此项在 R25 之后。

[读取明细时退出](notes/operations-same-account-handoff.md#ops-detail-session)会中止旧会话的资金和商品读取。其他网页与插件仍可用各自的登录继续查询。此项在 R25 之后。

[退款和历史资金明细](notes/operations-same-account-handoff.md#ops-refund-fields)跟随 v3.3.2 的退款字段读取顺序。旧库可继续查看已核明细，原始记录不改。此项在 R25 之后。

[功能介绍](notes/operations-same-account-handoff.md#ops-intro-demos)进入 `/tk/intro` 默认收起完整菜单。可选示例站点，旋转地球，逐项查看店铺安全及分币种保证金。数字独立于账号店铺。点击左上角可展开菜单或返回数据大盘。保留绑定指引。此项在 R25 之后。

[R25 本机测试更新整包](notes/operations-same-account-handoff.md#ops-r25-local)使用 18448 端口。从新目录运行「启动本机运营中心.cmd」。想导出星轨样表，先关闭访客窗口，再用「启动本机店铺操作模拟.cmd」。本版更新了插件和本机服务，增加同步回执保护，优化窄屏导航和旧评价读取。

[手动同步提示](notes/operations-same-account-handoff.md#ops-manual-sync-receipt)把已绑定、同步已保存和结果待核对分开。遇到“未能确认”先刷新列表查看同步时间和明细。此项在 R24 之后更新。

[列表读取与会话有效期](notes/operations-same-account-handoff.md#ops-overview-session)已核对退出、重登、查询中途过期与多端共用。无网页会话时可看访客演示，查看本人数据仍需网页登录。R24 之后修复，需配套服务和插件。

[窄屏菜单与首页](notes/operations-same-account-handoff.md#ops-mobile-menu)在 1024 像素及以下从左上角展开，下滑可看插件同步说明。390 像素宽首屏可看五项待办。恢复宽屏后继续使用原有布局。此改动晚于 R24。

[R24 本机更新整包](notes/operations-same-account-handoff.md#ops-r24-local)解压到新目录，使用 18447 端口。先用「启动本机运营中心.cmd」查看健康、保证金与在途明细。下载星轨样表需先关闭该窗口，再运行「启动本机店铺操作模拟.cmd」。R23 插件可沿用。第八十三批起的改动未入 R24。

[跨店评价与旧库](notes/operations-same-account-handoff.md#ops-review-sharing)已核查旧服务回包、共享列表与下载的两张表。本店查看和本地导出保留。此修复在 R24 打包后提交，服务和插件都需要更新才能覆盖两端。

[保证金流水和回款明细](notes/operations-same-account-handoff.md#ops-finance-detail-columns)金额靠右，状态同时显示文字和颜色。点店名可转到另外五页，也可以保留在本页只看这家店。

[在途资金](notes/operations-same-account-handoff.md#ops-funds-expanded)可同时展开多家店铺。排序、换币种、翻页或改页长时保留已打开的回款明细。刷新列表或离开该页时收起。

[长表翻页](notes/operations-same-account-handoff.md#ops-list-pages)随店铺、健康、违规、保证金和在途表格显示。键盘切换时自动露出被截断的控件，低矮横屏可滚到表格末尾操作。

[健康详情布局](notes/operations-same-account-handoff.md#ops-health-columns)在 1025 像素及以上并排显示违规和差评，较窄时上下排列。点「看全部评价」打开右侧抽屉，按 Esc 可逐层返回。

[健康与评价](notes/operations-same-account-handoff.md#ops-review-example-days)里从同一家店再打开评价会停在上次选的分类。查看别家的评价、离开健康页或刷新网页后，默认先看差评。

[申诉期限](notes/operations-same-account-handoff.md#ops-demo-deadlines)在访客示例中按北京时间显示日期和剩余天数。账号快照若有具体时分，可在详情或悬停时查看。

[大盘风险](notes/operations-same-account-handoff.md#ops-home-risk)现在能看到在售风险、下架风险、已检测和在售中已判罚的件数。演示中点「近 7 天新增违规」，可查看当时计入的记录。

[R23 本机更新整包](notes/operations-same-account-handoff.md#ops-r23-local)解压到新目录，使用 18446 端口。先看店铺主表和健康分组。要下载三份星轨样表，请关闭访客启动窗口再用「启动本机店铺操作模拟.cmd」。R22 的插件可沿用。

[发布账号与视频数据](notes/operations-same-account-handoff.md#ops-publishing-scope)按本次可查看的模拟账号计算。另一页断开或重新连接后，请点「重新读取」。若原账号已断开，需要再选一个账号。

[健康与评价](notes/operations-same-account-handoff.md#ops-health-list)直接切换严重违规、未回复和店铺。「更多筛选」保留原来的搜索、站点、同步状态和排序。店铺条件不改变评价详情的默认页签。

[店铺管理](notes/operations-same-account-handoff.md#ops-store-list)默认显示八列，勾选「显示成长和同步明细」查看另外六列。在用和已搁置按可用国家切换，未提交的关键词单独保留。

[星轨样表的同步时间](notes/operations-same-account-handoff.md#ops-sample-freshness)分列保证金账户和流水、在途摘要和回款。仅限本机指定模拟店，下载覆盖按当前筛选与排序匹配的全部页面。

[侵权词库与判罚库的检索](notes/operations-same-account-handoff.md#ops-keyword-drafts)可先改搜索文字再切筛选，按回车或点「筛选」后应用新词。重置保留每页数量。判罚库每页最多 200 个。

[R22 本机更新包](notes/operations-same-account-handoff.md#ops-r22-local)包含第六十六至六十九批。新目录解压，端口 18445。用「启动本机运营中心.cmd」查看，或用「启动本机店铺操作模拟.cmd」和窗口临时密码试用三份星轨样表。一次启动一个。

[回款与参考汇率](notes/operations-same-account-handoff.md#ops-funds-card-rates)在演示的在途、本月及上月回款卡上按同一范围列示。键盘聚焦、悬停或点按查看。单笔回款按实际到账时间归月，个人账号不沿用演示汇率。此项晚于 R22。

[全部商品的主图指纹](notes/operations-same-account-handoff.md#ops-fingerprint-status)区分已算、待重算、未算、纯色图。点状态或用键盘聚焦查看说明。下次已获准的商品同步会重新处理旧算法或不完整的缓存。

[侵权商品的判罚来源](notes/operations-same-account-handoff.md#ops-brand-proof)分别列出品牌词范围和工单国家。点「看品牌词来源」查看对应证据，已判罚商品可同时对照自身工单。未同步的商品另标来源。

[R15 解压副本两组自然计时](notes/operations-same-account-handoff.md#ops-r15-timed)已走完 15 小时。实测关页健康同步和进入商品首屏更新七组指标，限本机独立配置。

[按店名查违规](notes/operations-same-account-handoff.md#ops-violation-shop-search)支持店铺原名、备注和店铺编号，按回车应用。点店名进入其他页面，或在店铺信息下方选择「本页只看这家店」。

[R21 本机模拟更新包](notes/operations-same-account-handoff.md#ops-r21-local)用独立目录，端口 18444。下载样表请选择「启动本机店铺操作模拟.cmd」，按窗口中的临时账号登录。只看大盘和资金可选「启动本机运营中心.cmd」。

[违规详情与申诉原值](notes/operations-same-account-handoff.md#ops-violation-advice)在 R21 之后。已核对的代码和状态组合才显示相应处理建议，平台原文单列。插件和配套服务需一起更新并有新读取，旧快照没有相应信息时不补猜。

[资金明细和列表排序](notes/operations-same-account-handoff.md#ops-finance-order)按官网演示核对了表头复位、保证金两张明细表、在途回款和带备注的店名。

[模拟店星轨样表](notes/operations-same-account-handoff.md#ops-sample-sheets)仅供明确启用的本机模拟店。保证金、在途资金、违规记录可按已应用的筛选和排序下载全部匹配页。原站文件格式和范围继续待核。

[列表分页](notes/operations-same-account-handoff.md#ops-list-numbers)已核对八张表，7 页内完整显示，8 页起保留首尾及相邻页。商品与违规列表保留未提交的搜索词。

[R20 更新整包](notes/operations-same-account-handoff.md#ops-r20-local)修正多页同时登录的问题。本机端口 18443。看资金和大盘请运行「启动本机运营中心.cmd」。同账号联测请用「启动本机店铺操作模拟.cmd」。

[首次登录与跨页授权](notes/operations-same-account-handoff.md#ops-login-access)增加等待浏览器确认的提示。等待期间另一页已登录或退出时，旧申请失效，保留先登录的账号。

[R19 更新整包](notes/operations-same-account-handoff.md#ops-r19-local)使用本机 18442 端口。解压后双击「启动本机运营中心.cmd」看资金和大盘。试忽略、移除忽略请用「启动本机店铺操作模拟.cmd」。模拟排期支持核对失联结果。

[同账号查看模拟店](notes/operations-same-account-handoff.md#ops-preview-pair)已核对插件和网页的店铺身份、差评、忽略与还原，以及退出后的访问范围。离线进度页增加 R18 构建点，旧版整包保持原样。

[模拟定时发布](notes/operations-same-account-handoff.md#ops-time-receipts)出现结果待核对时，点「核对排期结果」。刷新列表不会再次提交。此修复在 R18 构建之后。

[R18 本机测试包](notes/operations-same-account-handoff.md#ops-r18-local)可查看店铺搁置时间、评价回复和英国店的保证金及回款。完整解压到新目录，运行「启动本机运营中心.cmd」看访客演示。核对表的[未结依据](notes/operations-inventory.md#verification)同步到离线进度页。

[未结的每一项还缺什么](notes/operations-inventory.md#verification)已按编号列出本机复查范围和需要补充的证据。离线进度页可选「还缺什么」或搜索，展开编号查看。

[用助手查询内置模拟店](notes/operations-read-sample.md)可从大盘待办查到临期、差评、补缴和未同步店铺。沿用只读进程，不连接真实账号。

[保证金和在途资金](notes/operations-same-account-handoff.md#ops-funds-shop-links)支持按唯一店铺编号直达已提取店。站点同号时请从店铺菜单进入。手动选择提取状态后刷新仍保留。

[健康与评价](notes/operations-same-account-handoff.md#ops-review-replies)兼容八种升降序链接。同数差评再按普通率排序。评价按站点去重，区分已全部回复、没有差评、尚未同步和暂时无法确认。

[模拟商品自动读取](notes/operations-same-account-handoff.md#ops-silent-pages)支持预检后读取完整分页，遇到手动操作让位。只在隔离测试提供授权和数据，日常手动读取沿用原入口。

[店铺搁置与标签](notes/operations-same-account-handoff.md#ops-shelf-indicators)在网页显示本次搁置的北京时间。每日限额与二审等违规工单分列提示，按站点核对。插件保留原来折叠和还原后的展示。

[R17 本机更新包与使用说明](notes/operations-same-account-handoff.md#ops-r17-local)可从 R16 对照 19 项变动。含关键词文件预览、品牌国家证据、申诉日期筛选、退款单识别、广告调整历史和模拟视频回执。启动器仅用于本机测试。

[临期与 CSV 筛选](notes/operations-same-account-handoff.md#ops-csv-scope)区分勾选临期和按指定天数查看。网页导出只在给定文件的本机测试中启用，访客、普通服务和插件 Excel 沿用原行为。

[模拟直发和收件箱草稿](notes/operations-same-account-handoff.md#ops-publishing-receipts)支持确认、原编号查回和单条删除。不保存视频、标题或文件名，不对外发布。

[广告模拟修改记录](notes/operations-same-account-handoff.md#ops-ad-receipt-history)按已连接广告户查看日预算、目标和开关的修改前后值。修改结果未知时仍使用原编号核对。未接通投放。

[判罚库与品牌词](notes/operations-same-account-handoff.md#ops-brand-scope)把判罚国家与生效范围分开。在多国提示上悬停、点击或按 Tab 可查看国家。重置保留页长和排序。

[个人词导入](notes/operations-same-account-handoff.md#ops-keyword-import-preview)可粘贴或选择 UTF-8、GBK 的 TXT 和 CSV。先核对有效词、重复、跳过和分批数，确认后再导入。丢失回执要先看列表，避免重复提交。

[退款单读取](notes/operations-same-account-handoff.md#ops-refund-order-keys)兼容可识别的备用列表和一层展开编号。明细冲突时保留上次退款单，退款不自动计为提取。

[R16 本机测试包](notes/operations-same-account-handoff.md#ops-r16-local)含离线核对表、本机演示网页和插件。先完整解压至新目录，再运行「启动本机运营中心.cmd」。更新助手仅用于 R6 到 R15 的独立测试插件，不能更新服务器。

[店铺最近同步](notes/operations-same-account-handoff.md#ops-shop-sync-times)可悬停或聚焦查看北京时间、商品及指标时间。单独的保证金或在途读数不刷新这两类时间。

[健康同步分批及旧版兼容](notes/operations-same-account-handoff.md#ops-health-batch)。新版配对时每批违规和评价合计最多 200 条。中途失败可继续查看上一次完整数据。

[普通差评率及跨店汇总](notes/operations-same-account-handoff.md#ops-window-rates)按完整去重评价计数计算。支持大盘、健康页店群、插件已绑定店铺及原双表导出。商责率单独保留。

[资金概览、币种和补缴筛选](notes/operations-same-account-handoff.md#ops-money-rates)已核对公开演示。以原币合计后折算，列明缺失汇率。本人店铺不使用演示汇率。

[同账号自然计时和带数据升级](notes/operations-same-account-handoff.md#ops-natural-time)已验开发期健康和分项 15 小时、商品 20 小时增量、R15 评分重试和限流恢复。九个旧版副本升级后保留待核对记录。比特 R5 和广州服务未改。

[R15 本机更新包](notes/operations-same-account-handoff.md#ops-r15-local)带 206 项对照页和 Excel。解压打开 `星轨-206项进度对照.html` 即可查看 R8 至本次新完成的 32 项。切到「12 月 16 日 09:34 至 R8」可查当时修改的 52 条未结记录。

[逐版进度核对](notes/operations-same-account-handoff.md#ops-progress-audit)可用 `node tools/operations-progress.mjs` 从本地 Git 生成单文件对照页。选「12 月 16 日 09:34 至 R8」查看当时的 52 项记录更新，或对比 R8 至当前提交。

[已有检测任务的回读](notes/operations-same-account-handoff.md#ops-check-recovery)仅在隔离样本中验证。真实检测与自动重发均未开放，旧任务保留。

[忽略或移除忽略后超时](notes/operations-same-account-handoff.md#ops-ignore-verification)时，先刷新列表确认，避免重复提交。插件会标明旧状态，勾选项可以保留。

[商品单次侵权检测范围](notes/operations-same-account-handoff.md#ops-infringement-scope)在「商品管理 → 待接入工具 → 侵权检测」查看筛选后可检查的商品数。不会提交检测。结果筛选仅用隔离测试回执验证。

[R14 本机更新包](notes/operations-same-account-handoff.md#ops-r14-local)在「启动本机店铺操作模拟.cmd」中新增选品与货源。泰国样例 32 件，按潜力白牌筛到 16 件，再按国内有货筛到 4 件。榜单、报价均为本机样例。

[选品货源明细](notes/operations-same-account-handoff.md#ops-selection-sources)支持本机查看同款数、拿货价、成本和利润。仅验证给定报价，未发出真实查询，也不推算未公开的运费和税。

[本机选品榜单](notes/operations-same-account-handoff.md#ops-selection-list)可在显式启用的网页登录样例中查询九站、查看相邻涨量、筛选白牌与收藏。无真实榜单、汇率或付费查询，原有无样本服务继续显示待接入。

[R13 本机更新包](notes/operations-same-account-handoff.md#ops-r13-local)在「启动本机广告和发布模拟.cmd」中可分别连接模拟广告户和发布账号，从生成记录、资产库和本地文件选片。店铺模拟、访客网页、只读助手与 R12 保持独立。

[发布来源选择](notes/operations-same-account-handoff.md#ops-video-sources)支持本机生成记录、资产库样片与本地文件。平台生成样片在确认页标注 AI 生成。未读取第三方资产，不实际发布。

[广告账户模拟](notes/operations-same-account-handoff.md#ops-ad-connections)可在本机选择一个或多个广告户，按单户断开与重连。模拟规则排除已断开的计划，独立的发布账号不变。未接真实投放。

[发布账号模拟](notes/operations-same-account-handoff.md#ops-publisher-connections)可在本机广告和发布模拟环境中选择预设账号，核对连接、补看数据、断开与资料清理。未接真实 TikTok 授权。

[违规商品明细补查](notes/operations-same-account-handoff.md#ops-penalty-flow)在本机验收中使用预置清单。执行 `node operations-service/acceptance.mjs --penalty` 可复核两店同号与历史工单。普通服务不会发起补查。

[R12 本机测试整包](notes/operations-same-account-handoff.md#ops-r12-local)保留 R11 两个启动入口。新入口 `启动本机店铺操作模拟.cmd` 用临时账号登录后可以改备注、查看 101 条差评并翻页。三个入口一次只开一个，关闭后清空样例。另附独立只读工具。

[用助手查询模拟店](notes/operations-read-sample.md)提供独立的本机 MCP 示例。显式运行 `node operations-service/read-mcp.mjs --sample` 后由客户端通过标准输入输出查询大盘、商品和资金等八组数据。没有网络监听或真实店铺授权。

[健康与评价](notes/operations-same-account-handoff.md#ops-rating-rows)店铺行优先显示商责差评率，普通差评率单独核对。评价明细可切换每页 20、50、100 条。更新后需要一次完整评价同步才有新的去重计数，旧记录继续可查。

[网页店铺备注](notes/operations-same-account-handoff.md#ops-shop-remarks)可在「店铺管理」的店名旁编辑。清空并保存恢复原名。店铺筛选器可按备注找店，星轨不修改卖家后台的店名。此项为 R11 之后的源码更新。

[R11 本机更新包](notes/operations-same-account-handoff.md#ops-r11-local)按 `072320d` 构建。解压到新目录，双击 `启动本机运营中心.cmd` 看[大盘](http://127.0.0.1:18441/tk)，或双击 `启动本机广告和发布模拟.cmd` 试[广告计划](http://127.0.0.1:18441/tk/ads)、商务中心、规则和发视频。一次只开一个，均使用模拟数据。

[本机广告规则](notes/operations-same-account-handoff.md#ops-rules)可从广告计划分配规则组，或在 `/tk/ads/rules` 使用新手模板和保本参数。仅限显式开启广告样例的本机模拟服务。预览不写记录，试运行不修改广告。

[已发布视频转广告](notes/operations-same-account-handoff.md#ops-white-video)需要本机同时开启发布与广告样例。发视频页底部可从模拟发布记录进入新建，先选店与商品，核对白号视频后再确认。没有接入真实投放或发布。

[新建、批建和管理广告素材](notes/operations-same-account-handoff.md#ops-ad-create)仅显式开启本机广告样例后可用。按店选商品、达人授权演练、单视频指标和移除加回均无平台写入。

[商务中心关系](notes/operations-same-account-handoff.md#ops-ads-bc)使用本机广告样例。可查看两个商务中心的广告户、TikTok 号、店铺，按广告户打开计划，区分管理员和普通成员。扫码授权与绑定不会提交。

[已有广告计划模拟调整](notes/operations-same-account-handoff.md#ops-ad-batch)沿用本机广告样例。批量开关、日预算与 ROI 目标均需预览确认。模拟失联后仅核对，不自动重交。未开启广告连接或真实投放。

[广告概览及每日明细](notes/operations-same-account-handoff.md#ops-ads-summary)仅在本机回环模拟服务显式传入 `adsSamples:true` 且网页登录后可用。`node operations-service/acceptance-advertising.mjs` 验证四户五店的日期、币种、计划归属与空状态。普通服务保持原未连接页。

[R10 本机更新包](notes/operations-same-account-handoff.md#ops-r10-local)以 `b6dbbca` 为准。Windows x64 完整解压至新目录，双击 `启动本机运营中心.cmd` 看[本机大盘](http://127.0.0.1:18440/tk)，或开 `启动本机发布模拟.cmd` 试账号分组、选帧、试听、排期和带图统计。一次只开一个入口，均只用模拟数据。

2026-12-16 · [视频音乐试听](notes/operations-same-account-handoff.md#ops-posting-music)使用本机合成音。选曲与音量仅用于本机确认预览，没有接入 TikTok 商用曲库，不生成混音文件。

2026-12-16 · [视频排期、草稿与发布声明](notes/operations-same-account-handoff.md#ops-posting-time)只在本机模拟服务验证。已处理 18 个时区与到期前取消。只保存模拟排期信息，不保存素材，不向 TikTok 投递。

2026-12-16 · [视频统计和带图 Excel](notes/operations-same-account-handoff.md#ops-video-data)已按本机模拟账号验证。支持单账号、全部账号和五列排序。演示数据、封面与链接均为样本，未连接真实账号。

2026-12-16 · [视频标题、话题与封面](notes/operations-same-account-handoff.md#ops-video-preview)已用本机模拟服务验证。文件仅在本机预览及校验传输大小，不持久保存，不上传到外部服务。原站资产库、授权和发布尚未接入。

2026-12-16 · [发布账号分组](notes/operations-same-account-handoff.md#ops-publish-groups)已在本机模拟服务验收。第 198 项覆盖单号资料、筛选、批量设置和发布时选择。普通服务仍显示未连接，真实授权与发布不在本项。

2026-12-16 · [保证金标记及撤销](notes/operations-same-account-handoff.md#ops-deposit-marker)已在回环地址的模拟服务验证。标记不移动资金，公开演示和普通服务不开放写入。第 141 项仍待核实原站回执。

运营中心[第二十批](notes/operations-same-account-handoff.md#ops-shelved-stats)已排除搁置店对在用统计的影响，保留历史、授权及保证金。从大盘可按未同步或超过 30 天未更新进入店铺管理。见[验收记录](notes/ui-acceptance-checklist.md#ops-shelved-stats)。此项在 R9 打包之后。

[R9 本机更新包](notes/operations-same-account-handoff.md#ops-r9-local)以 `79e534d` 为准。解压至新目录，双击 `启动本机运营中心.cmd` 后访问 [本机网页](http://127.0.0.1:18439/tk)。仅限 Windows x64 本机模拟店。云端和原有包保持不变。

运营中心[第十九批](notes/operations-same-account-handoff.md#ops-deposit-fields)完成首页资金表。封店冻结按余额统计，正常店分别核对两类冻结。待补缴金额直接取平台提供的差额。见[验收记录](notes/ui-acceptance-checklist.md#ops-deposit-fields)。

**运营中心第十八批，2026-12-16。** [违规大类和处罚标签](notes/operations-same-account-handoff.md#ops-violation-groups)在大盘、健康、工单和筛选间共用，保留原始文字。累计完成 115 / 206。见[模拟验收](notes/ui-acceptance-checklist.md#ops-violation-groups)。

**运营中心第十七批，2026-12-16。** [待处理和风险](notes/operations-same-account-handoff.md#ops-health-flags)按完整违规明细计算。大盘和店铺管理已按站点区分成长阶段、每日额度、关联二审和当前限单。累计完成 112 / 206，另见[验收记录](notes/ui-acceptance-checklist.md#ops-health-flags)。已交付 R8 不含本批改动。

**2026-12-16 · 运营中心状态核对。** [新增完成 69、72、140、148](notes/operations-phase1-progress.md#review-public-status)。修复未到账记录进入月回款，核对七站申诉状态、普通率排序与保证金抽屉。更新时同步服务和插件。详见[证据与范围](notes/operations-same-account-handoff.md#ops-public-status)及[验证](notes/ui-acceptance-checklist.md#ops-public-status)。

**2026-12-16 · 演示导出提示。** 违规记录和两页资金按访客、已登录无店铺两种情况引导。已绑定账户的网页 CSV 及私服规则仍待核。见[演示边界](notes/operations-same-account-handoff.md#ops-csv-scope)和[验收](notes/ui-acceptance-checklist.md#ops-csv-scope)。

**2026-12-16 · R8 本机测试包。** [启动与升级](notes/operations-same-account-handoff.md#ops-r8-local)和[实包验收](notes/ui-acceptance-checklist.md#ops-r8-local)。网页使用本机 18438，配套扩展为 `0.2.118.8`。R7 仍可单独使用。见[206 项进度变化](notes/operations-inventory.md#r8-progress)。

**2026-12-16 · 健康与评价。** [第十四批](notes/operations-phase1-progress.md#review-health-display)复核健康页的七个演示站点、严重违规与未回复筛选。区分概览和表内差评率。见[交接](notes/operations-same-account-handoff.md#ops-health-display)和[验收](notes/ui-acceptance-checklist.md#ops-health-display)。

**2026-12-16 · 保证金和在途。** 两页对照公开演示复核四项概览、币种表和店铺列表。保证金示例的流水、退款和冻结时分在同一北京日期内保持不变。见[时间与样本](notes/operations-same-account-handoff.md#ops-deposit-day)和[验收](notes/ui-acceptance-checklist.md#ops-deposit-day)。

**2026-12-16 · 首次使用。** 开发版「下载插件」可打开部署时指定的星轨安装页。尚无正式地址，默认继续使用随包插件。详见[配置](operations-service/windows/README.md)、[交接](notes/operations-same-account-handoff.md#ops-first-install)与[验收](notes/ui-acceptance-checklist.md#ops-first-install)。

**2026-12-16 · 保证金演示。** 在开发版「保证金管理」里查看美元冻结合计的说明，可同时核对演示汇总与逐店相加的差额。本人账户沿用原币加总，详见[交接](notes/operations-same-account-handoff.md#ops-freeze-view)和[验收](notes/ui-acceptance-checklist.md#ops-freeze-view)。

**2026-12-16 · 商品同步预检。** 已在隔离服务复核 60 秒后同店多窗口只放行一次，站点切换和旧任务保护见[交接](notes/operations-same-account-handoff.md#ops-product-preflight)及[本机验收](notes/ui-acceptance-checklist.md#ops-product-preflight)。实际商家页继续沿用手动入口。

**2026-12-16 · 同账号并发与定时复验。** 本机五份独立配置并发读写、两份配置满 6 小时重查健康开关。另验商品徽标缓存与受限后的分项恢复，见[进度](notes/operations-phase1-progress.md#review-five)和[验收](notes/ui-acceptance-checklist.md#ops-paired-checks)。实体机联测记录单列。

**2026-12-16 · R7 本机预览和插件测试包。** Windows 64 位整包解压到新目录，双击「启动本机运营中心.cmd」。从「店铺」打开保证金和在途资金。临时账号仅供本机演示。旧版云端网址不随插件更新。见[使用与回退](notes/operations-same-account-handoff.md#ops-money-partial)及[解压验收](notes/ui-acceptance-checklist.md#ops-money-partial)。本版已区分资金首次读取失败、仅有回款和沿用旧明细。

**2026-12-16 · 侵权检测历史，开发版。** 回读时保留旧标题的作废标记和独立主图结论。站点、编号或商品内容不符时，相关单次回执不再触发商品提示。见[交接](notes/operations-same-account-handoff.md#ops-check-receipts)和[验收](notes/ui-acceptance-checklist.md#ops-check-receipts)。只验证本地已有结果，未接在线检测。

**2026-12-16 · 商品页风险徽标，开发版。** 在商品 ID 旁悬停、聚焦或轻触查看原因。按 Tab 进入运营中心链接，Esc 收起。其他设备关闭徽标后，本机下次读到关闭设置就清除已打开页面的提示。见[交接](notes/operations-same-account-handoff.md#ops-badge-clock)与[验收](notes/ui-acceptance-checklist.md#ops-badge-clock)。检测源仍待接入。

**2026-12-16 · 违规记录，开发版。** 勾选「只看临期」可筛出 3 天内仍可申诉的记录。从大盘待办进入按最近截止排序。鼠标停在处罚标签上、键盘聚焦或轻触可看原文，详情保留具体截止时分。见[交接](notes/operations-same-account-handoff.md#ops-violation-list)与[验收](notes/ui-acceptance-checklist.md#ops-violation-list)。

**2026-12-16 · 侵权商品和判罚，开发版。** 选店后可分开看平台判罚和比对提示。点「看违规记录」按站点和商品找历史工单，点「查看详情」直接看一条。演示可并排比对本人商品和品牌词来源。见[交接](notes/operations-same-account-handoff.md#ops-risk-view)与[验收](notes/ui-acceptance-checklist.md#ops-risk-view)。

**2026-12-16 · 健康与评价，开发版。** 打开「详情」按当前列表顺序切店，先看最近五条违规和五条差评，点「看全部」查看其余记录。评价中的主图与晒图支持放大，按 Esc 返回原位置。中好评仍只同步数量。见[交接](notes/operations-same-account-handoff.md#ops-health-detail)与[验收](notes/ui-acceptance-checklist.md#ops-health-detail)。

**2026-12-16 · 保证金和在途明细，开发版。** 在资金页按店名或店码选店。悬停、键盘聚焦或轻触在途金额，可查看该店四项原币金额与同步时间。已按演示核对 8 店、8 币种与 85 笔回款。本人账户缺汇率时保留原币。见[交接](notes/operations-same-account-handoff.md#ops-money-view)、[本机验收](notes/ui-acceptance-checklist.md#ops-money-view)和[配套文件](operations-service/windows/README.md)。

**2026-12-16 · 运营中心选店与统计，开发版。** 在健康和违规页搜索店名或店码即可选店，店铺管理可取消单店范围。健康页统计随筛选变化，违规和管理页上方四卡保留全店数字。三页支持每页 20、50、100 条。已按[原站演示](https://vi.91jiguang.com/tk)核对七店、资金与 42 条违规的分布。见[交接](notes/operations-same-account-handoff.md#ops-shop-scope)和[本机验收](notes/ui-acceptance-checklist.md#ops-shop-scope)。

**2026-12-16 · 商品同步与验证中断，开发版。** 丢失商品完成回执后，核对旧任务和服务给出的到期时间，新一轮完整读取可按时提交。店铺指标遇人工验证时，即使失败通知丢失，也会停下后续读取。见[交接](notes/operations-same-account-handoff.md#ops-sync-receipts)和[本机验收](notes/ui-acceptance-checklist.md#ops-sync-receipts)。

**2026-12-16 · 截流选品，开发版。** 当时先接入泰国站三级类目搜索和多选，开启潜力白牌后显示近期涨量降序。12 月 18 日扩展至[全部九站](notes/operations-same-account-handoff.md#ops-selection-countries)。保留[首次开发交接](notes/operations-same-account-handoff.md#ops-selection-tree)、[验收](notes/ui-acceptance-checklist.md#ops-selection-tree)和[配套文件](operations-service/windows/README.md)。

**2026-12-16 · 违规详情查看被罚商品，开发版。** 违规详情可展示有明确关联的商品标题、编号和主图。已核对未整店同步、多商品与跨站同号的情况。缺少原版线上清单时不会自动补查。见[开发交接](notes/operations-same-account-handoff.md#ops-penalty-link)和[本机验收](notes/ui-acceptance-checklist.md#ops-penalty-link)。

**2026-12-16 · 本机配套复验，开发版。** 一期 38、39、47～57 通过当前插件和服务配套复验，已补长表滚动、返回位置和健康分覆盖说明。两家模拟店用相同商品号验证不同币种的资金明细及商品回读。见[第九批执行进度](notes/operations-phase1-progress.md#review-paired)、[开发交接](notes/operations-same-account-handoff.md#ops-paired-local)和[验收](notes/ui-acceptance-checklist.md#ops-paired-local)。广州与比特 R5 保持原状。

**2026-12-15 · 资金数据复核，开发版。** 沿用原包与已核实的官网行为，修正同币排序、跨月回款缺值、已到账判断、未开户提示、旧流水误判和资金页店铺搜索。真实汇率、标记及导出仍待核实。见[资金交接](notes/operations-same-account-handoff.md#ops-funds-review)和[模拟验收](notes/ui-acceptance-checklist.md#ops-funds-review)。只改本地开发版，未更新联测环境。

**2026-12-15 · 登录后菜单和词库导入，开发版。** 官网访客可见 13 个站内入口，已有账号登录后可见 15 个。星轨已补发布、商务中心、选品筛选和个人词 TXT / CSV 分批导入。选品未接云榜，广告和发布仅核到账号未连接页面。详见[登录后交接](notes/operations-same-account-handoff.md#ops-auth-pages)、[本机验收](notes/ui-acceptance-checklist.md#ops-auth-pages)和[配套文件](operations-service/windows/README.md)。广州及比特 R5 保持原状。

**2026-12-15 · 商品与风控、选品和授权，开发版。** 本机已复核 155～206，联动 105、115 和一期 73、95。商品完整读取可同步至同版服务。已补侵权商品、侵权词库、判罚库与品牌词、销量榜单及国内同款入口。该批依据公开页核对 13 个站内入口。私有检测、广告及视频发布均未接入。见[开发交接](notes/operations-same-account-handoff.md#ops-products)、[本机验收](notes/ui-acceptance-checklist.md#ops-products)和[配套文件](operations-service/windows/README.md)。广州和比特 R5 未更新。

**2026-12-15 · 数据大盘和原五页 96～116、121～126，开发版。** 官网公开演示对照已补双导航、未登录示例、五类待办、店铺盘面、并排资金和差评、风险四图、最近违规及原多店表。普通差评率、二审和商品风险依赖另列。见[开发交接](notes/operations-same-account-handoff.md#ops-dashboard)和[本机验收](notes/ui-acceptance-checklist.md#ops-dashboard)。

**2026-12-15 · 保证金、在途与回款 130～154，开发版。** 配套插件读取已绑定店铺的商品首屏后，网页可从「店铺」进入「保证金管理」「在途资金」，首页可按币种看保证金、定位需补缴的店。人工标记、导出契约及估算汇率来源待核。仅本机模拟，未更新比特 R5、广州或正式包。见[开发交接](notes/operations-same-account-handoff.md#ops-finance)和[本机验收](notes/ui-acceptance-checklist.md#ops-finance)。

**2026-12-15 · 店铺摘要 117～120、127～129，开发版。** 已绑定店铺在插件商品管理读取首屏后，店铺管理可查看链接数、SPS、经营状态和每日上限，点击店名核对各项时间。大盘可筛到有每日上限或限单记录的店铺。成长码含义和双机自然计时待核。资金仅有模拟保存测试。见[开发交接](notes/operations-same-account-handoff.md#ops-shop-summary)和[本机验收](notes/ui-acceptance-checklist.md#ops-shop-summary)。需配套更新服务、网页和插件，未部署或发包。

**2026-12-15 · 运营中心专项第八批 94、95，开发版。** [95 项逐行审查及下一轮顺序](notes/operations-phase1-progress.md#review-95)已更新。修复忽略或关闭统计后旧同步仍能写回、违规明细与总数矛盾导致丢失历史、同毫秒更新漏存的问题。已验证星轨一期菜单的登录边界。极光留存和员工权限仍待核，见[开发交接](notes/operations-same-account-handoff.md#ops-94-95)与[本机验收](notes/ui-acceptance-checklist.md#ops-94-95)。未改动比特 R5 或广州服务。

**2026-12-15 · 运营中心专项第七批 78～85，开发版。** 插件「个人中心」按卖家授权列出已绑定店铺。网页「店铺管理」可以搁置或还原同一授权下的全部站点。搁置后停止待办提醒，保留站点忽略设置和已有记录。解除绑定只在模拟服务开放。已验证星轨网页和插件分别登录、退出和到期。极光未证实的会话规则单列，见[开发交接](notes/operations-same-account-handoff.md#ops-78-85)和[本机验收](notes/ui-acceptance-checklist.md#ops-78-85)。未更新比特端 R5、广州服务或正式包。

**2026-12-15 · 运营中心专项第六批 68～77，开发版。** 差评管理默认按普通差评率降序。没有普通差评率的店铺保留原顺序，仍可手选差评数或商责差评率。扣分违规只按明确返回的状态显示风险。网页将待处理、可申诉和到期提醒分开，记录不全时保留未知。普通差评率等字段的实际来源和商品补查清单仍待核。见[依据及范围](notes/operations-same-account-handoff.md#ops-68-77)与[本机验收](notes/ui-acceptance-checklist.md#ops-68-77)。比特 R5、广州服务和正式版保持原样。

**2026-12-15 · 运营中心模拟联测 R5，专项 03、09～14。** 广州验收入口已配套更新至 `12c0e7e`，保留 R4 原库和回退副本。仅使用 R5 专用插件访问模拟 C、D、E、F 店。C、D 保留原绑定，E、F 用于两端分别首绑。见[当前交接与进度](notes/operations-same-account-handoff.md#ops-03-09-14)、[验收记录](notes/ui-acceptance-checklist.md#ops-03-09-14)。下方此前各批次的部署状态按当时记录保留。未发布正式版。

**2026-12-15 · 运营中心专项 86～93，开发版。** 星轨网页从 `/tk` 进入数据大盘。店铺管理、健康与评价、违规记录可独立打开。30 天内到期的申诉单列 3 天临期，未回复差评先列店铺。无绑定时可查看独立演示。第 90、92 项保留星轨现状，极光规则待核。见[官网依据和配套文件](notes/operations-same-account-handoff.md#ops-86-93)与[本机验收](notes/ui-acceptance-checklist.md#ops-86-93)。未更新试用机或发布包。

**2026-12-15 · 运营中心专项 45～52，开发版。** 扣分违规、差评管理支持混选忽略与整组恢复。店铺列表显示地区名称和相对同步时间，违规页补齐分组比例条与官方建议弹窗。没有勾选时 Excel 按筛选后的原顺序导出。同步区分主请求失败、可选项缺失和限流。见[行为依据、保留项与待核范围](notes/operations-same-account-handoff.md#ops-45-52)。

**2026-12-15 · 运营中心专项 39～44、55、56，开发版。** 打开扣分违规或差评管理先看同账号共享列表，手动选择当前店铺可读取本店。切回同一标签页不会重复检查。手动同步可跳过 15 小时间隔，仍检查账号、统计开关和店铺授权。成功回执显示本次违规条数。详见[同步条件、缓存与配套更新](notes/operations-same-account-handoff.md#ops-39-44)。

**2026-12-15 · 运营中心开发源码，尚未部署。** [极光 v3.3.2 对照表第 35～38 项](notes/operations-same-account-handoff.md#ops-35-38)已将插件登录、网站登录和退出集中到「星轨账户 → 个人中心」。有服务地址时，「店铺管理 → TK运营中心」直接在新标签打开星轨网页 `/tk`。通用版首次未配置地址时先到个人中心。健康统计可在网页「健康与评价」、插件健康页的开启提示或「插件配置」中开启。插件登录不会自动登录网页。下文 R4 和早期测试包沿用各自的流程。

**0.2.118 运营中心联测 R4，未发布。** [插件与配套服务源码包](notes/operations-same-account-handoff.md#r4) · [原包对照及四项私服依赖](notes/operations-same-account-handoff.md#health-p01) · [深浅色实图和验收记录](notes/ui-acceptance-checklist.md#health-p01)。R4 包含 R3 修复、店铺状态、统计范围、跨店中好评计数、问题拆分和导出。新增字段需共享服务和插件配套更新，再由对应店铺同步。计划使用云端验收服务，域名待定。

**0.2.118 运营中心联测 R3，未发布。** 在 R2 基础上修复[妙手任务详情关闭按钮被遮挡](notes/ui-acceptance-checklist.md#task-drawer-r3)。旧环境还有任务正在核验时，请保留原插件，勿卸载或重复采集。

解压到新目录，在独立 Chrome 测试配置加载包内 `dist`。新开空白标签页点击星轨图标，进入「店铺管理 → TK运营中心」。各浏览器使用同一星轨验收地址和账号，先在模拟商家后台开启统计，点击「同步当前店铺」并确认绑定，回到运营中心刷新列表。妙手和多鸿嵌入面板仍只显示对应业务。联测包只安装插件，网页由主机单独提供。见[操作说明和模拟验收](notes/operations-same-account-handoff.md#r2)。

**界面开发**从[星轨 UI 规范 V1](notes/ui-design-system.md)开始，按[四类页面模板与双主题预览](notes/ui-page-templates.md)选取布局，用[验收清单](notes/ui-acceptance-checklist.md)核对改动。开发版已接入公共控件、[妙手商品管理](notes/product-workbench.md#ui-step-7)、[上架管理、任务记录和插件配置](notes/product-workbench.md#ui-step-8)、[TK 商品、商机、违规与差评](notes/ui-coverage.md#step-8-tk)，以及[促销、采集、AI、多鸿及工具页](notes/ui-coverage.md#step-8-rest)。按模块查看 [TK 四页实图](notes/ui-acceptance-checklist.md#step-8-tk)和[其余页面实图与模拟验收](notes/ui-acceptance-checklist.md#step-8-rest)。运营中心跨店服务单独验收。

**本地开发版外观**在「插件配置 → 外观设置」选择浅色、深色或跟随系统，以及标准或紧凑密度。首次使用为浅色、标准。侧栏按钮直接切换到标出的模式。外观在当前浏览器环境自动保存，切换时保留正在填写的内容。此项尚未发布，已有的 0.2.118 采集测试包不含本轮改动。

**工作台 UI 独立体验包**沿用 0.2.118 开发版本。将「星轨-0.2.118-工作台UI体验-整包.zip」解压到新目录，在独立的浏览器测试配置中加载其中的 `dist`，扩展卡片显示「星轨 · 工作台 UI 体验」。按[第二轮操作清单和实图](notes/ui-acceptance-checklist.md#step-8-usability)核对商品折扣、TK 商品与商机、妙手和 AI 页面。保留[秒杀管理](notes/ui-acceptance-checklist.md#flash-v2)流程。仅看界面请在确认页取消。使用模拟数据，避免在真店提交或调用付费生成。原安装目录、更新助手和正式下载保持不变。

## 快速开始

测试本轮采集请使用单独交付的 **0.2.118** 更新包，先看[测试版交接与验收步骤](notes/0.2.106-workbench-refactor-handoff.md#0118-test)。正式版仍可下载 [0.2.116 更新包](https://github.com/Potato33056/personal-tk-assistant/releases/download/v0.2.116/TK-assistant-latest.zip)。两者的 ZIP 文件名相同，按[更新助手说明](tools/更新助手使用说明.md)核对版本。

1. 安装 Node.js 22 或以上，在仓库目录运行 `npm run build`。
2. 在 Chrome 或 Edge 的扩展管理页开启开发者模式，选择「加载已解压的扩展程序」，加载生成的 `dist/`。
3. 登录平台并刷新页面，点击「星轨」圆形入口打开当前页的工作台。第一次在多鸿订单 V6 使用时，可点击浏览器工具栏的星轨图标授予该站点权限。

| 当前页面 | 打开后可以做什么 |
| --- | --- |
| TK 商品管理 | 在悬浮工具条查看已勾选件数，使用曝光、AI 优化和原图下载。工具条可单独收起。 |
| 多鸿订单 V6 | 按单号连续浏览本页订单、备注、留言与六个录单字段。在原行纠正材质，点单号右侧「自动录单」处理整单，或用表头「全选本页」批量录单。 |
| 妙手采集箱 | 开发版进入「商品管理」，可直接切换「妙手采集箱」「工作台商品」「店铺商品」。新建采集首次只采集，按需开启入箱后自动改品。已有商品可单件或勾选改品，待上架商品可再次改品或预览上架。已交付的测试包仍使用「采集箱改品」入口。 |
| 妙手工作台 | 在「上架管理」核对可预览件数，另选目标店铺。要看处理进度，在「任务记录」选择批次，点「任务详情」查看逐件结果和日志。页面外观和 AI 服务在「插件配置」里设置。 |

自动选款先等妙手商品卡查重完成，点击前复核灰标。希音商品详情优先读取页面自带属性，信息不足时再展开描述。同一商品仅修改网址参数且仍在跳转时，点击前最多等 3 秒，稳定后立即重新核对。遇到希音登录或安全验证，在原页面处理。

采集任务以确认进入妙手 TikTok 未发布箱的件数为目标。重复、不符合条件或明确失败的商品释放名额。已确认点击、入箱结果未明的商品保留名额。自动选款提交后，若翻页时箱内总数变化，本轮清单作废，后台重新核验。关掉工作台后，扩展按妙手账号合并核验，发现新入箱记录就按原货源回填原批次。

「仅采集」任务在后台查箱时显示「等待入箱核验」。仍有商品自本次采集操作开始满 5 分钟未核实时，批次提示「待核对」。有后台核验提示的商品仍保留名额，无需再次采集。原任务达到目标后显示「采集完成」，打开的任务详情会随回填结果更新。

按 Esc 先关当前弹窗，再关工作台，返回原页面。多鸿图库支持把设计稿文件夹直接拖入「图库」，也可以点「选择图库目录」后在当前标签页的浏览器侧栏选文件夹。星轨先记住目录，在同步或匹配时才读取本机图片。

当前包含商品管理、商品机会提报和采集、妙手同步、标题与图片工作台、商品图替换、促销、当前店健康及评价读取、原生页面工具，以及「商品工作台」的采集改品、上架管理、订单匹配与推工和任务记录。多鸿支持读单、翻页、匹配预览、逐子单自动录单草稿，以及经确认的生产型号补填与回读。具体范围、源码依据和验收记录见对接说明。

多鸿订单列表和完整草稿共用同一份子单数据。工厂、型号、材质、颜色和图片名称可在列表中直接修改，数量取自该子单的购买数量。「自动录单」按勾选订单生成草稿，保留手动修改的字段。购买规格用 `/` 并列型号时，按原顺序取当前工厂目录里第一个可选项。点「改材质」可对照原图点选，选错可在原行撤销。图片名称优先取多鸿已有图名，缺少图名时取匹配到的本地设计稿文件名并去掉最后的扩展名。详见[列表录单说明](notes/duohong-order-v6-verification.md#0284-列表录单字段)。

- [版本记录](CHANGELOG.md) · [极光 v3.3.2 对齐改动实店验收清单](notes/aurora-3.3.2-real-shop-checklist.md)
- [维护约定](AGENTS.md) · [开发、测试与发布](CONTRIBUTING.md)
- [商品管理与秒杀](notes/product-adapter.md) · [商品机会](notes/opportunity-adapter.md) · [AI 服务接入](notes/ai-providers.md)
- [页面联动](notes/page-integration.md) · [界面覆盖](notes/ui-coverage.md) · [远程更新助手](tools/更新助手使用说明.md)
- [商品工作台：使用、接入与验收规范](notes/product-workbench.md)
- [0.2.61 大数据加载、验证恢复与维护规范](notes/0.2.61-performance-and-recovery.md)
- [多鸿订单 V6 核对及验收](notes/duohong-order-v6-verification.md) · [广墨全材质目录与多鸿录单规范](notes/guangmo-catalog-spec.md)
- [0.2.35 已确认促销差异修复与验收](.trellis/tasks/11-24-business-parity-audit/research/0.2.35-promotion-differences.md) · [全项目审计](.trellis/tasks/11-24-business-parity-audit/research/0.2.34-project-audit.md)
- [0.2.36 活动配置修正与验收](.trellis/tasks/11-24-business-parity-audit/research/0.2.36-activity-config.md)
- [0.2.37 全项目对齐交付表](.trellis/tasks/11-24-business-parity-audit/research/0.2.37-parity-delivery.md) · [更新与实店验收步骤](notes/0.2.37-real-checklist.md)
- [0.2.38 秒杀截图与源码差异修正](.trellis/tasks/11-24-business-parity-audit/research/0.2.38-promotion-parity.md) · [本轮自行验收步骤](notes/0.2.38-real-checklist.md)
- [0.2.39 弹框与促销布局验收](.trellis/tasks/11-24-business-parity-audit/research/0.2.39-dialog-layout.md)
- [0.2.40 主界面与验收步骤](.trellis/tasks/11-24-business-parity-audit/research/0.2.40-workspace-layout.md)
- [0.2.41 自适应布局与验收步骤](.trellis/tasks/11-24-business-parity-audit/research/0.2.41-responsive-layout.md)
- [0.2.42 秒杀宽屏验收](.trellis/tasks/11-24-business-parity-audit/research/0.2.42-promotion-wide-layout.md)
- [0.2.43 秒杀墨绿预览对齐](.trellis/tasks/11-24-business-parity-audit/research/0.2.43-flash-mint-workspace.md)
- [0.2.44 浅色电商布局与自适应验收](.trellis/tasks/11-24-business-parity-audit/research/0.2.44-commerce-layout.md)
- [0.2.45 商品表头、商品机会和窄屏样式验收](.trellis/tasks/11-24-business-parity-audit/research/0.2.45-commerce-layout-review.md)
- [0.2.46 批量 SKU 源码核对和验收](.trellis/tasks/11-24-business-parity-audit/research/0.2.46-sku-editor-parity.md)
- [0.2.47 SKU 优惠输入交互](.trellis/tasks/11-24-business-parity-audit/research/0.2.47-sku-input-clicks.md)
- [0.2.48 SKU 价格模式下拉](.trellis/tasks/11-24-business-parity-audit/research/0.2.48-sku-price-mode-popup.md)
- [0.2.49 页面控件源码审计](.trellis/tasks/11-24-business-parity-audit/research/0.2.49-control-audit.md)
- [0.2.50 商品筛选操作与实店复测步骤](notes/product-adapter.md#0250-商品筛选与曝光筛选)
- [0.2.51 桌面鼠标操作验收](.trellis/tasks/11-24-business-parity-audit/research/0.2.51-desktop-pointer.md)

## 立即试用界面与 AI

Windows 下双击 `启动试用.cmd`，浏览器打开 `http://127.0.0.1:4320/app.html`。也可先运行 `npm run build`，再运行 `npm start`。本地服务只监听本机。

不再试用时双击 `停止试用.cmd`，只停止本工程启动的本地服务。

1. 在“插件配置”选择服务商，填写其基础地址、Key 和实际可用的文字/图片模型 ID。官方 OpenAI 基础地址为 `https://api.openai.com/v1`；网关填写自己的协议基础地址，不填完整的生成端点。
2. 保存后可“获取模型列表”，此操作不发起生成。支持手动填写模型 ID，模型列表不等于每个模型都支持图片。
3. “AI 智能体”的自由创作及九种图片工作流使用自己的图片服务。原参考图、市场语言、数量和选项分别映射为实际请求；任务记录保存在当前浏览器。商品标题、妙手标题／图片及美客多标题／详情也使用这份本人配置。

文字支持 OpenAI Responses、OpenAI 兼容、Claude、Gemini；图片支持 OpenAI Images 和 Gemini Interactions。兼容图片接口需在配置中明确启用，并由网关实际支持。DeepSeek、百炼、Kimi、GLM 提供文字预设，图片不能仅通过改模型名启用。部分旧网关的 multipart 图片编辑协议尚未适配。

Key 只在本次浏览器会话生效，并绑定所选协议和完整 API 基础地址。修改服务地址时需填写对应 Key；模型列表查不到也可保存手填模型 ID。0.2.29 及更早版本在首次升级后需重新填写 Key。

商品工作台的机型资料默认自动获取，可查看官方来源、核对时间并更新资料，已有手工清单继续兼容。改品店铺按妙手别名显示，以实际店铺 ID 定位。详见 [自动机型与店铺名称说明](notes/0.2.103-auto-models-shops.md)。

## 在真实商家页面读取商品

本地试用页不能读取另一浏览器标签的登录态。需要加载扩展：

1. Chrome 打开 `chrome://extensions/`；Edge 打开 `edge://extensions/`，开启“开发者模式”。
2. 点击“加载已解压的扩展程序”，选择本工程的 `dist` 文件夹。不要选择原极光安装目录，也不要选择项目上一级目录。
3. 打开并登录自己的 TikTok Shop 商家后台。更新后刷新当前商家页面，首页和商品管理页都可以使用。
4. 点击网页内自动出现的“星轨”浮动入口，打开右侧面板。进入商品管理时自动读取第一页商品。浏览器工具栏仅作为备用入口。

这是 Chrome 官方支持的本地开发加载方式：[加载未打包扩展](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)。扩展安装后访问原有页面须刷新，才能运行 `document_start` 内容脚本。

商品列表接口默认每批 50 条，可在插件配置改为 100 条。面板每页可显示 50、100、500 或 1000 条。当前页和可见指标优先，两路继续读取其余数据；未知指标保持空值。再次打开时，核验店铺身份后先显示该店缓存，同时分页重新核对内容；数量相同的完整缓存保留到新数据完整后替换，数量变化或部分缓存按新读取进度切换视图。列表每次最多挂载 24 行，筛选、排序、勾选和导出使用已读数据。切换页面、店铺或已观察到的地区后，旧面板和旧请求会失效，请从网页内入口重新打开。

商品管理默认指标顺序为总曝光、商品卡点击率、浏览次数、销量。“列”中有23个原指标，至少保留4项。曝光筛选有20个独立原条件，率按百分比比较，缺失值按空值处理。CSV沿用原版27个字段，包括视频订单数等与表头不同的导出字段。点击数据导出，有勾选时导出勾选项，否则导出已加载的全店商品。长 ID 以原字符串输出，表格软件打开 CSV 时可能采用其自动数字格式。

商品行“优化激活 → 选择 AI优化标题 → 确认并继续”进入原多商品标题工作台，支持生成、重新生成、批量修改、移出和继续。原行内“立即修改”只打开普通商家编辑页；批量修改单独执行实际写回。官方建议按原注册编辑页流程处理合规选项、尺码表、原产地、建议和更新，不在普通手工编辑页自动运行。真实写入待本人验收。

商家商品页的“显示AI优化”只展开配置；四个原开关、市场、条件自定义指令和齿轮配置独立保存。“开始优化页面商品”才运行，未勾选时按原条件逐页处理，已勾选时只处理勾选商品。选择本人 AI 且关闭官方 AI 时才调用付费文字服务。

## 当前可用范围

在已登录的商家后台点击网页里的“星轨”，从左侧菜单进入“商品机会”。面板按当前店铺显示原版地区类型，默认选择第一项。导出按控件当前的名称、类目和类型逐页读取。CSV 的提报状态沿用原版字段规则。接口要求验证时，在商家页面完成后点击“重试”。详情见 [商品机会对接说明](notes/opportunity-adapter.md)。

0.2.31 店内匹配预览的操作步骤和回传模板见[实店验收单](notes/opportunity-real-shop-checklist.md)。列表读取已确认；实店截图已回证同类目预览首屏，显示 524 件候选、1/27 页。实际翻页、商品数据抽查和店铺切换仍待验收。

| 模块 | 当前状态 |
| --- | --- |
| 14个原主功能入口 | 逐项对照及本轮交付范围见 0.2.37 交付表；私有服务依赖单列 |
| 商品工作台 | 采集改品、上架管理和任务记录在扩展内运行；实店采集、付费 AI、ERP 保存和上架另验，见专项规范 |
| 订单匹配与推工 | 复用已登录的多鸿订单 V6 标签读取、切换状态和翻页。可在列表逐条或勾选录单、就地核对材质，打开完整草稿匹配本地设计稿。型号补填与回读仍可使用，原生图库关联与推工待接入 |
| 固定导航、顶部、独立滚动与表头 | 已接通；导航过长在导航内滚动，收起/展开按钮始终可用 |
| 自动网页入口及页面工具 | 原路由、九项显示开关；商品勾选／曝光／优化、机会原生提报、合规编辑、活动结束、榜单、视频、达人、妙手和美客多工具已接通对应本地流程 |
| 商品读取与指标 | 已在模拟商家首页和商品管理页联调，通过店铺身份和地区映射或已有列表上下文取数，真实店铺待复测 |
| 商品机会 | 实店列表及同类目预览首屏保留原回证；支持原筛选导出、类型配置、全店提报、七天本地结果、1688／Amazon 采集与标记。原生页面工具另接原弹窗、翻页、筛选和提交；实际写入与翻页待验 |
| 秒杀管理 | 泰国店铺截图已确认读取。提供原“查看店铺活动”和“全店／筛选后全部／(N)个创建秒杀活动”入口，按原流程确认后创建。支持查询、类目、同步、排除恢复、分组、SKU 设置及注意事项。新版交互和真实创建待实店验收 |
| 商品折扣 | 独立起止时间、SKU 折扣、每 SKU 总限购及每商品客户限购。独立创建请求及结果已接通，真实创建待验收 |
| 扣分违规／差评管理 | 当前店真实商家接口、原筛选、明细及双表 XLSX 已接；作者绑定多店汇总、启用／忽略／云同步仍依赖私有服务 |
| 汇率计算 | 使用原版公共汇率来源，支持双向换算、近 7／30 天走势及计算历史 |
| 跨境资源 | 原外链、插件内图片工作流及生成结果选择商品／位置后替换已接；第三方网站本身的服务另验 |
| 跨境热卖 | 通过原版 1688 货盘地址内嵌，真实货盘加载待验收 |
| 筛选、排序、列选择、勾选、分页与CSV | 在已加载的全店商品上运行，翻页时清除本页勾选 |
| 自有AI配置、模型列表、标题预览 | 已实现协议适配，待本人真实Key验收 |
| 图片生成／编辑 | 自由创作、原九种工作流及每款独立参考图；Gemini 多张工作流按实际单张协议逐次调用，不猜数量字段；实际能力与费用需本人验 |
| 商品 AI 图片优化 | 单商品或按本页、勾选批量读取主图、规格图和详情图。确认后交由本人配置的图片服务，记录每件结果 |
| 下载商品原图 | 按商品打包主图和 SKU 图，支持重试未完成项。真实图片 CDN 待验收 |
| 采集管理 | 两种货源本地记录、搜索／分页／导出／删除、ERP 登录检查、同步妙手、成功后保留或删除及回执恢复 |
| 妙手／美客多原生页 | 原列表、过滤、导出、重复处理和原可见编辑；本人 AI 输出与实际 ERP 保存。多店范围按原规则选择，真实 ERP 操作待验 |
| 原作者云端榜单、词库、素材、侵权、CRM 等 | 具体私有 API／未分发远程前端见交付表；本地已能完成的部分单独恢复，不以空结果冒充 |
| 更新动态 | 显示随扩展发布的星轨版本记录 |

原业务内容来源与缺口见 [界面覆盖](notes/ui-coverage.md)。本地 HTTP 代理服务本机试用。扩展中的 AI 请求直接发送到本人配置的服务。

0.2.35／36 的活动配置修复继续保留。0.2.37 补齐其余可从本地源码确认的业务；0.2.38 按截图继续修正促销列表、筛选、进度、SKU 和并行读取。未知写入／生成结果会保存实际待核对记录并停止，核对后才能继续；不会因重载自动重发。原作者账号、云数据和未提供的本人视频协议仍未恢复，实店验收继续独立进行。

## 构建与检查

运行 `npm run build` 生成 `dist/`，运行 `npm test` 执行离线测试。构建和离线测试无需安装 npm 依赖。浏览器模拟和源码对照的设置见 [开发、测试与发布](CONTRIBUTING.md)。

### 更新另一台 Windows 电脑

首次按 [更新助手使用说明](tools/更新助手使用说明.md) 准备远程电脑的助手目录。将目标版本的 `TK-assistant-latest.zip` 放在远程电脑的 `更新助手.cmd` 旁边。双击助手更新，再到浏览器扩展管理页点「重新加载」。本次测试用已校验的 0.2.118 ZIP，仓库根目录保留正式版文件。

已有共享或同步文件夹的电脑可以用 `-SharedFolder` 指定更新包目录。

测试报告在本机生成于 `reports/`。真实店铺与付费 AI 的验收单独记录。
