# 商品管理对接

## 0.2.53 筛选商品布局

按确认的桌面预览整理商品名称、类目、天数、日期范围与快捷选项。类目菜单沿用 `5a7db32b9c128403ec49.js:115–128` 的多选和清空规则，弹层宽度上限为 360 像素，每行对齐箭头、复选框和类目名称。宽屏、窄窗及长泰文名称在模拟商家界面验证，实店复测单独记录。

## 0.2.52 类目缓存与日期范围

按 `5a7db32b9c128403ec49.js:115–128,147–174` 保留商品多选类目和曝光日期范围。商品管理、秒杀和商品折扣统一加载类目，每次读回同时更新选项与层级索引。覆盖先打开秒杀类目再返回商品管理的路径，检验展开、回显、搜索和清空。日期组对齐「开始日期　至　结束日期」，继续使用原日期字段及快捷范围。测试使用模拟商家资料，真实店铺单独复测。

## 0.2.50 商品筛选与曝光筛选

- `5a7db32b9c128403ec49.js:43–94,106–174,225–240` 的搜索表单保留独立草稿，类目为支持清空的多选 Cascader，最多显示一项路径，其余显示数量。`8bd4271ddd03e275f621.js:80–87,196–213` 确认原多选默认输出叶类目及完整名称路径。展开类目分支后可以直接勾选，选择即回显，点击搜索后应用结果。日期或曝光重置只作用于对应表单。
- `5fab57c86d2bac884153.js:32–105,155–191` 的 20 项曝光条件分别设置数值和运算符，运算符默认小于，顺序为大于、小于、等于。下拉和选项在面板文档中打开。商品读取开始、失败和缓存回填按局部更新处理，保留正在编辑的控件实例和焦点。
- 0.2.49 回归曾用 `selectOption` 直接设置运算符，也缺少所选名称断言。0.2.50 在已安装的 MV3 扩展和模拟商家页中使用鼠标点实际选项、日期及类目，用键盘输入商品名称、天数和曝光值，并检查筛选结果及清空。另验证 20 个曝光项在 390px 宽度下的实际操作，以及读取失败后输入和选区保持。
- 实店复测时，在扩展页重载后刷新商家后台，进入「商品管理」。在「筛选商品」键入名称或 ID、输入上架或修改天数，任选一个子类目，确认字段显示完整路径，然后点「搜索」。在「曝光筛选」将总曝光选择「大于」，输入阈值，点「应用筛选」并检查结果及重置。以上步骤均为读取与本地筛选，0.2.50 实店复测仍待完成。

## 0.2.36 秒杀活动配置

按原版恢复活动时间／模式的按钮式 Radio、原单位与例子、低价引流及限购排列。配置输入实时保留，列表重绘保留值和焦点；步进与手输精度分开，长按和边界状态按原控件。来源、原版实际运行对照与本轮独立验证见 [配置修正](../.trellis/tasks/11-24-business-parity-audit/research/0.2.36-activity-config.md)。不增加业务字段／模式／确认；实店提交仍由本人验收。

## 0.2.35 已确认促销差异修复

按原源码补齐确认后统一配置持久化、单／批 SKU 共用分页编辑器、排除元信息刷新／多面板订阅、完整／部分快照保存失败处理及确认与发送时钟。移除“沿用活动设置”额外选项；原统一设置的实际模式／数值直接显示，SKU 临时覆盖不落盘。折扣日期每次重新初始化，不随配置恢复。分组保存、读取中重置和结果分类也按审计依据修正。逐项来源、模拟范围、操作步骤与剩余业务见 [0.2.35 修复记录](../.trellis/tasks/11-24-business-parity-audit/research/0.2.35-promotion-differences.md)。本轮不新增实店通过结论。

## 0.2.33 秒杀原入口与确认

- 按用户截图及原 `a5515a6e7f731bed0e9e:2439–2456` 恢复两个主按钮。“查看店铺活动”实际新开当前商家 `/promotion/marketing-tools/management?tab=3`；折扣不带 `tab=3`。创建按钮按已应用条件显示“全店”“筛选后全部”或“(N)个”创建活动；已排除视图仍可操作，但只从可参与商品中取创建目标。
- 原 `:893–1058` 本来就有创建确认。本轮恢复其参与／排除摘要、时间与价格／限购／SKU 设置、默认且必填的活动标题前缀和“确定／取消”。移除个人版“预览活动”替代名称及原确认没有的额外预览内容。
- 查询、保存、SKU 设置和表头按截图及源码核对，移除重复重新加载、常驻范围和多加的 SKU 计数列。原可编辑的客户限购恢复输入；原秒杀载荷未使用该值，本轮不自行添加请求字段。
- 单 SKU 按原本地 onChange 更新，完成设置仅关闭。清空显式价格不能回退全局价，切模式先清空旧数值，明确清空限购为 0；创建前沿用原 1–89% OFF、价格及整数限购校验。来源、验证与本轮剩余项见 [0.2.33 入口修正](../.trellis/tasks/11-24-business-parity-audit/research/0.2.33-flash-entry-fix.md)。真实店铺创建仍单独待验。

## 0.2.32 秒杀查询与同步（2026-11-24）

- 按原 `modules/a5515a6e7f731bed0e9e.js:1463–1550` 分开保存全店与类目结果。类目全部分页成功才应用查询、商品和勾选；失败保留旧列表，显示独立类目错误，按原 `:770–775` 暂停创建。重试成功或重置解除该错误，重置不重读已保存的全店结果。
- 同步读取已应用的类目或全店，保留有效页码和仍可参与的勾选。全店同步首页失败仍显示旧结果；后续页失败继续保留已验证的部分读取。类目请求期间可继续编辑文本草稿或重置，旧响应不得覆盖新状态。创建后的刷新要求及当前 pending 不因恢复快照而丢失。
- 按原 `:2397–2435` 增加秒杀与商品折扣各自的“注意事项”，说明是 v3.2.2 的参考要求，最终以平台校验为准。显示已选、筛选后全部、全店或当前已读的预览范围；显式勾选失效时不静默缩减。折扣活动入口按原 `:326` 使用不带 `tab=3` 的管理页。
- 证据与本轮模拟结果见 [0.2.32 秒杀完善记录](../.trellis/tasks/11-24-business-parity-audit/research/0.2.32-flash-management.md)。商品机会仍保留已确认的列表及 524 件同类目预览首屏回证，不扩展其验收结论。
- 本轮用户截图是原版 3.2.2 秒杀页面，显示商品 972 件，作为界面参考；不计为个人版新版交互或真实创建通过。新版同步、类目恢复、SKU 设置及真实创建继续独立验收。

## 0.2.29 商品管理界面与操作（2026-11-24）

- 状态区、筛选按钮、商品操作、表头和页脚分页按原版使用顺序排列，沿用 Taste 视觉。GMV 总数使用当前已读商品，曝光区间更新成功后才应用新筛选。
- 秒杀引流会带入当前店铺的勾选 ID。批量优化在未选择时使用原版日期与曝光条件。清理无流量使用当前曝光数据；下架或删除收到确认后关闭结果即可重读商品。详见 [0.2.29 商品管理记录](../.trellis/tasks/11-24-business-parity-audit/research/0.2.29-product-management.md)。

## 0.2.28 商品管理和批量图片（2026-11-24）

- 按原版 `modules/16e2feb26a2bad9f7b15.js:375–425,2534–2552` 接入当前店铺缓存首屏、单条请求核对总数及虚拟列表，完整数据继续用于本页全选、筛选和导出。
- 标题详情、编辑表单、提交和读回改在商家页执行，保留商品 ID、人工验证、明确确认及审核稿核验。源码、批量图片及本地采集对照见 [0.2.28 完善记录](../.trellis/tasks/11-24-business-parity-audit/research/0.2.28-parity.md)。

## 0.2.27 商品与促销复查（2026-11-24）

- 创建后重读候选和关联活动。商品折扣预览按原版保留两位小数。SKU 覆盖对应的 SKU 消失时提示重新核对。
- 原版标题写回从商家页面执行，个人版仍走扩展后台。改用原执行环境之前需要核对商家会话的写入和读回。已有真实回证仍为 0.2.23 泰国店铺读取 972/972 件候选。详见 [0.2.27 复查记录](../.trellis/tasks/11-24-business-parity-audit/research/0.2.27-regression-audit.md)。

## 0.2.26 秒杀与商品折扣加载（2026-11-24）

- 原版 `modules/a5515a6e7f731bed0e9e.js:656–683,751–767` 先应用完整店铺快照，再用 `pageSize:1` 核对总数。个人版按已验证店铺、地区和接口来源缓存全店候选，数量变化时全量刷新。类目查询与手动重新加载直接读平台。创建活动时失效该店铺快照。
- 同一模块 `:2489–2520` 使用虚拟表格。个人版业务分页仍为 1000，列表仅挂载 24 行及滚动占位。本页全选仍作用于全部候选行。
- 模拟验证与用户店铺实际耗时分开。原版普通商品管理也有缓存优先及虚拟表格，对应 `modules/16e2feb26a2bad9f7b15.js:375–425,2547`，不属于本次秒杀／商品折扣调整。

## 0.2.24 秒杀管理布局（2026-11-24）

- 按用户截图重排 Taste 页面。活动配置分时间、价格、限购三组，商品搜索、读取状态、店铺活动和预览放到商品表上方。宽屏并排，窄屏纵排。
- 商品缩略图取原版 `modules/a5515a6e7f731bed0e9e.js:1611–1639` 使用的 `image.thumb_url_list[0]`。关联活动名称来自同一候选响应里的 `abnormal_infos[].overlap_promotion_list[].seller_promotion_infos`，原版见同文件 `:96–103,1657–1702`。沿用候选接口及创建流程。
- 模拟验证通过 130 项单测及两套浏览器检查。1440 和 390 宽度检查分组、长泰文标题、候选数据展示及表格滚动。模拟创建与失败处理回归通过。
- 真实店铺回证：用户提供的泰国截图显示个人版 0.2.23 已读取 **972/972** 件候选商品，店铺时区为 `Asia/Bangkok`。0.2.24 界面及真实创建、价格异常、活动冲突待店铺验收。

## 0.2.23 秒杀候选读取与人工验证（2026-11-24）

- TK 极光 v3.2.2 的 `project/components/api__chance__6jBIZ.js:292–315` 将基础模式交给 `fetchPromotionProductsInContent`。 `productDataContentClient__chance__03hcE.js:101–134,242–245,880–919` 再通过商家页 MAIN world 发起查询。个人版候选查询改用同一路径，沿用已确认的店铺、地区、分页及查询参数。
- 原版 `productDataContentClient__chance__03hcE.js:432–448` 和 `tiktokApi__background__cp2NQ.js:390–431` 在非空挑战头或相应业务码时判断人工验证。个人版读取移除对 `x-tt-verify-id`、CSRF 标记和空挑战头的判定，独立报告 HTTP 和业务错误。平台真实挑战继续提示在商家后台完成人工验证。
- 模拟验证通过 130 项单测和两套浏览器检查。泰国本地与跨境均从商家页面读取，成功响应带普通响应头仍显示商品；本地模拟收到嵌套 10000 时提示人工验证，信号清除后重试成功。未发送真实商家 API 请求。
- 真实店铺：用户反馈原生页面正常，0.2.22 个人版仍提示人工验证。发布 0.2.23 时尚无实际响应内容，随后用户以截图确认候选读取成功。

## 0.2.22 已实现功能前置条件复查（2026-11-24）

对 19 个源 JS 文件及使用中的原控件字段完成限制排查。仅修正有明确源码／已接通协议依据的差异；详细逐项证据在 Trellis 的 business-restriction-audit 任务 research.md。

- 秒杀后续页失败时，允许使用前面已验证的当前店铺商品进行预览及创建，仍显示读取错误和实际数量。原版 `e75b75729e4ed3ab0f66:125–155` 返回 partial，`a5515a6e7f731bed0e9e:656–659,718–742` 将此快照作为可操作数据。未放宽每页数量／ID 校验，也不使用失败页的商品。
- 全局折扣和立减字段改用小数步长，修正原 HTML 默认 step=1 造成的额外阻挡。原版 `a5515a6e7f731bed0e9e:2095–2146` 没有整数精度要求。每组商品数 10–2000、小时步长、SKU 总限购整数、折扣 1–89 等原规则保留。
- 清理无流量不再额外要求已读商品数等于全店总数；按已读商品及成功获取的曝光指标预览，仍需确认才下架。原版 `16e2feb26a2bad9f7b15:1546–1549` 直接筛选当前商品集合。
- 官方 AI 建议允许同域、同商品的 `/product/edit/` → `/product/local/edit/` 平台跳转（含查询参数），仍复核店铺并仅应用当前表单。原版 `ProductEdit__chance__jujg9:140` 支持两个路径。两分钟意图生命周期有原版 `backgroundMethods__background__1C5sJ:15` 及 `productEdit__background__jkOnD:33` 依据，予以保留。
- 当前店铺身份不再要求未被商家请求使用的 global_seller 字段；成功码、seller_id、shop_region、本地／跨境路由及前后店铺一致性检查保留。原版 `methods__background__klPCJ:478–492` 的全局商家绑定信息，与 `:508–517` 地区判断和 `tiktokApi__background__cp2NQ:888–905` 的店铺请求身份分开处理。
- 标题编辑允许原版接受的空 selling_method 或空 id；`d0c7994e6006c277ff7e:116–118` 用空值语义判断。特殊商品、审核稿、只读字段、单仓库、SKU 完整性和标题规则都有原版依据，不作删除。
- 商机与自有 AI 的同类限制修正见对应笔记。仅保留入口但尚未接通的工作流未因此被强行启用；原作者账号权限继续暂缓。

模拟验证：构建、全量离线 130 项及两套浏览器检查通过。回归涵盖 1000/1001 商品读取时第二页失败，仍只提交勾选的 1 件且小数折扣价格为39.75，之后可续读补齐；商品51/101时可预览无流量条件；同商品本地编辑路径跳转；无 global_seller 的店铺读取；GIF、16MB参考图、自填尺寸与一次请求数量参数。源函数对照覆盖商机可选配置及空销售方式。报告在本机 reports/。真实店铺及真实付费 AI 本轮未操作，验收仍单独待完成。

## 后续阶段

1. 商品管理收尾。0.2.15 已按 `modules/a5a750935470a41ccd72.js:199` 接入商品列表和 GMV／曝光缓存的分类清除。
2. 官方 AI 建议。0.2.17 接入商家编辑页，按 `project/components/ProductEdit__chance__jujg9.js:46` 使用官方建议控件并跳过品牌。原版最后自动提交，个人版由用户检查表单后点商家页面的“更新”。测试使用模拟商家编辑页，真实页面待验。
3. 秒杀引流。0.2.21 修正个人版误加的欧洲地区请求限制，保留 0.2.20 的价格排除、冲突排除和有限顺延。当前可按原版商家路由请求候选和创建，由 TikTok 判断可用性及权限。原作者动态配置实际值仍未知，但不作为商家接口的前置门槛。个人版真实店铺验收、未知结果后的自动拆批重试继续待办。
4. 侵权检测及筛选依赖原版账号权限与检测配额。按目前约定保留功能入口、状态和比例筛选，暂缓授权接入。此项不阻塞前面的阶段。

## 0.2.21 源码复核：入口显示与商家接口分离

### 更正结论与证据

0.2.18–0.2.20 把欧洲内置菜单条件当成了个人版秒杀读取／创建的国家白名单，非欧洲身份在发请求前直接返回 unconfirmed。这是个人版自行增加的业务限制，现已移除。此前“必须先拿到原版 CLF 才能验收泰国”等说明不再适用。

- `project/components/ProductOpportunityModal__chance__5yFRY.js:422,1202–1205` 的 `flash.oepnRegion || OM_ALL_REGIONS` 控制菜单是否显示；商品管理按钮另见 `modules/16e2feb26a2bad9f7b15.js:2260`。这些仍是原版 UI 规则，不代表所有国家都显示，也不是商家接口权限。
- `modules/a5515a6e7f731bed0e9e.js:215–247,686–708` 从当前店铺读取秒杀商品。`project/common/tiktokApi__background__cp2NQ.js:888–988` 检查卖家、地区和请求上下文后请求 promotion/search_products，没有上述名单检查；创建 `:991–1067` 沿用商家上下文及平台结果，也不读取 `flash.oepnRegion`。
- `project/common/constantRegion__chance__kYXlZ.js:12–44` 已有 LOCAL-TH→seller-th.tiktok.com 与跨境地区的路由。个人版继续通过已读取的国家、本地身份和 API 来源绑定当前店铺；未映射地区仍报接口地区不支持。没有把任意国家追加到原作者配置中。
- `src/flash-sale-adapter.js` 移除读取及 verifyFlashSaleSeller 中的 OMNIA_REGIONS 前置检查；`src/app.js` 移除 unconfirmed 死分支，入口说明改为使用当前商家会话。价格／冲突规则、店铺隔离、人工验证、平台权限、pending 存储保持。

### 用户原版截图证据（2026-11-23）

用户提供原版 3.2.2 秒杀管理截图：显示“商品(972)”、泰文商品、泰铢价格及 W-TH 关联活动标签。它支持“原版该界面能够显示泰国业务数据”，反驳把欧洲内置列表当作全部业务范围。截图本身没有给出 TH／LOCAL-TH 身份响应、完整 CLF 数组、实时请求或成功创建记录，不能据此假称个人版真实接口验收通过。真实商品内容未复制进模拟测试或版本包。

### 模拟与真实验收分别记录

- 模拟：构建、123 项离线测试及两套浏览器检查全部通过。泰国本地使用 seller-th.tiktok.com，跨境使用 api16-normal-sg.tiktokshopglobalselling.com；两条链路均完成读取、SKU 指定价／总限购、Asia/Bangkok 单场预览、确认模拟创建及平台权限拒绝，本地另验证人工验证后重试。长 ID 保持字符串，实际请求窗口为预览的一小时。浏览器外部请求 0，真实店铺登录 false。报告见本机 reports/page-integration-check.json 的 flashSaleThai，截图 flash-sale-thai-local.png／flash-sale-thai-crossborder.png 已检查。US 场景也已验证能到达候选接口，不再提前拦截。
- 真实：目前仅有上述用户原版页面截图；个人版 0.2.21 的真实店铺读取、创建、价格异常及活动冲突仍未执行。可直接在自己的已登录店铺按单件／单场方式验收，不再要求先导出原版配置。
- 原版动态配置：完整实际值仍未取得，仅在进一步比对原版菜单显示时需要；不阻塞个人版商家接口验收。暂缓原作者账号权限接入的约定不变。

## 0.2.20 地区复核与失败后处理（历史；地区请求门槛已由 0.2.21 更正）

### 地区配置证据

- 商品管理按钮仍以 `modules/16e2feb26a2bad9f7b15.js:2260` 的 `flash.oepnRegion` 为准。对恢复目录 `modules/`、`project/`、`resources/` 再次查找，只找到三个读取点（含同一组件的恢复副本），没有实际地区数组。
- `project/background/userInfo__background__9fn2w.js:35–45,88–96` 按当前地区调用 `getclf` 并缓存；`project/common/mycrypto__chance__gmEeH.js:103–116` 解码读取。该链路说明配置按地区下发，不能由商家 API 域名映射推出开关值。本轮未调用原作者服务、未接原作者账号或权限，也未填入推测值。美国、泰国等入口保留待核对提示。
- 独立秒杀侧栏的条件在 `project/components/ProductOpportunityModal__chance__5yFRY.js:417–422`，动态配置之外，版本不低于 2.3.12 可使用 `OM_ALL_REGIONS`。`constantRegion__chance__kYXlZ.js:8–10` 明确为 GB、UK、IE、NO、AT、BE、CZ、DE、ES、FR、GR、HU、IT、NL、PL、PT 及其 `LOCAL-` 变体。个人版把国家和本地店身份分别保存后路由，欧洲本地及跨境分支均验证；这项内置条件不代表其他地区已获确认。

### 原版规则与个人版实现

- `modules/d8a6edb4a296381631ba.js:226–255`：精确 `product abnormal` 且有失败商品明细时，按商品整体排除，剩余商品只重试一次；保留原 SKU 价格和总限购量。全批价格异常时不提交空批次。
- 同文件 `:257–295`：错误码 17003212 或原文“已在所选时段内报名参加其他促销活动”触发冲突处理。有剩余商品时排除点名冲突项后继续；全批冲突时，小时模式按设置时长平移整个活动窗口，最多 5 次，自定义时间不顺延。排除后的重试标记与顺延后的重置沿用源码。顺延名称按同文件 `:154–158` 改为实际开始时间，使用店铺时区。
- `src/flash-sale-task.js` 负责上述流程，每次仍通过原有后台锁、当前店铺核验和 pending 存储提交。失败明细缺失、ID 无效或不属于当前批次时，不据此猜测重试。预览说明自动处理规则，结果展示排除 ID／原因、顺延次数和实际店铺时区时段。后续 RPC 抛错时仍保留先前排除和顺延记录。
- 原版同文件 `:376–420` 的缩小批次仅对 transient／结果不明分支使用。本轮保留 0.2.19 的未知结果停止核对策略，未把 HTTP 502、网络中断、响应解析异常自动拆批或重发。`tiktokApi__background__cp2NQ.js:1033–1067` 也将这些情形标为结果未确认。人工验证、权限拒绝、切店和用户停止均阻止后续自动请求。

### 模拟验证（2026-11-23）

`npm run build`、120 项离线测试及 `npm run test:browser` 全部通过，最后同步名称与请求计数后再次通过页面集成模拟。验证使用离线响应与独立浏览器商家页面，真实外部请求为 0、真实店铺登录为 false。结果见本机 `reports/page-integration-check.json` 和 `reports/flash-sale-recovery-*.png`；结果截图已检查，沿用 Taste。

| 验证项 | 模拟结果 |
| --- | --- |
| 欧洲本地／跨境路由，US／TH 未确认时不请求候选接口 | 离线通过 |
| 价格排除、重复价格失败不再排除、全批价格异常不空提交 | 离线通过 |
| 连续部分冲突、全批冲突顺延、自定义不顺延、最多 5 次 | 离线通过 |
| 长 ID、SKU 价格与限购保持、无效失败明细不自动写入 | 离线通过 |
| unknown／pending／权限／验证停止，等待期间停止，切店前置核验 | 离线通过 |
| 排除后顺延再遇 RPC 异常，记录仍保留 | 离线回归通过 |
| 扩展真实 RPC／storage 的价格、部分冲突、顺延、自定义、排除后 502 | 浏览器模拟通过；均未使用真实商家接口 |

浏览器中的价格异常及部分冲突场景各请求 2 次，商品数由 3 减至 2，SKU 载荷与原窗口保持一致；全批冲突请求 2 次，3 件商品保持，窗口平移 2 小时；自定义冲突只请求 1 次；价格排除后 502 共请求 2 次后停止，重载仍显示待核对记录。首次浏览器运行遇到自定义失败文案的测试定位器精确匹配问题，改为匹配含明细的结果单元格后全套通过。

### 真实店铺验收（单独记录）

本轮没有使用真实登录店铺，没有向真实店铺创建活动。以下均为待验收，不能由模拟通过替代：

| 项目 | 状态及所需证据 |
| --- | --- |
| 地区开关实际值 | 完整值待核对，仅用于原版菜单显示对照；0.2.21 起不阻塞商家接口验收 |
| 候选商品及 SKU 价格 | 待个人版真实店铺读取，与平台列表、币种、库存对照；已有用户原版泰铢商品界面截图，单独记录于 0.2.21 |
| 价格异常后排除 | 待本人确认提交后核对实际错误明细、剩余活动与排除商品 |
| 部分／全批冲突及顺延 | 待在活动记录核对最终商品、起止时刻、店铺时区和顺延次数；自定义时间不移位 |
| 未知结果恢复 | 待核对商家活动记录后手动确认，确认前不重新提交 |

## 0.2.19 秒杀活动创建（历史）

- `project/common/flashSaleSkuSettings__chance__2Jjk8.js:8–75` 及 `modules/d8a6edb4a296381631ba.js:107–135` 定义单 SKU 折扣、立减、指定价、精度和总限购量。客户限购保留展示，原版秒杀创建载荷未读取该值。
- `project/common/promotionTime__chance__b5pea.js:15–39` 使用已核对店铺的 `timezone_name`。`modules/d8a6edb4a296381631ba.js:16–31,330–344` 定义自定义 72 小时分段和按小时顺延。提交使用用户在店铺时区预览的时段，若首场等待过久已经开始，需要重新预览。
- `project/common/tiktokProductData__background__2HZsl.js:184–198` 及 `project/common/tiktokApi__background__cp2NQ.js:991–1077` 的创建路径和载荷已接通。结果区展示活动 ID、平台错误及商品失败明细。平台明确拒绝的价格与时段冲突暂时直接报错，原版自动排除、顺延、缩小批次和重试待接续。对网关、网络等未知结果停止，记录按地区与卖家保存，商家后台核对后继续。
- `project/background/userInfo__background__9fn2w.js:35–45` 通过 `getclf` 取 `region` 对应的配置，`project/common/mycrypto__chance__gmEeH.js:103–116` 从原扩展本地配置读取。当前材料缺少实际下发值，泰国等地区的入口继续保留待核对提示。
- 98 项离线测试及浏览器模拟通过，覆盖夏令时和 72 小时分段、SKU 指定价和限购载荷、长 ID、创建成功、网关异常后停止和权限拒绝。未向真实店铺提交活动。

## 0.2.18 秒杀管理源码对照

- 商品管理按钮以 `modules/16e2feb26a2bad9f7b15.js:2260` 的 `globalConfig.flash.oepnRegion` 为准，回调传入侵权检测商品 ID 并切换到秒杀管理。当前恢复文件中只有配置读取点，缺少实际下发值。入口保留说明，泰国等依赖动态配置的地区尚待核对。侧栏使用 `project/components/ProductOpportunityModal__chance__5yFRY.js:417–422` 的独立条件，可按 `project/common/constantRegion__chance__kYXlZ.js:8–10` 的欧洲地区及 `LOCAL-` 变体读取。
- 候选商品和 `products[].skus` 来自 `/api/v2/promotion/search_products`。请求体参考 `project/common/tiktokProductData__background__2HZsl.js:337`，全量读取和页校验参考 `modules/e75b75729e4ed3ab0f66.js:34–171`，每页 1000。HTTP、人工验证和响应异常单独提示，后续页失败保留已读数据。
- 默认折扣、顺延时长和次数参考 `modules/a5515a6e7f731bed0e9e.js:289–300`，最低价 SKU 和取整规则参考 `project/common/flashSaleSkuSettings__chance__2Jjk8.js:9–46`，每组 70 件参考 `project/common/constant__chance__54el5.js:81–83`。当前预览支持全局折扣和立减及活动分组。按小时顺延预览给出预计场次，自定义时间预览展示所填起止，具体分段、时区处理、SKU 单独设置及创建待下一阶段核对。
- 97 项离线测试通过。浏览器模拟验证德国本地店铺的读取、美国店铺的地区配置待核对提示、响应异常重试、长商品和 SKU ID、零库存、默认秒杀价和顺延场次。模拟链路没有活动创建请求，真实店铺待验证。

## 0.2.14 商品管理补齐

- 商品和 GMV 缓存保存在 IndexedDB。商品按 `origin / region / sellerId` 隔离，GMV 加上日期范围。原版参考 `modules/ab7f9d6c74140ff0945e.js:40` 和 `project/utils/productCacheDB__chance__1KLNa.js:314`。个人版先读取当前店铺和第一页核对总量、接口页长及首页商品，确认后复用后续页。每批成功页落盘，重试只读缺失页。主动重载商品会刷新全部页，主动重载 GMV 只刷新选定日期的指标。
- 三级商品类目复用原版 `preload_all_categories`。按 `modules/16e2feb26a2bad9f7b15.js:606` 将勾选类目展开到后代类目后筛选全店商品。
- 清理无流量按 `modules/16e2feb26a2bad9f7b15.js:1546` 的上架天数、修改天数和曝光阈值筛选。默认 7／7 天、曝光小于等于 0，可切换近 7／15／30 天。完整曝光请求成功后才显示可操作结果。AI 激活进入本人模型的多商品预览工作台。
- 下架、删除使用 `modules/e7d15fa7a53b53e1121f.js:1259`、`:1322` 的原版接口及请求体。下架按 `modules/8114eab78951ac969fd0.js:5` 处理失败 ID，批量删除逐件处理。标题修改按 `modules/d0c7994e6006c277ff7e.js` 重建商品编辑请求，并按 `project/components/productDataContentClient__chance__03hcE.js:645` 的明细、表单、写入及读回流程处理。保留当前店铺验证、明确确认、审核状态和结果未确认提示。验证使用模拟接口。
- 侵权检测需要原作者 `/api/infringement-check` 的授权及配额，见 `project/api/checkInfringement__background__91Cfn.js:98`。原作者账号仍按约定暂缓，检测和结果筛选尚未接通。秒杀引流及官方 AI 建议仍待接入。

## 0.2.13 商品管理源码对照

- `modules/16e2feb26a2bad9f7b15.js:395` 打开商品管理时加载全店商品。`modules/ab7f9d6c74140ff0945e.js:225` 先读总量和接口页长，再并发两页读取。个人版首批到达就显示数据，继续读后续批次。加载失败时保留已读数据并显示出错页。
- `modules/16e2feb26a2bad9f7b15.js:674` 与 `modules/f2bd526f042702b94c25.js:30` 按曝光大于 0 的商品数除以商品总数，四舍五入为覆盖率。GMV 独立按日期读取全店指标，并继续读取接口报告的后续页。
- `modules/16e2feb26a2bad9f7b15.js:1021` 用全店筛选结果做本地分页，页面选项为 50／100／500／1000。`同文件:2055` 导出全店已读商品或当前勾选商品。`modules/5a7db32b9c128403ec49.js:165` 提供近 7／15／30 天日期快捷选择。
- 待补齐原版 IndexedDB 缓存与断点恢复、类目树、侵权检测与筛选、清理无流量、秒杀引流、批量优化、店铺写操作。已完成的读链路以模拟商家响应为验收依据，真实店铺待验证。

## 历史接入记录

0.2.11 按原版将商品列表和曝光指标分开加载。原版 `modules/e0fe2b8177790d47c7e5.js:166` 单独加载指标并按店铺和日期读缓存，`modules/16e2feb26a2bad9f7b15.js:411` 独立读取商品缓存。0.2.10 的个人版在一次读取里串行等待商品、指标和店铺复核。现版先返回确认过的列表，再用一次性凭据读取这一页的指标。跨境接口前后的身份检查继续保留。数据回填验证标签、面板、店铺、日期和列表代次。个人版仍按页请求，这次没有增加持久商品缓存。

慢接口模拟在指标尚未返回时检查商品行和加载状态，随后验证指标补齐、未提交的筛选文字保留，以及跨面板凭据和在途旧页面结果被拒绝。真实响应耗时仍待店铺复测。

`src/product-adapter.js` 的 `readProducts` 从已登录的商家标签页读取当前店铺商品。0.2.9 将扩展面板的读取能力与页面工具条的路由条件分开，商家首页也可取数。

`options`: `page`（1 起）、`pageSize`（默认50，1—100，原上限100）、`includeMetrics`（默认 true）、`dateRange:[YYYY-MM-DD,YYYY-MM-DD]`（默认与原版一致近7天）、`expectedSellerId`（可选，切店铺防护）。每次只拉一页商品和该页最多100商品的指标；不自动遍历全部店铺商品。

非跨境总入口的商品管理页已有原生列表请求时，扩展复用其 API 来源、店铺 ID 和允许的参数。商品管理页缺少原生请求或用户从其他商家后台页面打开时，扩展后台在当前商家域请求 `/api/v3/seller/common/get`。用返回的 `seller.seller_id/shop_region/seller_type` 和原版 `constantRegion` 映射定位列表及指标 API。若当前标签中存在同店铺、同商家来源或已确认地区 API 来源的请求，则补充允许的原版基础参数。最后复核店铺身份和标签页上下文。

原版由全局请求监听维护 `SELLER_USER_STORE` 和公共请求参数，并按配置选择页面请求或后台请求。相关代码见 `modules/f2815b55e7d479310ed2.js:29`、`project/background/sellerIdentityChange__background__fIilG.js:54`、`project/components/productDataContentClient__chance__03hcE.js:280`、`project/components/api__chance__6jBIZ.js:182`。个人版按当前标签确认店铺身份，并按需读取同页基础参数。数字店铺 ID、地区映射和原列表字段沿用源码依据。

## 静态证据

- `tk-aurora-analysis/project/common/tiktokProductData__chance__bc4kF.js` 32—42行：GET列表 `/v1/product/local/products/list`；指标 `/v2/insights/seller/ttp/product/list`。
- 同文件 `buildShopProductsQueryParams` 315行附近：page_number/page_size/sku_number/is_need_target_stock/same_product_page_size/product_sort_fields/product_sort_types/tab_id。
- 同文件 `buildProductMetricsRequestBody` 329行附近：request.time_descriptor/search/filter/list_control，指标分页0起，每页100，gmv倒序；结束日期加一天。
- 同文件 `simplifyShopProduct` 419行附近：名称、图片、类别、价格区间、库存、创建/修改时间。适配只输出实际存在的数据，库存缺失为null，不填虚构0。
- `project/common/tiktokApi__chance__2Pe95.js` 583—684行：GET credentials:include，data.products及total_product_count。
- `project/common/methods__background__klPCJ.js` 478—545行：读取卖家身份、当前店铺地区及店铺类型。
- `project/common/constantRegion__chance__kYXlZ.js` 8—44行：本地、美国、欧洲和其他跨境 API 域名映射。
- `modules/e0fe2b8177790d47c7e5.js:55`：`getRecentDaysRange(7)`；172—190行向指标API传日期、productIds、metricsOnly。
- `project/common/date__chance__6LXR1.js:18`：近7天默认日期；30行：addDays实现。
- `modules/16e2feb26a2bad9f7b15.js:574`附近：以`item.meta.product_id`匹配商品并使用`item.stats`。

## 返回

`{products,total,page,pageSize,hasMore,context:{sellerId,origin,pageUrl},warnings,metricsLoaded,dateRange}`。
每商品 `{id,title,image,price,promotionPrice,stock,categoryId,categoryName,create_time,update_time,product_status,gmvInfos:{stats}}`，ID为字符串；原数据`gmvInfos.stats`包含原四个默认指标与其他指标，无指标保持空对象，不能当0。JSON解析在字符串外精确识别大整数token再转换为字符串，避免JSON.parse先损失商品ID精度；任何已是非安全number的ID拒绝。

当前按静态代码还原协议，需在本人实际登录店铺验证接口。API、认证或风控失败不绕过，不假称成功；仅秒杀平台明确拒绝的业务错误按上方规则处理，未知结果不自动重试写入。指标失败仍返回已读商品及warning。

## 后续补充

- `minPrice/maxPrice` 原样返回 `price_range.min_sale_price/max_sale_price`，缺失为null，不转换分/元。原版列表缓存 `simplifyShopProduct` 直接保留这两个值到 `min_price/max_price`；ProductManagement CSV导出读取该缓存字段。视图转换处的乘100不应用到CSV数值。
- `discount_ratio/display_promotion` 按 `simplifyShopProduct` 的比例与关联促销文案形成；不完整价格导致NaN/Infinity时保持空值。
- `tiktokglobalshop.com` 已依据原 `resources/manifest.redacted.json:48` 纳入页面域校验。
- `src/request-observer.js` 为独立经典脚本，供manifest的 `document_start/world:MAIN` content_scripts接入。观察fetch和XHR的两个原只读端点，缓存每端点最近一份 `{origin,sellerId,headers,at}`；header仅允许原静态 `x-tt-oec-region`（国家/地区字符）和 `agw-js-conv:str`。不读body/response，不缓存完整URL，不发消息，不读取cookie/authorization或其他认证header。正常请求直接返回原fetch Promise或XHR结果，观察失败不阻止原请求。
- 使用页面观察的分支仅在记录的 origin/sellerId 与已捕获上下文一致时使用请求头。列表和指标分别使用对应端点的记录。跨境后台分支从当前店铺身份设置请求头。

离线验证已运行：用隔离 VM 和模拟 fetch 响应执行真实自包含函数，验证单页两次请求、大整数商品 ID 原始 token 保留、GMV对应、stock=0保留、结束日期加一天、动态签名参数不复制及缺少请求上下文时拒绝。追加验证fetch返回同一Promise、XHR原参数及返回值保持；仅记录两项allowlist header，其他域不记录，不存body/完整URL/auth值；原价数值不换单位，匹配店铺header被用于对应请求。该检查不等同于真实店铺验证，跨境 API 仍需实际店铺核验。
