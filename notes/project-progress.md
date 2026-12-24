# 星轨项目进度总表

**2026-12-23 · 第八阶段广州升级与 .41 交付完成。** 第七阶段已本地提交 `8adb8d3`。[广州原址升级及回退](operations-same-account-handoff.md#ops-tabless-live-1223)保留原数据和隔离。公网及原址升级模拟通过，[验收清单](ui-acceptance-checklist.md#ops-tabless-live-1223)列明真店上报、非零未读、多角色和长测边界。未操作比特或代装扩展。

**2026-12-23 · 第七阶段关页复测两项通过。** [资金与经营修复](operations-same-account-handoff.md#ops-tabless-recheck-1223)已在泰国测试店验证。资金四项完整，5 件商品均按编号匹配并取得有效指标。见[复测边界](ui-acceptance-checklist.md#ops-tabless-recheck-1223)。待核的非零未读、多角色、多店及长测仍保留，未进入广州上线阶段。

**2026-12-23 · 无商家页自动同步第七阶段部分验证。** 第六阶段已提交 `80feadd`。[泰国测试店关页实测](operations-same-account-handoff.md#ops-tabless-field-1223)两次未读为零，保证金与商品总数对上官方页面。资金调整和商品经营仍有缺口，[验收记录](ui-acceptance-checklist.md#ops-tabless-field-1223)列明待核范围。未进入第八阶段。

**2026-12-23 · 无商家页自动同步第六阶段本地验收通过。** 第五阶段已提交 `c981549`。已修复 .40 覆盖后旧后台识别问题。[综合模拟](operations-same-account-handoff.md#ops-tabless-integration-1223)复核同店去重、回执补查、未读联动及原址升级回退。[验收记录](ui-acceptance-checklist.md#ops-tabless-integration-1223)列出模拟边界。尚未进入第七阶段测试店实证。

**2026-12-23 · 无商家页自动同步第五阶段完成本地模拟。** 第四阶段已提交 `1c9d76f`。关闭商家页后可在后台核对[商品目录与商品经营](operations-same-account-handoff.md#ops-tabless-products-1223)。[验收记录](ui-acceptance-checklist.md#ops-tabless-products-1223)列明规模边界、回执恢复与未实测项目。下一阶段为本地综合验收。

**2026-12-23 · 无商家页自动同步第四阶段完成本地模拟。** 第三阶段已提交 `1930ac4`。登录后可在后台采集[健康、摘要和财务](operations-same-account-handoff.md#ops-tabless-finance-1223)。[验收记录](ui-acceptance-checklist.md#ops-tabless-finance-1223)单列模拟范围与未实测项目。第五阶段继续商品目录和经营。

**2026-12-23 · 无商家页自动同步第三阶段完成本地模拟。** 第二阶段已提交 `9357a55`。客户未读数已接入独立调度、[大盘提醒与店铺筛选](operations-same-account-handoff.md#ops-unread-local-1223)，见[验收结果和限制](ui-acceptance-checklist.md#ops-unread-local-1223)。第四阶段再处理健康、摘要与财务。

**2026-12-23 · 无商家页自动同步第二阶段已完成本地模拟。** 登录首轮、同店多配置协调、关页验店、回执恢复和短任务优先已通过[本地验收](ui-acceptance-checklist.md#ops-tabless-scheduling-1223)。[交接与后续范围](operations-same-account-handoff.md#ops-tabless-scheduling-1223)。线上和交付扩展仍为 .40。

**2026-12-23 · 店型补报已升级广州，完整扩展 0.2.118.40 已交付。** 本地提交 `6005ccd`。数据库副本及 112 份网页资源核验通过。未操作比特，原有保证金失败记录需等对应浏览器更新并有效上报。见[交付与回退](operations-same-account-handoff.md#ops-deposit-type-live-1223)和[验收](ui-acceptance-checklist.md#ops-deposit-type-live-1223)。

**2026-12-23 · .39 保证金店型漏报已在本地修复。** 同店后续确认的店型随授权任务补报，免缴后停止保证金重试。店型待确认、权限不足及请求失败分别提示。见[交接](operations-same-account-handoff.md#ops-deposit-type-receipt-1223)与[验收](ui-acceptance-checklist.md#ops-deposit-type-receipt-1223)。未更新广州或交付包。

**2026-12-23 · 保证金按店型处理已升级广州并交付完整扩展 0.2.118.39。** 应用提交 `6b74f1e`。原库副本、线上服务和公网资源复验通过。未操作比特，历史店铺等待新插件上报店型。见[交付与回退](operations-same-account-handoff.md#ops-local-deposit-live-1223)和[线上与模拟验收](ui-acceptance-checklist.md#ops-local-deposit-live-1223)。

**2026-12-22 · 本土店和跨境店保证金分流，本地完成。** 已确认的本土店保留展示，跳过保证金采集、补读和异常统计。跨境店照常处理，两个店型的账单与回款不变。见[实现与旧店铺识别](operations-same-account-handoff.md#ops-local-deposit-1222)和[本地验收](ui-acceptance-checklist.md#ops-local-deposit-1222)。广州和已交付扩展保持原状。

**2026-12-22 · 绑定后漏同步修复，本地完成。** 复现旧的未绑定结果晚到、缺失顶层文档标识、身份复核短暂失败和两批之间后台中断。插件分开提示健康回执与资金等结果，增加[自动补查](operations-same-account-handoff.md#ops-health-followup-1222)。[本地模拟验收](ui-acceptance-checklist.md#ops-health-followup-1222)通过，未更新线上服务或已交付扩展。

**2026-12-22 · 广州独立取价第三步。** `d384f71` 已在广州[原址切换](operations-same-account-handoff.md#ops-fx-live-1222)，保留原业务数据和主服务网络隔离。独立任务、冷备和公网资源通过核对。[正式网页登录后的汇率、估值与自动恢复](ui-acceptance-checklist.md#ops-fx-live-1222)均已通过。未更新扩展，未操作比特。

**2026-12-22 · 独立取价第二步已在本地完成。** 正式运营中心的回环网络限制阻止直接访问外部行情。已实现[独立任务与只读缓存](operations-same-account-handoff.md#ops-fx-worker-1222)、[分币种有效期与失败重试](operations-inventory.md#ops-fx-worker-1222)及异常提示。[本地验证](ui-acceptance-checklist.md#ops-fx-worker-1222)与线上验收分开。广州仍是 .37，未改服务器、比特或扩展，待授权后再部署并核对正式登录态。

**2026-12-22 · 广州 0.2.118.37 已交付。** [账单四项核验和错误定位](operations-inventory.md#ops-funds-fx-1222)及 [fxapi.app 参考汇率](operations-same-account-handoff.md#ops-funds-fx-1222)已通过[本地及广州验收](ui-acceptance-checklist.md#ops-funds-fx-1222)。服务直接查价，无需浏览器。未操作比特或真实店铺。泰国真店摘要缺项的具体原因仍需依据新版同步结果判断。

**2026-12-22 · 自动同步第八阶段。** 广州日用服务已更新至 `c80d279`，原账号和原库保留。[线上复核与完整扩展验包](ui-acceptance-checklist.md#ops-auto-eight-1222)通过，本地已交付 `0.2.118.36`，见[发布、备份和回退记录](operations-same-account-handoff.md#ops-auto-eight-1222)和[适用范围](operations-inventory.md#ops-auto-eight-1222)。未操作比特、真店或 TUN，用户各浏览器配置尚未由本次操作更新，实体机长测留最后。

**2026-12-22 · 自动同步第七阶段。** 以 `9f6b22b` 为基线，[多配置、登录自动同步、断网、切店与旧版升级模拟](ui-acceptance-checklist.md#ops-auto-seven-1222)已在本地完成。修复切店漏触发、后台中断与回执恢复、旧版登录协商和同址旧后台识别问题。见[适用范围](operations-inventory.md#ops-auto-seven-1222)与[升级交接](operations-same-account-handoff.md#ops-auto-seven-1222)。未改广州、比特和正式交付包，真实环境验证与长测另行安排。

**2026-12-22 · 自动同步第六阶段。** 第四、第五阶段已合并本地提交 `fcd05d5`。第六阶段在本地完成[星轨自有入口替换和历史兼容](operations-same-account-handoff.md#ops-auto-six-1222)。[数据来源](operations-inventory.md#ops-auto-six-1222)和[模拟验收](ui-acceptance-checklist.md#ops-auto-six-1222)区分自备清单、商家榜、图片工具及尚未接通的服务。未改广州、比特或正式交付包。后续仍需跨配置、故障恢复和旧版升级专项验证，实体机长测留最后。

**2026-12-22 · 自动同步第五阶段。** 本地已接入[商品经营、库存、关联促销及独立重试](operations-same-account-handoff.md#ops-auto-five-1222)，[梳理 D13～D24 真实来源和范围](operations-inventory.md#ops-auto-five-1222)。[本地模拟验收](ui-acceptance-checklist.md#ops-auto-five-1222)与真实店铺分开记录。未连接广州或比特，未改已交付包。第六阶段处理自有入口替换和旧数据兼容。

**2026-12-21 · 自动同步第四阶段。** 第三阶段本地提交 `cebb9db`。[独立财务、经营采集和分项退避](operations-same-account-handoff.md#ops-auto-four-1221)已完成[本地模拟](ui-acceptance-checklist.md#ops-auto-four-1221)。第五阶段再核对商品经营字段、日期和关联来源 D13～D24。未申请官方接口、连接真店、发布广州或安装至比特。

**2026-12-21 · 自动同步第三阶段。** 第二阶段本地提交 `06b51e1`。[登录后检查已授权店铺、合并同店任务、查询未确认回执](operations-same-account-handoff.md#ops-auto-three-1221)已完成[本地模拟](ui-acceptance-checklist.md#ops-auto-three-1221)。独立财务采集与分项重试留在第四阶段。未发布至广州，未安装至比特。

**2026-12-21 · 自动同步第二阶段。** [本地改动与边界](operations-same-account-handoff.md#ops-auto-two-1221)覆盖运营大盘、健康评价、商品检测范围和财务读数。[验收记录](ui-acceptance-checklist.md#ops-auto-two-1221)使用模拟店。未启动全量自动同步，未部署或更新已交付扩展，未操作比特。

**2026-12-21 · 广州运营网页。** [访客演示与账号数据已分开](operations-same-account-handoff.md#ops-guest-1221)。登录后无绑定时显示空列表与绑定引导，有店时仅显示账号数据。已核验公网内容，完整扩展无需更换。

**2026-12-21 · 广州阶段七。** [预设广州地址的完整扩展 0.2.118.35 与安装说明](operations-same-account-handoff.md#ops-gz-seven-1221)已在本机交付。313 个文件与阶段六一致。[解压加载、R5 和 R34 副本升级](ui-acceptance-checklist.md#ops-gz-seven-1221)通过，保留模拟任务与待核回执。未在比特或用户配置安装。实体双机短测与最后的长测待安排。

**2026-12-21 · 广州阶段六。** [完整扩展公网模拟店验收](ui-acceptance-checklist.md#ops-gz-six-1221)通过。两份独立配置验证授权、登录、绑定、健康、商品及资金同步，重启后读回健康历史。[已切回日用库](operations-same-account-handoff.md#ops-gz-six-1221)，原账号和空概览正常。待阶段七交付，实体机长测留最后。未操作比特或真店。

**2026-12-21 · 广州阶段三至五。** [新版已在原入口上线](operations-same-account-handoff.md#ops-gz-live-1221)。原账号可登录，业务库独立初始化。公网 112 个内容校验通过。比特、正式扩展交付、双机短测及实体机长测未执行。01～36 及运营专项原有编号和统计不变。

**2026-12-21 · 广州 R5 本地升级。** [整合与恢复演练](operations-same-account-handoff.md#ops-gz-r5-local)完成阶段一、二。保留商品工作台及 04、19、27 原记录，模拟任务完成 2/3，余 1 待核。真实历史未处理。专项进度仍为自用 185/206、原版核对 147/206。广州和比特未动。

**2026-12-19 · 运营中心。** [本机音视频与自备表格](operations-same-account-handoff.md#ops-local-15)完成自用第 200 项，工单、选品和报价支持 CSV，修复模拟广告日志隔离与排期到点取消。自用 185/206，余 14 项外部依赖及 7 项长测。原版核对 147/206，R34 和 R5 均未更新。

**2026-12-19 · R34。** [完整扩展与运营中心配套服务](operations-same-account-handoff.md#ops-r34-package)整合 `d8dc4f2` 和 `3b73108`，工作台与 R33 同版。更新助手回退、独立自用库与 8 店模拟入口已验。参见[使用说明](operations-portable-kit.md#r34)。

**2026-12-19 · 运营中心。** [自有 AI 初筛](operations-same-account-handoff.md#ops-ai-159)完成自用 159、166、167。第 179、181 项补齐缺报价时的利润试算与导出。自用 184/206，余 15 项外部依赖及 7 项长测，原版核对仍为 147/206。

**2026-12-19 · 运营中心。** [18 项配合顺序](operations-same-account-handoff.md#ops-inputs-18)按六组来源列出。工单支持按已有待补清单自动配对详情。自用 181/206，原版 147/206，长测另排。

**2026-12-19 · 运营中心专项。** [星轨自用 52 项](operations-same-account-handoff.md#ops-personal-52)按自用标准通过 34 项，余 18 项涉及外部数据、执行或平台权限，另留 7 项长测。自用合计 181/206，原版核对仍为 147/206。见[编号与依据](operations-personal.md)。

**2026-12-19 · 运营中心专项。** [逐项复核 59 项](operations-same-account-handoff.md#ops-offline-verification)后，12 项补了已核实的行为和本机修复。另 40 项仍缺来源、规则、文件或授权，7 项留到实体机联测。本轮无新增整项完成，累计 147/206。

**2026-12-19 · 运营中心专项 163、164、172、176。** [选品和判罚来源](operations-same-account-handoff.md#ops-choice-proofs)补齐网页和插件的本页取消勾选，区分判罚工单、品牌词来源和无标题记录。

**2026-12-19 · 运营中心专项 190、193。** [模拟规则冲突](operations-same-account-handoff.md#ops-rule-conflicts)按广告户、计划和不同视频核对预计剔除后的可用条数。预览不写记录，试运行不修改计划。

**2026-12-19 · 总表 32。** [词库与品牌判罚依据](operations-same-account-handoff.md#ops-library-evidence)在新建模拟库中保留本人词的审核说明和判罚国家。未明确范围的记录不再遮挡同名分国词。原站全局审核和提取规则仍待核实。

**2026-12-19 · 总表 29。** [首页首次使用](operations-same-account-handoff.md#ops-first-use-complete)核到首家模拟店。空店商品页可回到演示，取消绑定不会写店。正式下载地址和浏览器人工安装仍见[发布验收](ui-acceptance-checklist.md#ops-install-release)。

**2026-12-19 · 总表 30。** [商品同步预检](operations-same-account-handoff.md#ops-preflight-timing)用原版函数区分空结果和请求异常。读取手动任务时换账号、授权或站点会终止原先的预检。

**2026-12-19 · 总表 30、32、33。** [检测摘要和商品风险提示](operations-same-account-handoff.md#ops-badge-readback)核对读到一半跨过 24 小时、写不进缓存和切换页面时的结果。沿用原版复查时间。

**2026-12-19 · 总表 29、33。** [退款和回款](operations-same-account-handoff.md#ops-finance-coverage)核对重复单号和覆盖时间。模拟退款缺单时保留上次结果，回款读满十页仍可用已确认的页尾时间。

**2026-12-19 · 总表 30、32、33。** [自店判罚](operations-same-account-handoff.md#ops-penalty-list)在有明确工单和商品关系时先显示商品号，图文随后补齐，不要求先同步在售清单。原站清单来源待核。

**2026-12-19 · 总表 33。** [网页和只读查询](operations-same-account-handoff.md#ops-read-evidence)已统一工单与商品的关联，补验待办、健康排序与同步时间。第 113～116 批共核对 19 个未结项和 4 个关联项。完成 146/206，长测留到最后。

**2026-12-19 · 总表 33。** [多窗口发布记录和排期](operations-same-account-handoff.md#ops-publish-history)在模拟删除和取消后拦截旧列表，重连后须按当前账号操作。仅本机验证。完成 146/206。

**2026-12-19 · 总表 33。** [广告操作记录](operations-same-account-handoff.md#ops-ad-history)补齐模拟计划和素材入口。可分户核对修改前后值，视频已受理和已生效分别记录。平台权限与回执仍待验。完成 146/206。

**2026-12-19 · 总表 29、30、33。** [店铺搁置与解绑核对](operations-same-account-handoff.md#ops-grant-receipt)已修复多窗口误报、迟到的旧数据与重登后原确认沿用。模拟解绑丢失回执可按原申请查回。未开放正式解绑。完成 146/206。

**2026-12-18 · 总表 17、18、33。** [插件销量榜与网页选品](operations-same-account-handoff.md#ops-ranking-panel)可共用本机模拟榜单、收藏和货源。无需额外登录网页即可预览样例。R33 之后的源码，未更新安装包和云端。仍为 146/206。

**2026-12-18 · 总表 29、30。** [保证金退款、单笔汇率与同一时间更新](operations-same-account-handoff.md#ops-finance-pages)。退款重复后不多翻页，旧明细、标记和撤销会检查同一毫秒内的金额变化。仅本机模拟。完成 146/206，R33 后的源码。

**2026-12-18 · 总表 14、30、32、33。** [R33 完整扩展更新与本机模拟](operations-portable-kit.md#r33-extension)。工作台整页匹配和备注筛选已并入扩展 0.2.118.33。R32 升级、回退和待核对任务保留通过。[分支与验收记录](operations-same-account-handoff.md#ops-r33-portable)。专项完成 146/206，长测留到最后。

**2026-12-18 · 总表 30、32。** [主图和检测任务归属](operations-same-account-handoff.md#ops-risk-task-scope)。商品、店铺或账号不符的旧检测不再触发同款提醒，保留独立处罚与已知缓存。统一星轨全局品牌词。未接实际检测，专项完成 146/206。

**2026-12-18 · 总表 14、33。** [九站类目和个人使用](operations-same-account-handoff.md#ops-selection-countries)。九站按可见类目独立筛选和清空。星轨本机选品及只读助手不限次数。个人自用暂不做会员、计费和商业授权。原站收藏、导出和真实授权另核。专项 146/206。

**2026-12-18 · 总表 02、07、08、29。** [运营中心同站判罚商品反查](operations-same-account-handoff.md#ops-penalty-links-check)修复后续工单有商品号、没有补查图片时丢入口的问题。错站图文不能进入搜索或详情。三处官网空账号导出只见引导。模拟验收完成，专项 146/206，真实清单和原版文件待核。

**2026-12-18 · 总表 02、07、08、29。** [运营中心健康卡和明细范围](operations-same-account-handoff.md#ops-health-link-scope)按用户决定保留筛选，修复封店漏掉未回复、严重店铺分组和历史页签。模拟样表复核单店、分组及跨页导出。专项 146/206，长测仍留到最后。

**2026-12-18 · 总表 02、29。** [跨机回款与最终验收](operations-same-account-handoff.md#ops-metrics-observed)确认 129 的分项观察时间和旧值保护。运营中心完成 146/206。用户要求将全部长测推至最终验收，本轮主机与临时入口已停止。09、10、40、41、43、128 保留待验证。

**2026-12-18 · 总表 17、19、27、29、30、32、33。** [R32 工作台与运营中心](operations-same-account-handoff.md#ops-r32-portable)整合商品分支 3f8634a，复核数字尾号旧单及双行旧单。两种 R31 完整 ZIP 均可在离线更新页生成同一份 R32。保留工作台直达、待核对记录和 R31 版本。

**2026-12-18 · 总表 02、07、17、29、33。** [原包计时函数对照](operations-same-account-handoff.md#ops-clock-reference)核对 09、10、40、43、128、129。六个新用例与原包结果一致。真实时长和跨机证据另计。

**2026-12-18 · 总表 17、19、27、29、30、32、33 的整合体验。** [双行旧单练习](operations-same-account-handoff.md#ops-legacy-order-practice)沿用 R31 商品工作台的匹配、保存与待补齐流程。单文件离线演练，不动七张原样例或业务分支。未改变 206 项统计。

**2026-12-18 · 总表 17、19、27、29、30、32、33。** [R31 启动入口修订](operations-same-account-handoff.md#ops-preview-navigation)从工作台直达已登录的本机模拟网站，保留主动插件登录和退出边界。补充入口不覆盖原文件。记录工作台的新只读观察 5b6aec7，程序与 522921a 一致。

**2026-12-18 · 总表 17、19、27、29、30、32、33。** [R31 离线体验包](operations-same-account-handoff.md#ops-r31-portable)合并商品工作台 522921a 和运营中心 f631cfc。双击一次打开两个模块，保留旧单三步图解和 R30 回退副本。已复验双行旧单、网页 15 页和 R29、R30 升降级。仍按模拟验收登记。

**2026-12-18 · 总表 17、19、27、29、30、32、33。** [R30 本地整合源码](operations-same-account-handoff.md#ops-r30-source)保存在 codex/operations-workbench-r30 的 ec815c5。保留原工作区和两个开发分支，未推送。以此为 R30 回退点，后续工作台修复另验。

**2026-12-18 · 总表 02、04、07、17、19、27、29、30、32、33。** [R30 运营中心与商品工作台整合测试包](operations-same-account-handoff.md#ops-integrated-kit)含 2f35fe9 的运营插件和 5075e9f 的商品工作台。同一插件可查看模拟订单和店铺。双击入口打开 15 页运营中心及 7 张模拟订单。保留旧待核对任务，多鸿真实保存和推送仍待验。

**2026-12-18 · 总表 02、07、17、29、33。** [两台电脑与五站点](operations-same-account-handoff.md#ops-two-hosts)已核对同一账号手动同步回执、跨机忽略和恢复、4 个绑定与 5 个健康站点。专项 44、45、87 验收通过，共完成 145/206。五台实体机和长周期计时另验。

**2026-12-18 · 总表 17、29、30、32、33。** [R29 本机测试整包](operations-same-account-handoff.md#ops-r29-local)按 6652986 构建，含同店多工单、退款及断开后的旧请求修复。从 R6 至 R28 的 23 个插件版本升级检查通过。真实商家和广州环境未动。

**2026-12-18 · 总表 17、29、33。** [原版依据复查](operations-same-account-handoff.md#ops-original-evidence)覆盖 13 项。181 的本地采集模板和销量榜下载分开记录。82～84 保留会话期限与退出联动待核。未改业务和原有待核任务。

**2026-12-18 · 总表 29、30、32。** [运营中心未结 64 项](operations-open.md)分列星轨进度、已验内容与缺口。[广告和视频断开复验](operations-same-account-handoff.md#ops-disconnect-reads)已拦截旧窗口的迟到数据，保留排期和原回执。R18 满 20 小时商品检查通过。

**2026-12-18 · 总表 29、30、32。** [同店多工单与保证金退款](operations-same-account-handoff.md#ops-penalty-refund)。商品主工单已移出仍可查同站有效记录。退款金额与币种同源，星轨样表不以扣款时间填冻结时间。仅本机模拟，晚于 R28。

**2026-12-18 · 总表 29、30、32。** [同机分版本计时复验](operations-same-account-handoff.md#ops-observed-17-20)。R17、R18、R20 的两套配置关页后到期仅保存一次。身份变化时保留原值，恢复原店后补读。实体机仍待验。

**2026-12-18 · 总表 29、30、32。** [R28 本机测试更新](operations-same-account-handoff.md#ops-r28-local)基于 7b9f20c。包含第九十七至第一百批，涉及登录到期、限流、只读助手以及窄屏菜单。比特 R5 原样保留。

**2026-12-18 · 总表 29、30、32。** [原站登录后的移动菜单](operations-same-account-handoff.md#ops-signed-menu)核到 390 像素宽下的 15 个站内入口及独立货盘。星轨补逐条地址、文字和角标检查。员工权限仍待核。

**2026-12-18 · 总表 14、29、30、32。** [自有助手只读查询](operations-same-account-handoff.md#ops-read-input)核对 8 个工具和 57 个输入参数。显式空筛选不会变成全店查询。保留原有模拟编号和单店明细。

**2026-12-18 · 总表 29、30、32。** [店铺分项同步与刷新](operations-same-account-handoff.md#ops-metric-backoff)修正限流后刷新或另一登录抢先保存时会提前再读的问题。失败等待留在原店，另一端的新结果不变。实体机继续待验。

**2026-12-18 · 总表 29、30、32。** [保证金标记、发布账号与单向登录交接](operations-same-account-handoff.md#ops-final-marker-session)在保存结束时复核原登录。过期操作不会覆盖原标记、账号、发布记录或进行中的同步。R27 构建后修正。

**2026-12-18 · 总表 29、30、32。** [R27 本机整包与升级复验](operations-same-account-handoff.md#ops-r27-local)基于 57517c8，涵盖第九十一至九十六批。含三种模拟星轨样表和配套服务。广州和比特 R5 保持原样。

**2026-12-18 · 总表 29、30、32。** [第九十六批 · 在途估值](operations-same-account-handoff.md#ops-transit-values)。单店估值直接折算到分，核对 8 店月初回款、三种排序和模拟样表原币精度。

**2026-12-18 · 总表 29、30、35。** [第九十五批 · 广告账户确认和媒体接收](operations-same-account-handoff.md#ops-sample-grants)。一小时内未完成的模拟连接不改变账户。断开、接收视频或封面时复查登录状态。

**2026-12-18 · 总表 29、30、32。** [第九十四批 · 处罚商品补查](operations-same-account-handoff.md#ops-penalty-login)。核对等待店铺和批量保存时的设备登录，过期保留原明细与待核对编号。

**2026-12-18 · 总表 17、18、24、29、30、33。** [第九十三批 · 选品的货源与收藏](operations-same-account-handoff.md#ops-selection-quotes)。仅在本机模拟榜单上，改价不沿用旧利润，收藏或取消期间登录到期则撤回变更。没有查原站榜单或消耗查询额度。

**2026-12-18 · 总表 29、30、32。** [R26 本机更新及二十版升级复核](operations-same-account-handoff.md#ops-r26-local)取自 63c04c6，含第八十七至九十批。解压件、两店与五店浏览器联测、20 份旧版升级及 12 组到期恢复通过。第九十一批以后的修正未入包。

**2026-12-18 · 总表 29、30。** [第九十二批 · 样表下载时复核原列表](operations-same-account-handoff.md#ops-sample-download)。首次加载期间切换登录、变更模拟店或改筛选时，原下载停止。三类样表仅本机指定模拟店可用，原 CSV 待核。R26 未含本批。

**2026-12-17 · 总表 29、30、32。** [第九十一批 · 跨店同款检测来源](operations-same-account-handoff.md#ops-linked-product-warning)。同款显示来源，不多算已检测件数。店铺或商品编号冲突时移除旧检测提示，已核实的本店判罚保留。此项在 R26 之后。

**2026-12-17 · 总表 29、30。** [第九十批 · 提交中途登录到期](operations-same-account-handoff.md#ops-late-shop-changes)。已验绑定、健康与商品开关、分项同步、商品及个人词。过期请求回滚，不中断原批次，不丢历史。原站时限与实体联测仍待核。

**2026-12-17 · 总表 29。** [第八十九批 · 查询期间退出](operations-same-account-handoff.md#ops-detail-session)扩展到退款、回款、词库、商品、风险提示和本机演示。页面或插件查询期间登录失效只返回错误，其他登录独立。保留 142 项完成、64 项未结。

**2026-12-17 · 总表 29。** [第八十八批 · 退款单和旧库](operations-same-account-handoff.md#ops-refund-fields)统一退款单号、金额、币种和时间的读取范围。已验证旧店铺搁置还原后仍能查原余额，收款方等额外字段不随列表或明细返回。保持 142 项完成、64 项未结。

**2026-12-17 · 总表 29。** [第八十七批 · 功能介绍](operations-same-account-handoff.md#ops-intro-demos)补总览卡、示例站点地球、四项店铺安全检查和分币保证金。48 组介绍页布局和原网页回归通过。仍为 142 项完成、64 项未结。改动在 R25 之后。

**2026-12-17 · 总表 29、30、32。** [R25 本机整包和升级复核](operations-same-account-handoff.md#ops-r25-local)从 3daab7c 生成，含第八十三至八十六批。19 个旧版副本、11 组登录过期、配套服务和 10 组浏览器联测通过。功能介绍改版未入此包。

**2026-12-17 · 总表 29。** [第八十六批，绑定与同步结果](operations-same-account-handoff.md#ops-manual-sync-receipt)。手动同步只在确认保存且违规完整时显示条数。已模拟服务写入成功后回执丢失，刷新能读回结果，实体跨机待验。

**2026-12-17 · 总表 29。** [第八十五批，列表晚到与登录过期](operations-same-account-handoff.md#ops-overview-session)。服务和插件在交付概览前再次核对会话，防止换登录后收到旧列表。保留原账号时限、单向交接和独立退出，异机及原站规则待核。

**2026-12-17 · 总表 29。** [第八十四批，窄屏导航和待办首屏](operations-same-account-handoff.md#ops-mobile-menu)。1024 像素及以下从左侧展开，宽屏恢复顶部或侧栏偏好。保留访客 13 页、登录 15 页和外部货盘。员工权限仍待核。

**2026-12-17 · 总表 29、30、32。** [R24 本机整包和升级复核](operations-same-account-handoff.md#ops-r24-local)从 192d570 生成，包含第七十五至八十二批。18 个旧版副本升级、10 组登录过期和配对模拟通过。后续 c6f047a 共享评价修复未入包。

**2026-12-17 · 总表 29。** [第八十三批，共享评价与旧库](operations-same-account-handoff.md#ops-review-sharing)。网页及插件收发沿用现有的共享字段，保留本店查看与导出。原版买家遮盖和留存规则待核，142 项完成，64 项未结。

**2026-12-17 · 总表 29。** [运营中心第八十二批](operations-same-account-handoff.md#ops-finance-detail-columns)核对保证金、回款详情和六页店名菜单。保留星轨本页筛选和登录失效保护。

**2026-12-17 · 总表 29。** [运营中心第八十一批](operations-same-account-handoff.md#ops-funds-expanded)修复在途资金切换条件时收起回款的差异。已验同号异站、跨页和失效会话。

**2026-12-17 · 总表 29。** [运营中心第八十批](operations-same-account-handoff.md#ops-list-pages)调整店铺、健康、违规、保证金和在途分页。窄屏可看到焦点所在的完整排序按钮，手机横屏可滚到末行和翻页。

**2026-12-17 · 总表 29。** [运营中心第七十九批](operations-same-account-handoff.md#ops-health-columns)调整健康详情。宽屏同时查看违规与差评，窄屏上下排列。保留原有功能和各自同步时间。

**2026-12-17 · 总表 29。** [运营中心第七十八批](operations-same-account-handoff.md#ops-review-example-days)补齐七店差评时间与星级，复核按店筛选和评价分类保留。

**2026-12-17 · 总表 29。** [运营中心第七十七批](operations-same-account-handoff.md#ops-demo-deadlines)核对 42 个申诉截止栏、七天条件和四条紧急记录。访客不再显示推算的截止时分，账号保留原值。

**2026-12-17 · 总表 29、30。** [运营中心第七十六批](operations-same-account-handoff.md#ops-home-risk)补充大盘风险卡的下架、检测数。演示近七天按钟点核对，点击后条数一致。原始登录数据继续按原时间精度处理。

**2026-12-17 · 总表 29、30、32。** [R23 本机更新整包](operations-same-account-handoff.md#ops-r23-local)含第七十至七十四批，源提交 aa0f617。店铺与健康列表、资金时间、样表和词库。后续发布账号修复 bbafc03 未入包。

**2026-12-17 · 总表 29。** [运营中心第七十五批](operations-same-account-handoff.md#ops-publishing-scope)修复断开、重连后混算视频统计的问题。带图导出逐页复核，原选账号断开后须重新选择。仅本机模拟，晚于 R23。

**2026-12-17 · 总表 29。** [运营中心第七十四批](operations-same-account-handoff.md#ops-health-list)复核健康页六卡、店群和未回复条件。保留站点、同步状态和搜索，区分普通差评率与商责差评率。

**2026-12-17 · 总表 29。** [运营中心第七十三批](operations-same-account-handoff.md#ops-store-list)按官网店铺管理排列八列。星轨原有成长和同步六列可展开，已忽略、待同步与读取异常在主表直接显示。

**2026-12-17 · 总表 29。** [运营中心第七十二批](operations-same-account-handoff.md#ops-sample-freshness)修复星轨样表只读到回款时误写「未同步」的问题。三张表均验证 201 条筛选结果，原版 CSV 继续待核。

**2026-12-17 · 总表 29、32。** [运营中心第七十一批](operations-same-account-handoff.md#ops-keyword-drafts)修复词库和判罚库切换条件时误提交草稿，区分「我」与删除权限，支持判罚库每页 200 个。全局审核和撤销待核。

**2026-12-17 · 总表 29、30、32。** [R22 本机测试整包](operations-same-account-handoff.md#ops-r22-local)已验违规处理说明、店名检索、品牌来源和商品图指纹。源提交 628a3dc。仅本机，未更改广州及比特 R5。

**2026-12-17 · 总表 29。** [第七十批，资金与到账时间](operations-same-account-handoff.md#ops-funds-card-rates)。已核八店 85 笔回款和三卡汇率，修正示例在月界的时间误差。晚于 R22，真实取价和历史仍待核。

**2026-12-17 · 总表 29、30、32。** [第六十九批，主图指纹](operations-same-account-handoff.md#ops-fingerprint-status)。按官网演示逐行核对 219 件。旧算法及不完整缓存按图重算，保留增量、原回执和风险等级。晚于 R21。

**2026-12-17 · 总表 29、32。** [第六十八批，判罚来源](operations-same-account-handoff.md#ops-brand-proof)核对 16 件风险商品，区分品牌词适用范围、店铺站点与工单国家。记录公开演示与 2.6 公告冲突。晚于 R21。

**2026-12-17 · 总表 29。** [R15 解压副本的两组 15 小时复验](operations-same-account-handoff.md#ops-r15-timed)均通过。关页验身份，商品首屏只刷新到期分项。实体双机仍待验。

**2026-12-17 · 总表 29。** [第六十七批，违规记录的店铺检索](operations-same-account-handoff.md#ops-violation-shop-search)。可按原名、备注、店铺编号查违规，六页可按店互跳，已提交的条件控制星轨样表。晚于 R21。

**2026-12-17 · 总表 29。** [R21 本机模拟整包](operations-same-account-handoff.md#ops-r21-local)包含页码、资金明细排序、模拟店星轨样表。构建点 76d1f89。第六十六批违规详情晚于此包。

**2026-12-17 · 总表 29。** [第六十六批，违规处理建议](operations-same-account-handoff.md#ops-violation-advice)。按 42 条演示核对 18 种代码与 5 类建议，保留申诉原值、商品清单和来源边界。晚于 R21，完成 142，未结 64。

**2026-12-17 · 总表 29。** [第六十五批，资金排序与店名识别](operations-same-account-handoff.md#ops-finance-order)。保证金流水和退款单分别排序，表头可恢复默认顺序，在途回款按店展开。完成 142，未结 64。

**2026-12-17 · 总表 29。** [第六十四批，模拟店星轨样表](operations-same-account-handoff.md#ops-sample-sheets)。保证金、在途资金和违规记录支持按筛选导出模拟数据。原版文件另核。完成 142，未结 64。

**2026-12-17 · 总表 29、30。** [第六十三批，列表页码](operations-same-account-handoff.md#ops-list-numbers)。八张表支持点数字跳页，保留筛选、排序和历史链接。完成 142，未结 64。

**2026-12-17 · 总表 29。** [R20 本机测试整包](operations-same-account-handoff.md#ops-r20-local)修复首次授权等待和跨页面登录冲突，独立启动。完成 142，未结 64。

**2026-12-17 · 总表 29。** [第六十二批，首次登录](operations-same-account-handoff.md#ops-login-access)。等待浏览器授权时不发登录请求，其他页面先登录后原申请失效。四个插件页面只提交一次。完成 142，未结 64。

**2026-12-17 · 总表 29。** [R19 本机模拟更新包](operations-same-account-handoff.md#ops-r19-local)。已复核模拟排期、插件与网页同号店铺和 R6～R18 升级。完成 142，未结 64。

**2026-12-17 · 总表 29。** [模拟店同账号联测](operations-same-account-handoff.md#ops-preview-pair)。插件忽略、还原美国站后，网站未回复数 68 → 17 → 68。资金和历史一致。完成 142，未结 64。

**2026-12-17 · 总表 29。** [第六十一批模拟排期核对](operations-same-account-handoff.md#ops-time-receipts)。197 已解决本机排期失联后重复创建及取消的风险。未接平台。完成 142，未结 64。

**2026-12-17 · 总表 29。** [R18 本机模拟更新整包](operations-same-account-handoff.md#ops-r18-local)。基于 `d03a1ca`，79、89 转为部分实现。206 项中完成 142，余 64 项可逐项查看缺少的依据。未修改比特 R5 或广州。

**2026-12-17 · 总表 29。** [64 项本机可复查范围与缺口](operations-inventory.md#verification)已逐项对照。可按七种依据筛选，R8 至此完成数从 102 变为 142。[离线验收](ui-acceptance-checklist.md#ops-progress-evidence)。

**2026-12-17 · 总表 29。** [第六十批助手查待办](operations-same-account-handoff.md#ops-read-todo)。补齐 todo 和分项同步时间。已验模拟限流与旧字段，真实授权另核。完成 142，未结 64。

**2026-12-17 · 总表 29。** [第五十九批资金页直达](operations-same-account-handoff.md#ops-funds-shop-links)。修复只带店铺编号时已提取店被筛掉的问题，已验英国店流水、退款和回款。完成 142，未结 64。

**2026-12-17 · 总表 29。** [第五十八批未回复差评](operations-same-account-handoff.md#ops-review-replies)。官网七店八种排序与评价空结果已核，75 更正原包上报范围。89 转为部分实现，累计完成 142 项，余 64 项。

**2026-12-17 · 总表 29、30。** [第五十七批商品分页](operations-same-account-handoff.md#ops-silent-pages)。已验 60 秒预检、按返回页长读取、手动优先和旧回执保护。156 的原服务授权未接。完成 142 项，余 64 项。

**2026-12-17 · 总表 29。** [第五十六批店铺搁置与标签](operations-same-account-handoff.md#ops-shelf-indicators)。网页保留本次搁置时间，已核还原、旧库和分站提示。79 改为部分实现。完成 142 项，余 64 项。

**2026-12-17 · 总表 29。** [R17 本机模拟更新整包](operations-same-account-handoff.md#ops-r17-local)。基于 `c40afbf`。与 R16 比较 19 项有更新，其中 93、193、203 转为部分实现。完成 142，未结 64。只验收模拟数据，未更新云端或比特 R5。

**2026-12-17 · 总表 29。** [第五十五批申诉期限和 CSV](operations-same-account-handoff.md#ops-csv-scope)。分开临期与指定 1 至 90 天，两页资金及违规导出用给定样本核对请求和文件接收。93 转为部分实现，原站返回内容未知。完成 142 项，余 64 项。

**2026-12-17 · 总表 29。** [第五十四批发布与草稿记录](operations-same-account-handoff.md#ops-publishing-receipts)。本机模拟直发与收件箱草稿分别确认，刷新后可用原编号查回，支持单条删除。203 转为部分实现，未上传或在平台发布。完成 142 项，余 64 项。

**2026-12-17 · 总表 29。** [第五十三批广告修改和规则记录](operations-same-account-handoff.md#ops-ad-receipt-history)。可查同号计划的前后值，验证单户断开和模拟记录到期。193 转为部分实现，仍缺真实授权、冲突和审批依据。完成 142 项，余 64 项。

**2026-12-17 · 总表 29。** [第五十二批品牌词](operations-same-account-handoff.md#ops-brand-scope)。按全局、分国、生效范围筛选，显示多国判罚依据。原始商品和在售提示保留。173 仍缺提取及线上来源。完成 142 项，余 64 项。

**2026-12-17 · 总表 29。** [第五十一批词库导入和生效状态](operations-same-account-handoff.md#ops-keyword-import-preview)。增加导入前 50 条预览、GBK、可核对的结果与失败明细。169、170 保留全局审核和撤销待核。累计 142 项完成、64 项未结。

**2026-12-17 · 总表 29。** [第五十批退款读取](operations-same-account-handoff.md#ops-refund-order-keys)。七种列表之外识别有退款字段的对象数组，核对一层展开和编号顺序。R16 封包后的开发，133 保留部分实现。完成 142 项，余 64 项。

**2026-12-17 · 总表 29。** [R16 独立测试包](operations-same-account-handoff.md#ops-r16-local)取自 568a00b。R6～R15 副本逐版更新、备份、扩展身份和旧任务均复验。相对 R15 新增完成 8 项，142 项已完成，64 项未结。未部署。

**2026-12-17 · 总表 29。** [第四十九批店铺时间和排序](operations-same-account-handoff.md#ops-shop-sync-times)。按官网演示核对三类时间及筛选，保留本人状态待核。92 调整为部分实现。完成 142 项，余 64 项。

**2026-12-17 · 总表 29。** [第四十八批健康分批同步](operations-same-account-handoff.md#ops-health-batch)。两端支持才启用，末批生效。75 更新为部分实现，累计完成 142 项，余 64 项。

**2026-12-17 · 总表 29。** [第四十七批普通差评率](operations-same-account-handoff.md#ops-window-rates)。68、77、104、123 通过本机模拟。完整近 30 天计数先合计再计算比例，未改商责率和旧库。完成 142 项，余 64 项。

**2026-12-17 · 总表 29。** [第四十六批资金页](operations-same-account-handoff.md#ops-money-rates)。135、149～151 的网页估值、覆盖和排序已验。保证金支持三种补缴条件。累计完成 138 项，余 68 项。本人取价与历史保留仍见 154。

**2026-12-17 · 总表 29、30、32。** [第四十五批自然计时和升级](operations-same-account-handoff.md#ops-natural-time)。同机两配置健康 15 小时、开发期商品 20 小时增量、R15 解压件分项退避与九版带数据升级通过。完成 134 项，剩 72 项。[跨日和计时证据](ui-acceptance-checklist.md#ops-natural-time)与实体机待办分开。

**2026-12-17 · 总表 29、30、32。** [R15 本机更新包](operations-same-account-handoff.md#ops-r15-local)基于 `333253a`，包含 206 项离线对照、忽略超时核对与检测旧任务保护。完成 134，剩 72。[三入口、解压插件与九份独立升级验收](ui-acceptance-checklist.md#ops-r15-local)。未部署。

**2026-12-17 · 总表 29、30、32、33。** [专项进度逐版复算](operations-same-account-handoff.md#ops-progress-audit)与[离线对照页验收](ui-acceptance-checklist.md#ops-progress-audit)。从 R8 到 `a5f774b` 的 104 项未结中，32 项完成，8 项转为部分，35 项更新记录，29 项记录未变。尚余 72。页面不改变任何专项状态。

**2026-12-17 · 总表 30、32。** [单次检测旧任务核对](operations-same-account-handoff.md#ops-check-recovery)及[浏览器验收](ui-acceptance-checklist.md#ops-check-recovery)。已有任务按请求号只读，停止后不再派发，未确认保留。159、166、167 的线上来源尚缺。完成 134，剩 72。

**2026-12-17 · 总表 29、30。** [忽略与恢复的超时核对](operations-same-account-handoff.md#ops-ignore-verification)和[模拟验收](ui-acceptance-checklist.md#ops-ignore-verification)。45、79、80、83、90、94 复验丢失回执、混选与会话过期。普通服务未开放解绑。完成 134，剩 72。

**2026-12-17 · 总表 30、32。** [TK 检测范围和跨店提示](operations-same-account-handoff.md#ops-infringement-scope)及[模拟验收](ui-acceptance-checklist.md#ops-infringement-scope)更新。商品页按筛选交集排除缺图。修复编号矛盾和跨店警示重复。166～168 保留部分实现，累计 134 项，余 72。

**2026-12-17 · 总表 02、07、17、33。** [R14 本机更新包](operations-same-account-handoff.md#ops-r14-local)基于 `0bd9ec6`，收录泰国模拟榜单、白牌筛选和国内货源。完成 134 项，剩 72 项。[三入口和八份独立升级验收](ui-acceptance-checklist.md#ops-r14-local)通过。未部署。

**2026-12-17 · 总表 17、18、24、33。** [国内货源和收益筛选](operations-same-account-handoff.md#ops-selection-sources)与[本机验收](ui-acceptance-checklist.md#ops-selection-sources)更新。179 保持部分实现，181 缺少依据。累计 134，余 72。未接入真实搜图、各站费用和导出。

**2026-12-17 · 总表 17、33。** [截流选品本机结果](operations-same-account-handoff.md#ops-selection-list)和[验收](ui-acceptance-checklist.md#ops-selection-list)通过。177、178 在样本分页、双币和明确属性下的白牌规则范围完成，累计 134，剩 72。未接真实云榜、线上收藏及导出。

**2026-12-17 · 总表 02、07、14、29、35。** [R13 本机更新包](operations-same-account-handoff.md#ops-r13-local)基于 `ab24a51`，加入两类独立账号连接和三种选片来源。完成 132 项，剩 74 项。[解压验收](ui-acceptance-checklist.md#ops-r13-local)包括 R6～R12 七个独立副本。未部署。

**2026-12-17 · 总表 29、35。** [三种来源选片](operations-same-account-handoff.md#ops-video-sources)和[预览验收](ui-acceptance-checklist.md#ops-video-sources)通过。第 195 项按本机选择范围完成，累计 132，剩 74。尚未接入真实素材库与投递。

**2026-12-17 · 总表 29、35。** [广告账户连接](operations-same-account-handoff.md#ops-ad-connections)及[联动验收](ui-acceptance-checklist.md#ops-ad-connections)已验。第 182 项转为部分实现，完成 131，剩 75。第 80 项正式解绑尚未实现。

**2026-12-17 · 总表 29、35。** [模拟发布账号连接与撤销](operations-same-account-handoff.md#ops-publisher-connections)及[双页回归](ui-acceptance-checklist.md#ops-publisher-connections)已验。第 194 项改为部分实现。完成 131，剩 75，其中 2 项尚未实现。

**2026-12-17 · 总表 07、29、30、32。** [处罚商品补查](operations-same-account-handoff.md#ops-penalty-flow)及[同号隔离](ui-acceptance-checklist.md#ops-penalty-flow)已用给定清单验证。第 73 项改为部分实现，125、163、172 仍缺真实来源。完成 131，余 75，其中 3 项尚未实现。

**2026-12-16 · 总表 02、07、14、29。** [R12 本机测试整包](operations-same-account-handoff.md#ops-r12-local)从 `ab4ceb3` 打包。新增可修改备注与评价翻页的独立店铺模拟、只读助手示例。累计完成 131 项，余 75 项。[离线验收](ui-acceptance-checklist.md#ops-r12-local)通过，未部署。

**2026-12-16 · 总表 14、29。** [外部助手查询](operations-same-account-handoff.md#ops-read-tools)完成八项只读模拟及[授权边界验收](ui-acceptance-checklist.md#ops-read-tools)。第 204 项改为部分实现，完成 131，余 75，其中尚未实现 4 项。本机无需原站密钥。

**2026-12-16 · 总表 02、07、29。** [评价抽屉、去重计数与店铺行](operations-same-account-handoff.md#ops-rating-rows)已完成[网页与插件验收](ui-acceptance-checklist.md#ops-rating-rows)。124 按网页范围结案，累计 131 项，余 75 项。本人普通率和服务端明细保留待核。

**2026-12-16 · 总表 02、07、29。** [站点备注和头像显示](operations-same-account-handoff.md#ops-shop-remarks)已通过[网页验收](ui-acceptance-checklist.md#ops-shop-remarks)。116 计入网页范围，累计 130 项，余 76 项。真实头像来源未核，R11 包保持不变。

**2026-12-16 · 总表 02、07、29。** [R11 本机测试整包](operations-same-account-handoff.md#ops-r11-local)基于 `072320d`，累计 129 项，余 77 项。已验[解压、模拟和五版升级](ui-acceptance-checklist.md#ops-r11-local)。未部署。

**2026-12-16 · 总表 02、07、29。** [自动规则与模板](operations-same-account-handoff.md#ops-rules)已完成 191、192 的[本机验收](ui-acceptance-checklist.md#ops-rules)。累计 129 项，剩 77 项。190 部分，193 缺据。

**2026-12-16 · 总表 02、07、29。** [已发布视频挂商品与转广告](operations-same-account-handoff.md#ops-white-video)通过[本机验收](ui-acceptance-checklist.md#ops-white-video)，202 完成，累计 127，剩 79 项。203 真实历史仍待证。

**2026-12-16 · 总表 02、07、29。** [新建计划与素材](operations-same-account-handoff.md#ops-ad-create)通过[本机验收](ui-acceptance-checklist.md#ops-ad-create)，187～189 完成，累计 126，剩 80 项。平台授权和回执待核。

**2026-12-16 · 总表 02、07、29。** [商务中心关系](operations-same-account-handoff.md#ops-ads-bc)对照官网完成 185 的[本机模拟验收](ui-acceptance-checklist.md#ops-ads-bc)。累计 123 项，余 83 项。真实扫码与绑定未接。

**2026-12-16 · 总表 02、07、29。** [批量调整已有计划](operations-same-account-handoff.md#ops-ad-batch)的[本机验收](ui-acceptance-checklist.md#ops-ad-batch)完成 184，累计 122 项，余 84 项。193 的真实授权、冲突和回执待证。

**2026-12-16 · 总表 02、07、29。** [广告概览和日期明细](operations-same-account-handoff.md#ops-ads-summary)完成 183、186 的[本机模拟验收](ui-acceptance-checklist.md#ops-ads-summary)。累计 121 项，余 85 项。真实授权未接通，R10 未包含本批。

**2026-12-16 · 总表 02、07、29。** [本机 R10](operations-same-account-handoff.md#ops-r10-local)按 `b6dbbca` 打包，完成 119 项，余 87 项。[本机预览、发布模拟与四版升级](ui-acceptance-checklist.md#ops-r10-local)已验证。广州和比特 R5 保持原样。

2026-12-16 · [TK 运营中心本机试听](operations-same-account-handoff.md#ops-posting-music)已验选择、换曲、移除和音量设置，200 部分实现。累计 119 项，剩 87 项，真实曲库与平台成片未核。

2026-12-16 · [TK 运营中心发布时区与确认](operations-same-account-handoff.md#ops-posting-time)已验模拟排期与取消，197 部分实现，203 仍待原始回执。累计 119 项，剩 87 项。没有真实发布。

2026-12-16 · [TK 运营中心视频数据](operations-same-account-handoff.md#ops-video-data)完成 201，累计 119 项，剩 87 项。已核过本机模拟数据和 Excel 中的逐行配图。正式账号授权与真实统计来源仍归 194。

2026-12-16 · [TK 运营中心视频标题和封面预览](operations-same-account-handoff.md#ops-video-preview)已完成 199，195、196 部分实现。累计 118 项，剩 88 项。只在本机回环模拟服务验过文件传输，没有发布。

2026-12-16 · [TK 运营中心发布账号分组](operations-same-account-handoff.md#ops-publish-groups)按 198 的模拟用例验收，累计 117 项，剩 89 项。实际 TikTok 授权、撤销及视频发布未接。

2026-12-16 · [TK 运营中心本机模拟标记及撤销](operations-same-account-handoff.md#ops-deposit-marker)已验证双窗口冲突和回执丢失。第 141 项仍为部分实现，合计完成 116 项，剩 90 项。R9 未包含此改动。

**2026-12-16 · 总表 02、07、29、30。** [第二十批](operations-phase1-progress.md#review-shelved-stats)复核[搁置、还原与最近同步](operations-same-account-handoff.md#ops-shelved-stats)。[本机模拟验收](ui-acceptance-checklist.md#ops-shelved-stats)通过。79、92 仍需原站账号证据，进度 116 / 206。

**2026-12-16 · 总表 02、07、29。** [本机 R9](operations-same-account-handoff.md#ops-r9-local)按 `79e534d` 打包，116 项完成，90 项未结。[三版升级、回退副本和配套验收](ui-acceptance-checklist.md#ops-r9-local)已验证。广州与比特 R5 保持原样。

**2026-12-16 · 总表 02、07、29。** [第十九批](operations-phase1-progress.md#review-deposit-fields)完成 103，累计 116 / 206。已复核[封店冻结、待补缴和提取](operations-same-account-handoff.md#ops-deposit-fields)及[本机验收](ui-acceptance-checklist.md#ops-deposit-fields)。

**2026-12-16 · 总表 02、07、29。** [第十八批](operations-phase1-progress.md#review-groups)完成 107、108、126，累计 115 / 206。见[分类依据](operations-same-account-handoff.md#ops-violation-groups)及[模拟验收](ui-acceptance-checklist.md#ops-violation-groups)。

**2026-12-16 · 总表 02、07、29。** 运营中心[第十七批](operations-phase1-progress.md#review-health-flags)完成 70、71、100、102、120、122，累计 112 / 206。见[依据和保留项](operations-same-account-handoff.md#ops-health-flags)及[模拟验收](ui-acceptance-checklist.md#ops-health-flags)。R8 保持不变。

**2026-12-16 · 总表 02、07、29。** 运营中心[第十六批](operations-phase1-progress.md#review-public-status)完成 69、72、140、148，合计 106 / 206。[依据和兼容范围](operations-same-account-handoff.md#ops-public-status)及[验收](ui-acceptance-checklist.md#ops-public-status)均晚于 R8。

**2026-12-16 · 总表 02、07、29 的演示导出。** [一期 93](operations-phase1-progress.md#review-csv-scope)及增补 142、153 已按演示状态提供登录和安装引导，实际文件格式与跨页范围仍待核。见[交接](operations-same-account-handoff.md#ops-csv-scope)与[验收](ui-acceptance-checklist.md#ops-csv-scope)。

**2026-12-16 · 总表 02、07、29、30 的 R8 本机更新包。** 版号 `0.2.118.8`，基于 `a08d080`，实测 R6、R7 测试副本升级、备份、重开、登录及十五页。见[说明](operations-same-account-handoff.md#ops-r8-local)与[复验](ui-acceptance-checklist.md#ops-r8-local)。仍保留比特 R5 和广州服务。

**2026-12-16 · 总表 02、07 的健康页和店铺概览。** [一期第十四批](operations-phase1-progress.md#review-health-display)和增补 104、122～123、126 复核单店与多店差评率、快捷筛选和三页标题卡。登录后统计依据仍待核。见[交接](operations-same-account-handoff.md#ops-health-display)和[验收](ui-acceptance-checklist.md#ops-health-display)。

**2026-12-16 · 总表 02、07 和 29 的资金显示。** [增补 135～141、149～150](operations-inventory-items.md)按官网两张演示页核对。已处理同日冻结时分、四卡、币种滚动、提取与补缴标签。本人资金时间、原有筛选及导出边界保留。见[交接](operations-same-account-handoff.md#ops-deposit-day)和[验收](ui-acceptance-checklist.md#ops-deposit-day)。

**2026-12-16 · 总表 02、07 的首次引导。** [一期第十三批](operations-phase1-progress.md#review-install)复核 86 及增补 98。已验配置星轨安装页后独立打开，无地址时停用。正式地址待验，见[交接](operations-same-account-handoff.md#ops-first-install)和[验收](ui-acceptance-checklist.md#ops-first-install)。未调整已交付的测试包或云端。

**2026-12-16 · 总表 29 的保证金和回款。** [增补 136、138、148](operations-inventory-items.md)已验演示冻结合计、封店与搁置筛选，以及一笔英国演示回款跨过北京月初。见[交接](operations-same-account-handoff.md#ops-freeze-view)和[验收](ui-acceptance-checklist.md#ops-freeze-view)。账户算法、比特 R5 和已交付 R7 均未改。

**2026-12-16 · 总表 30 的商品预检。** [增补 155、156、158](operations-inventory-items.md)复核同店并发、切站、关停和手动读取优先。实测 60 秒后同一模拟店只完成一次，另一站未确认回执保留。见[交接](operations-same-account-handoff.md#ops-product-preflight)与[验收](ui-acceptance-checklist.md#ops-product-preflight)。授权线路未接，未开启商家页自动读取，未改已交付的 R7。

**2026-12-16 · 总表 02、07、29、30、32 的并发与实测时间。** [第十二批](operations-phase1-progress.md#review-five)在同一台电脑的五份独立配置核对同账号并发、混选恢复和站点隔离。两份配置满 6 小时各重查开关。另验 15 分钟和 1 小时风险缓存、分项退避及[限流后的恢复](operations-same-account-handoff.md#ops-paired-checks)。[验收](ui-acceptance-checklist.md#ops-paired-checks)保留实体机和长周期待办，广州及比特 R5 未动。

**2026-12-16 · 总表 29、32 的资金明细与 R7。** [增补 103、129、132、133、140、146、149、152](operations-inventory-items.md)区分首次失败、仅有回款和保留上次的明细。页面显示各组原始同步时间。基于 `b36d8e9` 生成 Windows 64 位本机预览及插件 `0.2.118.7` 测试整包，见[交接](operations-same-account-handoff.md#ops-money-partial)与[解压验收](ui-acceptance-checklist.md#ops-money-partial)。广州、比特 R5 与正式版保持原状。

**2026-12-16 · 总表 29、32 的侵权检测回读。** [增补 166～168](operations-inventory-items.md)已验旧标题作废、独立主图、取消与改名后提示撤下。新加坡、泰国模拟店同号，复核网页及插件结果。仅限已知回执，线上检测仍待接。见[交接](operations-same-account-handoff.md#ops-check-receipts)及[验收](ui-acceptance-checklist.md#ops-check-receipts)。未动广州或比特 R5。

**2026-12-16 · 总表 30、32 的商品页风险徽标。** 已复核 155、159、160。相同商品编号的泰、美两店分别显示原因。已修复远端关闭后仍显示旧徽标，以及悬停和键盘同时展开两处原因。已验模拟撤权只清本店，授权加载模式和检测来源仍待核。见[交接](operations-same-account-handoff.md#ops-badge-clock)、[验收](ui-acceptance-checklist.md#ops-badge-clock)及[逐项进度](operations-inventory-items.md)。未动广州及比特 R5。

**2026-12-16 · 总表 29 的违规记录和大盘待办。** 已复验[一期第十一批](operations-phase1-progress.md#review-violations)及增补 108、125、126。42 行演示核对到 18 种原因，处罚标签支持原文，已过截止和缺日期排在未来日期之后。未知状态码仍保留。见[交接](operations-same-account-handoff.md#ops-violation-list)和[验收](ui-acceptance-checklist.md#ops-violation-list)。未动广州和比特 R5。

**2026-12-16 · 总表 29 的侵权商品和判罚。** 专项 125、161～163、165、172～174 已复核七店、组合筛选和排序、商品反查同站历次工单与品牌词来源。演示判罚和本人数据隔离。实时补查与品牌提取待核。见[交接](operations-same-account-handoff.md#ops-risk-view)、[验收](ui-acceptance-checklist.md#ops-risk-view)及[逐项记录](operations-inventory-items.md)。广州和比特 R5 不变。

**2026-12-16 · 总表 29 的健康与评价。** 专项 123、124 和[一期第十批](operations-phase1-progress.md#review-photos)已复验按当前列表切店、最近各五条、完整列表与主图晒图放大。未新增买家字段，中好评只同步计数。见[交接](operations-same-account-handoff.md#ops-health-detail)和[验收](ui-acceptance-checklist.md#ops-health-detail)。广州及比特 R5 不变。

**2026-12-16 · 总表 29 的运营中心资金页面。** 专项 135～138、140、147～154 已复核资金选择范围、单店在途四项、退款与两月到账。8 店演示与本人数据分开，原站冻结汇总存在差异。见[交接](operations-same-account-handoff.md#ops-money-view)、[验收](ui-acceptance-checklist.md#ops-money-view)和[专项进度](operations-inventory-items.md)。保留本人汇率、数字枚举、标记与导出待核。未改广州及比特 R5。

**2026-12-16 · 总表 02、07、29 相关的运营中心网页。** 已按 7 店公开演示复核店名直达、管理页与健康页分组、资金合计、42 条违规分布及三页分页。见[交接](operations-same-account-handoff.md#ops-shop-scope)、[本机验收](ui-acceptance-checklist.md#ops-shop-scope)和[专项进度](operations-inventory-items.md)。保留真实账号状态、差评率和金额口径待核。广州与比特 R5 保持原状。

**2026-12-16 · 读取中断。** 总表 29、30 相关的专项 128、158 已修复丢回执后漏掉到期商品列表、人工验证叠加失败上报超时仍继续读取两处问题。见[开发交接](operations-same-account-handoff.md#ops-sync-receipts)、[隔离验收](ui-acceptance-checklist.md#ops-sync-receipts)和[专项进度](operations-inventory-items.md)。保留实体计时待验，广州和比特 R5 不变。

**2026-12-16 · 截流选品类目。** 总表 17、33 关联的专项 175～179、181 已补泰国站三级类目和白牌排序指示。见[交接](operations-same-account-handoff.md#ops-selection-tree)、[本机验收](ui-acceptance-checklist.md#ops-selection-tree)和[专项进度](operations-inventory-items.md)。保留其他八站类目、云榜查询、收藏及导出待核。未动比特 R5 和广州服务。

**2026-12-16 · 违规详情查看被罚商品。** 总表 02、07 关联的专项 125、163、172 已验同店商品与工单双向查看、多件主图和未整店同步。保留一期 73 的线上补查缺口。见[开发交接](operations-same-account-handoff.md#ops-penalty-link)、[验收记录](ui-acceptance-checklist.md#ops-penalty-link)和[专项执行表](operations-inventory-items.md)。本地开发版，未更新比特或广州。

**2026-12-16 · 运营中心配套复验。** 见[开发交接](operations-same-account-handoff.md#ops-paired-local)、[模拟验收](ui-acceptance-checklist.md#ops-paired-local)与[第九批进度](operations-phase1-progress.md#review-paired)。总表 02、07 关联的一期 38、39、47～57 通过本机配套复验。关联 29、30、32、33，补健康分覆盖、商品和资金跨站回读、长表与返回位置。旧版本实体机记录和原 95 项对照表保留，本次未动广州与比特 R5。

**2026-12-15 · 运营中心资金复核。** 从 `c0f5747` 接续，复核总表 29 关联的专项 103、130、137～138、146、148～149、151～152。修正未开户、历史流水、月份覆盖、未来到账、同币排序及搜索失焦，保留原进度分类。见[开发交接](operations-same-account-handoff.md#ops-funds-review)、[模拟验收](ui-acceptance-checklist.md#ops-funds-review)和[专项执行表](operations-inventory-items.md)。未接入未核实的第三方操作，广州及比特 R5 未动。

**2026-12-15 · 运营中心登录后复核。** 从 `6903602` 接续，见[登录后菜单和个人词库](operations-same-account-handoff.md#ops-auth-pages)、[本机验收](ui-acceptance-checklist.md#ops-auth-pages)和[206 项总表](operations-inventory.md)。已核访客 13 页和登录 15 页，新增选品筛选、发布与商务中心入口、个人词库文件导入。关联总表 17、32、33。云榜、广告和发布授权、员工权限及真实回执仍待核。未变更插件包、比特 R5 或广州。

**2026-12-15 · 运营中心增补 155～206。** 从 `ed4371f` 接续，见[商品与风控交接](operations-same-account-handoff.md#ops-products)、[本机验收](ui-acceptance-checklist.md#ops-products)及[206 项总表](operations-inventory.md)。已验商品分批、风险回流、个人词、三页、销量榜和国内同款入口。总表 17、18、24、30、32、33 的外站与真实来源仍待核。13 个站内入口中 3 个仅公开登录提示。星轨 0.2.118、比特 R5、广州及正式包未更新。

**2026-12-15 · 数据大盘和原五页 96～116、121～126。** 在 `b2f8e21` 之上更新专项增补，本机模拟验收通过。星轨 0.2.118、比特 R5 与广州部署状态未改。见[专项总表](operations-inventory.md)、[开发交接](operations-same-account-handoff.md#ops-dashboard)和[本机验收](ui-acceptance-checklist.md#ops-dashboard)。

**2026-12-15 · 保证金、在途与回款 130～154。** 关联 02、07、29、30。已接两个资金页、首页 100 和 103、站点摘要 129。只读查询、时区和单侧失败已在本机验证。真实汇率、退款映射、状态枚举、人工标记和导出待核，不改双机及原有联测记录。见[专项总表](operations-inventory.md)、[开发交接](operations-same-account-handoff.md#ops-finance)和[本机验收](ui-acceptance-checklist.md#ops-finance)。

**2026-12-15 · 02、07、29、30 关联运营中心 117～120、127～129。** 已接商品首屏计数、店铺指标与网页分项时间，七组模拟保存保留原健康历史。身份地区、成长码与双机自然计时继续待核，未改原项目编号或 R5。下一批为保证金、在途和回款。见[专项总表](operations-inventory.md)、[开发交接](operations-same-account-handoff.md#ops-shop-summary)和[验收](ui-acceptance-checklist.md#ops-shop-summary)。

**2026-12-15 · 运营中心全量盘点。** [206 项对照及执行顺序](operations-inventory.md) · [筛选总表](operations-inventory.xlsx)。保留一期 01～95 和本页 01～36，补录专项 96～206。总表 02、07 关联大盘、账号与原五页，29 关联指标同步及资金 127～154，30、32 关联商品与侵权 155～174，17、18、24、33 关联选品及货源 175～181。广告、视频和授权另见 182～206。本轮只盘点，未调整原验收结论或联测环境。

**2026-12-15 · 运营中心专项第八批。** 总表 02、07 关联[专项 94、95](operations-same-account-handoff.md#ops-94-95)。已修正旧同步写回、矛盾列表覆盖和同毫秒漏存，复核五个网页入口。见[本机验收](ui-acceptance-checklist.md#ops-94-95)和[95 项分类及下一轮顺序](operations-phase1-progress.md#review-95)。双机自然计时、跨机混选和实体五机另验。总表 29 的财务依赖和极光未核规则继续保留，R5 未更换。

**2026-12-15 · 运营中心专项第七批。** 总表 02、07 关联[专项 78～85](operations-same-account-handoff.md#ops-78-85)。授权管理、无插件查看、分别退出和有效期已做[本机模拟验收](ui-acceptance-checklist.md#ops-78-85)。普通服务尚未开放解绑，原版重绑、历史与会话规则待核。保留总表 02 的 R5 自然计时、双机和五机待验记录，第 29 项财务范围不变。

**2026-12-15 · 运营中心专项第六批。** 总表 07、29 对应[专项 68～77](operations-same-account-handoff.md#ops-68-77)。已复验默认排序、明确字段、跨店归属、隐私和完整性，见[本机验收](ui-acceptance-checklist.md#ops-68-77)。第 29 项的原服务数据及财务依赖保留。第 02 项仍按原 R5 配置验证自然计时。

**2026-12-15 · 运营中心专项第五批。** 总表 02、07 对应[专项 03、09～14](operations-same-account-handoff.md#ops-03-09-14)。广州 R5 保留原库和回退副本，C、D 两店快照与开关在切换前后一致。两台实体电脑分别首绑 E、F，比特忽略 F，本机恢复，比特刷新确认四店及网页待办，见[验收记录](ui-acceptance-checklist.md#ops-03-09-14)。开发版已修正[重复超时提示和残留](ui-acceptance-checklist.md#ops-r5-timeout)，原 R5 包未换。总表 02 后续复用原配置验证 15 小时自然到期，五台实体机并发单列。保留旧联测记录及 29 的私服依赖。

**2026-12-15 · 运营中心专项第四批。** [86～93 和关联项](operations-same-account-handoff.md#ops-86-93)涉及总表 02、07 和 29。开发版已拆分网页、补首次引导和按店查看，申诉分 30 天与其中 3 天。专项 90、92 保留星轨规则。实体机复验及私服依赖继续按原行跟踪。见[专项 95 项进度](operations-phase1-progress.md)。

**2026-12-15 · 运营中心专项第三批。** [45～52 与关联项](operations-same-account-handoff.md#ops-45-52)已完成本地模拟验收。涉及总表 02、07、08。保留 29 的私服依赖，配套更新和双实体机进度仍按原行跟踪。后续见[专项 95 项进度](operations-phase1-progress.md)。

**2026-12-15 · 运营中心一期。** [专项 95 项进度](operations-phase1-progress.md)及[五页原始对照表](operations-phase1-95.xlsx)已入库。专项 [39～44、55、56](operations-same-account-handoff.md#ops-39-44)涉及本表 02、07、08。开发版已调整健康页进入、同步计时、缓存和回执，配套双机及实际后台字段验收仍按原行跟踪。

**2026-12-15 · 运营中心专项对照表 35～38。** 关联本表 02、07，保留项目 01～36 的编号和验收口径。[入口、账号、单向登录交接和健康统计引导](operations-same-account-handoff.md#ops-35-38)已完成本地模拟回归。未部署到广州试用机。R4 先前的双机记录不作为本轮验收依据。

建表于 2026-12-12（北京时间）。功能对照依据为极光 v3.3.2 原包。星轨发布基线为 v0.2.116（`dc2389d`），运营中心一期在本地分支 `codex/operations-v0.2.116` 集成。发布包内已有当前店扣分违规和差评，跨电脑同步属于开发版。[发布交接][release]

2026-12-14 更新。当前使用 [0.2.118 R4 云端模拟店联测包](operations-same-account-handoff.md#r4-public)。广州试用机公网 HTTPS、登录与退出验证、模拟续签和插件解压离线复验通过。前期记录包括[原 R4](operations-same-account-handoff.md#r4)、[试用机内部验收](operations-same-account-handoff.md#r4-cloud)及[本机 Chrome 临时加密连接和原包复验](operations-same-account-handoff.md#r4-connection)。[R1～R3](operations-same-account-handoff.md#r2)、早前的 [工作台 UI 独立体验包](ui-acceptance-checklist.md#step-8-usability)和[采集测试版](0.2.106-workbench-refactor-handoff.md#0118-test)均保留，正式下载仍指向 v0.2.116。

**2026-12-14 · R3 后开发进度。** 运营中心一期 [P0 / P1 对照与私服依赖](operations-same-account-handoff.md#health-p01)和[双主题实图](ui-acceptance-checklist.md#health-p01)已更新。915 项离线测试、18 项同机双浏览器模拟验收通过。新代码未装到局域网主机，仍需配套更新服务和插件。01、02、07、08、29 继续按原编号跟踪。

**2026-12-15 · 第 01、02、07 项联测进度。** 用户确认 12 月 14 日的[公网模拟店联测](operations-same-account-handoff.md#r4-public)使用两台实体电脑。另一台比特和本机 Ego 的同账号汇总一致，均为 2 店、3 条临期申诉、2 条未回复差评。Ego 登录插件时同步 D 店，打开 C 店自动更新违规与差评。刷新 C 店 3 次、切回 D 店并刷新 2 次，时间和明细未再变化。下一步核对 07 跨机忽略与恢复。01 的局域网故障单独保留。

### UI 规范与迁移进度

2026-12-13 更新。以下步骤单独记录界面设计与实施进度，业务验收继续沿用 01～36 的编号、顺序与原有记录。预览图使用模拟数据，不能作为功能通过的证据。

| 步骤 | 状态 | 成果与下一步 |
| --- | --- | --- |
| 1　盘点 | 已完成设计盘点 | 按模块核对入口、布局、交互和已有测试记录。已知异常仍按原编号复验 |
| 2　视觉 | 已确认 | [双主题、密度、颜色与尺寸](ui-design-system.md) |
| 3　交互 | 已确认 | [14 项交互规则](ui-interaction-guidelines.md)，覆盖操作范围、任务回填和异常恢复 |
| 4　模板 | 已确认 | [四类桌面模板](ui-page-templates.md)，含 8 张明暗对照图和 4 张操作过程图 |
| 5　开发文档 | 已编写 | [维护约定](../AGENTS.md)、[组件复用清单](ui-component-library.md)和[验收清单](ui-acceptance-checklist.md)已关联 |
| 6　公共组件 | 已接入本地开发版 | 已接入浅色、深色、跟随系统、标准／紧凑密度和公共控件。隔离浏览器已验证设置保存、跨页面同步、宿主隔离和任务状态保留。[第 6 步验收记录](ui-acceptance-checklist.md#step-6)列出剩余问题 |
| 7　商品管理 | V2 已接入开发版 | [商品管理](product-workbench.md#ui-step-7)支持三个常驻来源、首次只采集、自动改品开关、单件及批量改品、再次改品、目标店标题比对和过期重验。[隔离验收](ui-acceptance-checklist.md#goods-v2)记录明暗主题、范围、账号隔离与回执。未更新安装包 |
| 8　其他模块 | 已完成开发分支现有插件界面迁移 | 首批[妙手工作台三页](product-workbench.md#ui-step-8)及[实测](ui-acceptance-checklist.md#step-8-workbench)。第二批 [TK 四页](ui-coverage.md#step-8-tk)及[实图](ui-acceptance-checklist.md#step-8-tk)。第三批[促销、采集、AI、多鸿及工具页](ui-coverage.md#step-8-rest)及[实图和模拟验收](ui-acceptance-checklist.md#step-8-rest)。原入口、待核对记录和未接入提示保留。运营中心本地开发页随服务器阶段单独核对。[秒杀管理](ui-acceptance-checklist.md#flash-v2)另有独立测试包，未更新正式包。业务验收继续按原编号进行 |

### 第 8 步第二轮 · 易用性复查

优先核对初次进入、操作范围、确认结果和出错后的下一步。按下面的顺序接续。新版入口、实图、测试和待验范围集中在[界面验收记录](ui-acceptance-checklist.md#step-8-usability)。

| 顺序 | 模块 | 本轮进展 | 保留的业务待验项 |
| --- | --- | --- | --- |
| 1 | 秒杀管理 | `3a5e6df` 已完成，复验共用表单与进度 | 12 平台回读和续场 |
| 2 | 商品折扣 | 双主题界面已接入，已模拟核对范围、起止、折扣限购、确认与待核对 | 13 平台活动与实际范围 |
| 3 | TK 商品管理 | 已模拟核对隐藏勾选、导出与批量操作提示，含万件读取 | 10 实店下架与回读 |
| 4 | 商品机会 | 已模拟核对搜索与提报范围、跨页勾选及失效提示 | 11 未搜索就导出的页数、平台提报回查 |
| 5 | 妙手商品管理 | 已模拟复验首次采集、改品和再次改品，修复缺少阶段说明时任务详情异常 | 04 仍需实际 3、8、12 件及同件全流程 |
| 6 | 其余入口 | 对照第一轮清单复查，补齐采集管理、AI 标题、图片工作室提示。未改的页面沿用首轮证据 | 09、14、15 等原业务验收继续保留 |

### 当前执行顺序

2026-12-12 调整为先完善插件，再集中处理星轨服务器。01～36 是固定编号。当前按下面的次序取项，每项仍在原行更新。

1. **先处理主流程和已知异常。** 04 的批量采集入箱和同一件商品从采集到提交的模拟全流程仍待跟进。03 模拟上架确认、05 妙手公用箱默认地区、06 窄屏 ERP 弹窗及 20 货源统计文案已通过隔离复验。
2. **再核对已有功能，补原版缺项。** 先核对 08～15、17～19 中可独立验的部分，包括当前店违规与差评导出、ERP、商品、促销、图文、页面工具和多鸿读单。随后按 21～28 处理缺项。22 先取有效地区配置样本，27 接在 19 的订单核对之后，28 按已确认的入口范围处理。
3. **再集中做服务器。** 运营中心已在本机通过[R2](ui-acceptance-checklist.md#ops-r2)、[一期 P0 / P1 模拟复验](ui-acceptance-checklist.md#health-p01)和 [R4 解压联测](operations-same-account-handoff.md#r4)。[广州试用机内部验收](operations-same-account-handoff.md#r4-cloud)和[公网双机访问与汇总核对](operations-same-account-handoff.md#r4-public)已通过，长期地区待定。接着核对 07 跨机操作与 02 剩余场景。01 的原局域网故障保留历史状态。

16 正式上架，以及其他需要真店写入或付费生成的步骤，保留待验至另行授权。29～36 的极光私服与商业权益按各行依赖单列。当前验收限模拟店，TUN 和正式发布包继续沿用既定范围。

### 怎样读和更新

- **没做／缺项**包括只完成部分原版流程的项目。**做了待验**表示有实现，证据还没覆盖该行的验收目标。**验过有问题**表示已有可描述的异常，来源写在同一行。建表时三类分别为 17、14、5 项。
- 完成或复验一项，就在同一批改动中更新**原编号那一行**的状态、最后核对日期、验收记录和下一步。修好但尚未复验时记“做了待验”。达到该行目标后记“已验收”，附版本、环境、结果及可复查的记录，下一步可填“已结项”。有多个子项时写明已过和仍待验的部分，保留原编号和顺序。
- “最后核对”是核对记录的日期。证据列区分用户现场反馈、源码对照、离线样例、同机模拟、双实体机和实店回执。表中的原包文件名以本机参考目录 `tk-aurora-3.3.2-audit/recovered/` 为起点，`reports/` 为仓库根目录下的本机报告目录。
- “极光私服”列标注还原该项是否需要极光账号权益、私有数据、远程正文或后台服务。星轨自建服务、TikTok、妙手、1688、多鸿及本人 AI 单独注明。

### 按固定编号查进度

| 编号 | 项目 | 状态 | 最后核对 | 验收记录或对照依据 | 下一步及验收结果要求 | 极光私服 |
|---|---|---|---|---|---|---|
| 01 | 比特子账号代理窗口连接局域网运营中心 | 验过有问题 | 2026-12-12 | 用户现场确认普通浏览器、比特直连窗口可打开。另一台电脑的子账号代理窗口截图显示，访问健康页报 `ERR_SOCKS_CONNECTION_FAILED`。根因待核。 | 在报错电脑的模拟店代理窗口复查。记录星轨域名的健康响应，并核对 TK 仍走该店代理。 | 否，使用星轨局域网服务 |
| 02 | 运营中心双实体机验收 | 做了待验 | 2026-12-15 | [R4 双实体机基础联测通过](operations-same-account-handoff.md#r4-public)。比特与 Ego 同账号看到相同的 C、D 店和汇总，Ego 自动同步与间隔内刷新去重通过。[专项 39～44、55、56](ui-acceptance-checklist.md#ops-39-44)在同机两个 Chrome 配置验证计时、关闭商家标签后定时复核及同步。原同机双 Chrome 两家模拟店。原 15 项见 `reports/operations-phase1-m6LTQm/result.json`。[R2](operations-same-account-handoff.md#r2) 17 项，[P0 / P1](operations-same-account-handoff.md#health-p01) 和 [R4 解压联测](operations-same-account-handoff.md#r4) 各 18 项通过。覆盖确认绑定、自动同步、开关与忽略、退出隔离、重启持久化、店铺状态及三类评价。[广州试用机](operations-same-account-handoff.md#r4-cloud)通过两店接口汇总、重启回读及独立库 25 会话并发校验。 | 保留 C、D 店现有绑定，满 15 小时后重开已启用统计的模拟商家页，核对自动更新及两端违规、差评的记录 ID。另用新模拟店验证两端分别首次确认绑定。 | 否，星轨共享服务和两台电脑 |
| 03 | 模拟上架确认按钮不能提交 | 已验收 | 2026-12-12 | [发布记录][release]及[第 6 步](ui-acceptance-checklist.md#step-6)曾在提交前失败。[模拟预览](../tests/workbench-workspace-smoke.mjs)误把店铺 ID 当作店名。按[工作台引擎](../src/workbench-engine.js)修正模拟返回后，0.2.118 本地开发版[隔离复验](ui-acceptance-checklist.md#step-7)确认预览发送 `fixture-shop`，输入 ID 不能提交，输入“发布到 模拟改品店”只提交一次。 | 模拟确认已结项。整条业务流程按 04 验收。 | 否 |
| 04 | 星轨采集、改品、保存及上架提交模拟全流程 | 做了待验 | 2026-12-14 | 用户截图为 2/3、核验中 1 件。R3 [任务详情关闭回归](ui-acceptance-checklist.md#task-drawer-r3)只覆盖嵌入页交互。[第二轮易用性复验](ui-acceptance-checklist.md#step-8-usability)覆盖本项的界面操作。此前希音 5/5 入箱。灰标只读核对 60 张符合。分页修复前 3 件、8 件各新增 1 件，均无重复，原 12 件停在希音登录页。详情直读 3 件共 26 组属性均对上。0.2.117 用户实测[单件延迟入箱](product-workbench.md#0117-single)通过，同源 1 条，星轨 0/1 → 1/1。0.2.118 修复等待期间的任务显示与同商品网址参数跳转误判，885 项离线测试及 3 组浏览器模拟通过，升级后 263 个文件一致。另有一件改品重开核对标题、描述、图片、SKU，状态为待上架。[单件回证][handoff]。 | 先按 [3 件验收步骤](0.2.106-workbench-refactor-handoff.md#0118-test)核对原批次、同货源参数变化、实际新增、同源重复及未决数，未决商品不重采。通过后再测 8、12 件。03 通过后用同一件模拟商品走到提交，核对目标店、回执和提交次数。 | 否，模拟全流程使用模拟店和模拟 ERP，采集实测依赖希音和妙手 |
| 05 | 妙手 AI 标题默认地区为空 | 已验收 | 2026-12-12 | [发布记录][release]和 v0.2.115 已复现。按极光 v3.3.2 的 `readable/chance.c38897cc.js` 第 206060～206096 行核对，无配置公用箱回退至 US。[工具联动](../tests/extra-tools-integration-smoke.mjs)及[弹窗](../tests/erp-dialogs-smoke.mjs)保留原断言并通过。[页面工具](../tests/miaoshou-page-tools-smoke.mjs)复验手选 TH 并重开、清空后不生成，其他来源仍按可用站点选择。 | 公用箱缺省值已结项。真实生成和写回仍按业务验收范围处理。 | 否 |
| 06 | ERP 窄屏弹窗溢出 | 已验收 | 2026-12-12 | [发布时][release]在 390 px 视口量得文档宽 494 px。0.2.118 本地开发版隔离 Chrome [布局复验](ui-acceptance-checklist.md#step-6)覆盖 9 个弹窗、18 组尺寸组合，390 / 1440 px 视口实测文档宽分别为 390 / 1440 px。预览表可横滚至末列，页脚操作可达。[同一脚本](../tests/erp-dialogs-smoke.mjs)最后仍在 05 失败。 | 窄屏溢出已结项。后续继续跑布局检查，默认地区按 05 处理。 | 否 |
| 07 | 违规／差评原页选多店、忽略／恢复、配置页启停健康统计 | 做了待验 | 2026-12-15 | R2 接入[多店健康页](../src/shop-health-workspace.js)、勾选导出、忽略与移除忽略、配置开关。[P0 / P1](ui-acceptance-checklist.md#health-p01) 已复验跨站授权、关闭时不新增站点、统计范围、关店、中好评数量、分类比例和最近时间，三店模拟核对 6 份 XLSX。[专项 35～38](ui-acceptance-checklist.md#ops-35-38)补网页开启、插件关闭态引导和同账号联测。[第二批](ui-acceptance-checklist.md#ops-39-44)复验共享列表、开关缓存、忽略恢复和切店隔离。[第三批](ui-acceptance-checklist.md#ops-45-52)同机双端复验混选、整组恢复和异常保留。三店复验分组、地区、相对时间和 9 份 XLSX。[第四批](ui-acceptance-checklist.md#ops-86-93)复验独立网页分区、未回复待办、近 30 天范围及二层详情。[第五批 R5](ui-acceptance-checklist.md#ops-03-09-14)比特端单独忽略 F，本机恢复，网页待办随之变化，原记录不变。[第六批](ui-acceptance-checklist.md#ops-68-77)复验普通差评率排序、风险标签、共享边界及 11 份双表。[第七批](ui-acceptance-checklist.md#ops-78-85)复验授权搁置及还原、站点忽略独立、模拟解绑与旧数据保护。[第八批](ui-acceptance-checklist.md#ops-94-95)复验站点忽略与账号关停后旧请求失效、时序和切店选择。 | 随 02 复验跨机账号设置、混选与导出。缺少的私服指标见 29。 | 否，星轨共享服务，原版统计另见 29 |
| 08 | 当前店违规、差评明细及双表导出 | 做了待验 | 2026-12-15 | 发布版已有当前店读取、筛选、明细和 XLSX。[原模拟验收](ui-acceptance-checklist.md#step-8-tk)覆盖记录 ID、申诉期限、近 30 天边界、回复状态、切店及双表导出。R2 修复混用秒和毫秒的排序。[P0 / P1](ui-acceptance-checklist.md#health-p01)用商家身份回读验证店名、关店数、最近差评和导出，申诉标签缺失保留代码。[专项第二批](ui-acceptance-checklist.md#ops-39-44)复验本店按需读取、30 秒复用、手动回执与导出。[第三批](ui-acceptance-checklist.md#ops-45-52)复验建议弹窗、异常读取和本店 2 份 XLSX。 | 待另行授权后按[健康验收步骤][legacy-check]抽查实际后台字段及下载表。本轮限模拟店。 | 当前店读取无需极光，中文映射见 29 |
| 09 | 1688／Amazon 采集管理、妙手及美客多保存 | 做了待验 | 2026-12-13 | [第二轮易用性复验](ui-acceptance-checklist.md#step-8-usability)覆盖本项的界面操作。[第 8 步界面复验](ui-acceptance-checklist.md#step-8-rest)使用模拟数据。两种货源的记录、同步、成功后保留／删除已接。妙手和美客多有浏览器模拟记录。04 的希音 5/5 只证明希音路径。[原入口对照][delivery]、[ERP 验收步骤][legacy-check]。 | 各取一条 1688、Amazon 货源核对真实妙手入箱和重开回执。分来源核对妙手采集箱、美客多商品保存后的数据。 | 否，依赖货源站与妙手 ERP |
| 10 | TK 商品读取、指标及批量下架 | 做了待验 | 2026-12-13 | [第二轮复验](ui-acceptance-checklist.md#step-8-usability)覆盖 1000、5000、10000 件模拟读取及隐藏勾选下不同操作的范围。101／201 件离线样例覆盖按 100 件分组和后组异常。[开发版 64 件模拟](ui-acceptance-checklist.md#step-8-tk)核对按页选择、隐藏勾选、重载、CSV 商品 ID 和批量确认取消。[商品对接][product]、[实店清单 P0-00、P1-03][shop-check]。 | 核对商品 ID、库存与切店隔离。授权样本下架后逐件回读，确认失败及未确认的商品仍留在列表。 | 否，平台状态需 TikTok |
| 11 | 商品机会跨页选品与提报 | 做了待验 | 2026-12-13 | [第二轮复验](ui-acceptance-checklist.md#step-8-usability)使用 58 件模拟商品，核对两页选择与 ID 缺失提示。历史实店首屏为 524 个候选、1/27 页。新版选品、每类上限、停止及本地记录有实现。[模拟核对](ui-acceptance-checklist.md#step-8-tk)覆盖跨页选择、清空回全店、提报范围及待核对保护。[商机对接][opportunity]、[实店清单 P0-02][shop-check]。 | 先复核修改条件未搜索就导出时的页数。授权后实际切到第二页，跨页选品并核对每类上限。按商机和商品 ID 回查关联范围，区分已提交、审核及拒绝。 | 否，依赖 TikTok 商机回执 |
| 12 | 秒杀创建、续场、停止及结束 | 做了待验 | 2026-12-13 | [第 8 步界面复验](ui-acceptance-checklist.md#step-8-rest)后，单独复验[双主题选品、配置、确认、排期和进度](ui-acceptance-checklist.md#flash-v2)。模拟核对跨页 ID、SKU 价格及限购、取消和回执不明。历史泰国店只读 972/972 个候选。本机排期、占用处理、提醒和续场有模拟记录。[促销对接][product]、[实店清单 P0-04、P1-02][shop-check]。 | 核对官方活动 ID、时段、冲突商品、价格与限购。停止时逐批核最后一次提交，结束后回读活动状态。 | 否，本机路径依赖 TikTok。跨设备见 31 |
| 13 | 商品折扣创建及平台回读 | 做了待验 | 2026-12-13 | [第二轮复验](ui-acceptance-checklist.md#step-8-usability)核对隐藏勾选、226 个 SKU 跨页全选、模拟提交与回读、回执超时无重提。[第 8 步界面复验](ui-acceptance-checklist.md#step-8-rest)使用模拟数据。已接独立起止时间、SKU 折扣、每 SKU 总限购、每商品客户限购与创建请求。真实创建仍待验。[模块范围][modules]。 | 用获准的折扣活动单独核对活动 ID、商品范围、起止时间及两种限购。 | 否，依赖 TikTok |
| 14 | AI 标题、图片生成及按店／账号隔离历史 | 做了待验 | 2026-12-13 | [第二轮易用性复验](ui-acceptance-checklist.md#step-8-usability)覆盖本项的界面操作。[第 8 步界面复验](ui-acceptance-checklist.md#step-8-rest)使用模拟数据。图文、九种图片工作流、按店历史和妙手来源隔离有模拟记录。既有指定商品的保存回证见 04。[AI 接入][ai]、[实店清单 P0-03、P1-04][shop-check]。 | 先用已有历史验不同店、妙手账号和未标记记录。另行获准后核本人模型一次真实输出及费用，再从官方商品页回读多语言标题。 | 否，依赖本人 AI、妙手或 TikTok |
| 15 | 印尼双平台多仓、马来本土换图及追加主图 | 做了待验 | 2026-12-13 | [第二轮复验](ui-acceptance-checklist.md#step-8-usability)限换图入口、未连接提示、待核对及切店隔离。[第 8 步界面复验](ui-acceptance-checklist.md#step-8-rest)使用模拟数据。v0.2.116 已支持以上流程及追加第十张主图，模型和浏览器模拟已有记录。[发布变更][changes]、[实店清单 P0-01、P1-01][shop-check]。 | 有授权样本后只改指定槽位，重开核对非目标图片、逐 SKU 逐仓库存及两个平台的审核与生效状态。另验马来单平台和第十张主图。 | 否，依赖相应市场商品 |
| 16 | 正式 TikTok 上架最终回执 | 做了待验 | 2026-12-12 | 单件保存及四项回读已确认，仍为待上架。待验目标是正式平台商品 ID 和目标店回读。[上架交接][handoff]。 | 保留待验。待另行授权正式上架后，记录目标店、提交回执、平台商品 ID 及审核／刊登结果。 | 否，须另行授权平台写入 |
| 17 | 商家榜单、公开页面采集、视频下载与达人主页 | 做了待验 | 2026-12-12 | [第 8 步界面复验](ui-acceptance-checklist.md#step-8-rest)使用模拟数据。商家原生热卖榜、TikTok Shop／希音公开列表、商家／FastMoss 视频、达人主页各有实现和不同范围的模拟记录。[页内工具][page]、[原生页面验收][legacy-check]。 | 核对榜单导出及妙手入箱、公开列表翻页与 CSV 的商品 ID 和数量、视频实际下载文件、达人筛选后的导出。每个入口分别留结果。 | 否，依赖对应页面及媒体。云榜见 33 |
| 18 | 1688 跨境热卖、资源入口、汇率及更新动态 | 做了待验 | 2026-12-12 | [第 8 步界面复验](ui-acceptance-checklist.md#step-8-rest)使用模拟数据。1688 内嵌货盘、保留的资源链接、公共汇率及星轨版本记录已接。按约定只移除站斧浏览器和 TK SOU 两条合作外链。[资源对接][page]、[功能清单][modules]。 | 在安装环境核对货盘加载、保留链接的目标、汇率来源与日期、星轨版本记录与所装版本。 | 否，货盘、外站及公共汇率需各自可达 |
| 19 | 多鸿 V6 已接的读单、匹配及型号补填 | 做了待验 | 2026-12-18 | 保留 393 组 SKU 对照、图库、草稿、型号补填和[旧链接核对](duohong-order-v6-verification.md#entry-1218)。[本页自动匹配](duohong-order-v6-verification.md#page-match-1218)支持暂停、继续、备注筛选与保留冲突原单。6 单 8 件隔离通过。上次 [Ego 单笔实测](duohong-order-v6-verification.md#ego-installed-1218)覆盖 -63 和 -52，未写入。 | 本页匹配及原截图方式 1 提示待用户实测。完整保存与推单见 27。 | 否，依赖多鸿 V6 |
| 20 | 指定货源抽屉的统计文案 | 已验收 | 2026-12-12 | [发布用例][release]和第 6 步曾读到“有效 1 件”。0.2.118 本地开发版[平台抽屉](../tests/platform-drawer-smoke.mjs)已显示“有效货源 1 件 · 重复 1 条”。[商品管理复验](../tests/workbench-product-management-smoke.mjs)加一条无效链接后无效数为 1，移除后为 0，有效及重复数保持不变。 | 已结项。保留两组断言。 | 否 |
| 21 | 全局“秒杀快结束提醒”开关 | 没做／缺项 | 2026-12-12 | 原包 `floatingControls__chance__da92B.js` 列十个开关。[星轨页内配置][routes]有九个，秒杀排期里已有按店提醒。 | 对齐全局第十项，分别核对全局和单店设置对两个店提醒的实际作用。 | 否 |
| 22 | “秒杀引流”的地区显示条件 | 没做／缺项 | 2026-12-12 | 原包 `modules/f11e448977b917147c38.js` 按地区配置显示。[星轨商品工具栏][app]直接显示。该差异来自源码对照。 | 取有效地区配置样本，对照支持／不支持地区各一例，再核对按钮可见性及进入的店铺。 | 配置来源待核，需原版有效样本 |
| 23 | 官方标题优化页的独立工具 | 没做／缺项 | 2026-12-12 | 原包 `chance__chance__jczRt.js` 在 `product-name-optimizer`、`product-title-analytics` 挂载 TitleAnalytics。[星轨路由][routes]缺这两个入口，另有 AI 标题工作台。 | 逐条还原两条官方路由及站点处理分支，从页内入口验选词、编辑和结果。 | 否，业务依赖 TikTok 官方页面 |
| 24 | 图片旁的“国内同款”侧栏 | 没做／缺项 | 2026-12-12 | 原包 `modules/bf5da97474ac385daf33.js` 将当前图传给 1688。[星轨界面][app]已有预览和搜款采集，缺该侧栏。 | 从原版支持的商品、机会或榜单图片进入，验侧栏使用所点图片并能返回原列表。 | 否，依赖 1688 |
| 25 | TikTok 短链批量转换、成功项导出 CSV | 没做／缺项 | 2026-12-12 | 原包图标弹窗有“链接转换”，`geturl__background__4SXIS.js` 直接跟随 TikTok 重定向并规范化地址。[星轨图标][toolbar]打开工作台。 | 对照原流程验重复、有效及失败链接，核对成功项 CSV 的链接和条数。 | 转换不依赖极光私服，原弹窗有账号校验 |
| 26 | 通用批量开链接、逐项处理和恢复 | 没做／缺项 | 2026-12-12 | 原包 `modules/d93d0458a9012f781c8b.js` 有手动及妙手模式，本地保存任务。星轨支持指定希音货源，缺原版通用工具。[工作台范围][workbench]。 | 分别验手动和妙手模式，按数量开页，核对跳过、停止、重开后的进度和已处理项。 | 本地任务不依赖极光私服。妙手模式需 ERP |
| 27 | 多鸿原生图库关联及推工 | 做了待验 | 2026-12-18 | 已接入方式 1 图片名称与生产字段、[按筛选范围预览批量保存](duohong-order-v6-verification.md#page-match-1218)、保存回读、父单推送、独立开关和回执防重。旧单先保存工厂和型号，[带尾号的拆填行](duohong-order-v6-verification.md#suffix-1218)保存前复核原值和目录。含旧链接的整单只可手推。提交仅做隔离模拟。保留[原计划][order-plan]。 | 用户实测图片名对应的图库设计、保存回读、单单推送确认窗与逐单结果。 | 否，依赖多鸿 |
| 28 | 扩展图标的站点功能导航、条件安装教程和客服 | 没做／缺项 | 2026-12-12 | 原包 `PopupApp__popup__l5liB.js` 提供弹窗导航。星轨有独立安装文档，[工具栏图标][toolbar]直接切面板或打开工作台。 | 先确定哪些入口沿用星轨操作方式。对要对齐的入口核对站点选择、显示条件及目标页面。 | 部分，原客服依赖作者渠道。导航和教程可本地做 |
| 29 | 普通差评率、全局店铺统计、保证金及在途资金／回款 | 没做／缺项 | 2026-12-15 | [第六批](operations-same-account-handoff.md#ops-68-77)已核实插件显示字段、默认排序和筛选范围，按本账号已同步数据分开统计全局、基础分布和列表。仍缺[四项私服依据](operations-same-account-handoff.md#health-p01)，包括普通差评率、待处理合计、申诉中文映射、店铺风险标签。[网页第四批](operations-same-account-handoff.md#ops-86-93)只统计已有明文和明确到期时间，低于 90 分提示单列。忽略对极光待办的影响和同步状态映射仍待核实。原包财务归一化和分页有模拟对照，财务及官方授权在一期之外。[资金对照][page]、[原服务验收][private-check]。 | 取得获授权的脱敏响应和口径后核对边界值。财务另立范围后核对四类金额、币种与付款明细。 | 是，原版统计规则。资金源另需 TikTok |
| 30 | VIP 静默商品同步、原授权线路和远程配置缓存 | 没做／缺项 | 2026-12-12 | 星轨有手动读店及本地商品缓存。原版后台预检、云端调度、授权线路和远程全局配置清理缺服务。[商品对接][product]、[原服务验收][private-check]。 | 服务可用后验预检、手动优先、完整缓存及大店数量分支，另核普通／强刷配置时限。 | 是，极光预检、同步及配置服务 |
| 31 | 跨设备秒杀排期、服务端锁及诊断 | 没做／缺项 | 2026-12-12 | 本机排期和续场见 12。原版跨设备快照、运行诊断和服务端锁未接。[排期对照][product]、[原服务验收][private-check]。 | 有对应服务后用两台设备核对同店时段、锁的获取和释放、诊断记录及实际创建次数。 | 是，原云排期及锁服务 |
| 32 | 云提报／优化／妙手历史、私有词库、素材和侵权 | 没做／缺项 | 2026-12-12 | 星轨有本地提报和生成记录，可处理本机图片。云端记录、词库、素材库及侵权判定存在明确依赖。[私有服务对照][delivery]。 | 按历史、词库、素材、侵权分别确认授权及真实返回。分项留跨浏览器记录、素材回查或判定回执。 | 是，各自的极光私有数据／接口 |
| 33 | 云端销量榜内嵌、鉴权、分页和 POD 导出 | 没做／缺项 | 2026-12-12 | v0.2.116 保留外链。原远程榜单实读到登录提示，正文和导出还需授权。商家原生榜单见 17。[榜单复核][ui]、[原服务验收][private-check]。 | 取得原服务后验登录、地区、内部滚动表头、翻页及实际 POD 导出文件。 | 是，极光榜单正文和导出服务 |
| 34 | 达人 CRM 实时选人、选品、额度、邀约及站内信 | 没做／缺项 | 2026-12-12 | 联盟入口与抽屉开合有模拟证据。原版正文远程提供，完整任务、实际送达与续发未接。[达人对照][page]。 | 原服务可用后先验搜索、筛选、选品及分等级额度。有发送授权再逐人核邀约、站内信、拒收、停止及续发结果。 | 是，极光 CRM 和任务服务。另需 TikTok 联盟权限 |
| 35 | 原版 AI 视频、商品图试做、次数及报价 | 没做／缺项 | 2026-12-12 | 本人图文服务见 14。原视频任务、试用权益及云端报价未接。[AI 接入][ai]、[原服务验收][private-check]。 | 取得原协议和权限后验推荐商品、剩余次数、关闭后展示规则、报价及远程任务结果。 | 是，极光媒体任务及权益服务 |
| 36 | 极光个人中心、商业额度、充值支付和返现 | 没做／缺项 | 2026-12-12 | 原包有账户、条件充值及返现入口。项目已约定暂缓原作者账户和付费服务。[维护约定](../AGENTS.md)、[原服务验收][private-check]。 | 按约定暂缓。若以后恢复范围，先确认原账号、权益、支付及返现回执的来源。 | 是，极光商业账号、支付及返现服务 |

[release]: 0.2.106-workbench-refactor-handoff.md#02116-发布交接
[handoff]: 0.2.106-workbench-refactor-handoff.md
[changes]: ../CHANGELOG.md
[modules]: ../README.md#当前可用范围
[shop-check]: aurora-3.3.2-real-shop-checklist.md
[private-check]: aurora-3.3.2-real-shop-checklist.md#有原服务后再验收
[legacy-check]: 0.2.37-real-checklist.md
[delivery]: ../.trellis/tasks/11-24-business-parity-audit/research/0.2.37-parity-delivery.md
[product]: product-adapter.md
[opportunity]: opportunity-adapter.md
[workbench]: product-workbench.md
[page]: page-integration.md
[ui]: ui-coverage.md
[ai]: ai-providers.md
[duohong]: duohong-order-v6-verification.md
[order-plan]: order-matching-production-plan.md
[routes]: ../src/page-policy.js
[toolbar]: ../src/background.js
[app]: ../src/app.js
