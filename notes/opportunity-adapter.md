# 商品机会：v3.2.2 源码与只读接入

[开发版商机界面](ui-coverage.md#step-8-tk)分开显示列表搜索和提报范围。当前商机类型参与提报，列表搜索词与列表类目不改变商品选择。手动清空选品恢复全店，已选商品全部失效时仍禁止回退全店。见[界面验收](ui-acceptance-checklist.md#step-8-tk)。

**待复核**　现有 `exportOpportunities` 用上次读取的总数计算页数，查询参数取自当前控件。改了关键词或类目但还未搜索时，导出页数可能与新条件不一致。后续用两组不同页数的模拟条件核对，当前仅保留原流程。

## 极光 v3.3.2 商品选择与提报分页

- 选择商品使用当前店的商品列表和曝光数据。已选 ID 可跨页保留，整批曝光缺失时有独立提示，已进入指标计算的单件缺失值在选择器的快捷筛选中按零判断。清空选择后恢复原全店提报。
- 提报先在最新商品分组中定位用户所选 ID，仅遍历仍有选中商品的类目。找不到的 ID 记入日志；全部失效时不回退到全店。类目上限默认 100，可设 1–500。每页请求 100 条，后续页失败时保留已返回的商机。
- 同时传入商机和商品选择时，按商机类目与已选商品取交集。用户在分批提报中点停止时，已收到的回执继续计入进度并保存，本轮剩余批次停止发送。原版对应 `5yFRY` 的选中商机提报分支。
- 原包依据为 v3.3.2 的 `8iho1`（选择器）、`1zEP6`（快捷筛选）、`bHmW2`（选中范围）、`fUROd`（分页）和 `5yFRY`（提报入口）。离线测试检查实际提交参数，浏览器夹具检查选择、快捷筛选及清空。真实商家提报仍按已有授权范围单独验收。

## 0.2.61 读取优化

商品机会保留原服务端分页、筛选、导出及提报规则，合并当前相同作用域的重复读取。已采集平台标记按来源 ID 和平台索引查询，避免每页复制全部采集记录。切店、切地区和页面变化后旧结果失效。1000／5000／10000 条本地记录验证与数据升级见 [本轮规范](0.2.61-performance-and-recovery.md)；以下实店回证边界继续保留。

## 真实店铺验证

- 2026-11-24，用户确认商品机会在真实店铺读取正常。本条回证覆盖列表读取。店内匹配预览、提报、采集和分批导出仍分别验收。
- 2026-11-24，准备阶段用户选择自行验收店内匹配预览，已准备 [0.2.31 实店验收单](opportunity-real-shop-checklist.md)；该阶段未读取真实店铺商品。
- 2026-11-24，用户随后回传 0.2.31 实店截图：商机 `gantz figure` 的“店内匹配预览”显示“同类目有库存商品 524 件”，首屏可见商品图、名称、长 ID 和正库存数值，页码为 `1 / 27`，上一页禁用、下一页可用。记录为同类目候选读取与首屏展示的实店回证；截图不证明已实际翻页，也不替代后台商品类目／库存准确性抽查。全店候选回退、空结果、另一商机、店铺切换、人工验证后重试、已采集标记和导出仍分别待验。地区及耗时未提供，不从商品语言推定地区。详见[截图回证记录](../.trellis/tasks/11-24-business-parity-audit/research/0.2.31-real-shop-handoff.md#实店截图回证2026-11-24)。

## 0.2.31 已采集标记与店内匹配

- 按 `modules/d41d6e4f009eeaedc7ff.js:159–174`、`modules/5e30d95c411f1cc8af7c.js:155–205` 汇总采集平台。个人版通过现有 IndexedDB 的店铺、地区与接口来源作用域查询，按商机长 ID 回填 1688／亚马逊标签。切回商机列表时刷新本地状态。
- 店内匹配先读取当前商家的在售商品及库存，根据原版类目字段优先展示同类目有库存商品。没有同类目结果时，展示并标明商家在售候选。预览使用原版无缓存的分批读取路径，商品机会列表和店铺隔离沿用现有逻辑。
- 本次预览仅发商品读取请求。提报包含写入与部分类型的标题修改，继续作为独立阶段。以图搜款及提报记录仍保留入口。

## 0.2.22 前置条件更正

重新直接执行 `modules/e7d15fa7a53b53e1121f.js:703–732` 核对发现：地区配置是可选的 extraGet 覆盖，缺失或没有匹配项时，原版仍发送基础请求。个人版之前“缺少配置就停止”的测试和实现是额外限制，已更正；不补造 opportunity_type 或其他类型值，数值 0 仍按原版严格相等匹配。

菜单保留原版 20／50／100，但不再把这些显示选项当成请求函数的页长白名单；函数接受正整数，结果由平台判断。新增与隔离原函数比较的缺配置、不匹配、0 类型和页长 1／25／500 回归。登录、人工验证、店铺切换、真实列表结构和类目三级规则保留。原版 `d41d6e4f009eeaedc7ff:433–443` 本身禁止空列表导出，该条件保留。

## 0.2.12 核对结果

| 项目 | 本次改动与依据 |
| --- | --- |
| 打开及取数 | 商家后台主面板可直接进入商机。按当前店铺身份和地区映射选择接口，使用 `modules/e7d15fa7a53b53e1121f.js:703` 的请求体。移除了等待商家原生列表和继承其筛选的逻辑。网页内自动整页工具条仍根据原商机路由出现。 |
| 地区类型 | 按 `modules/e0fe2b8177790d47c7e5.js:105` 初选 `op.list[0].val`，按 `modules/d41d6e4f009eeaedc7ff.js:775` 在面板切换，回到第一页并带上当前筛选。2026-11-23 读取原版 `getclf` v3.2.2 公开配置，核对 27 个地区及其 27 个 `LOCAL-` 对应键。部署只包含类型名称、编号和 `extraGet`，运行时读取本地配置。美国本土和跨境使用不同配置。 |
| 类目 | 补上 `modules/12b49d03abef785ddc23.js:45` 的多选父级策略。子类可单独取消，全部选中时发送父类。移除显示前 100 项、请求最多 500 项和原生请求体长度的个人版限制。原版仍构建三级类目。 |
| 翻页和导出 | 使用当前控件值。原版每批 100 条导出，保留平台返回的批次数据和原列。分页期间数量变化可正常导出。接口明确拒绝或返回格式错误时有错误提示。CSV 的“未提报”按原版规则从导出行的 `submit_status` 判断，不能用于判断审核状态。 |
| 权限和店铺切换 | 登录、平台人工验证、失败／明确空列表的区分，以及旧店铺响应隔离均适用。 |

静态核对覆盖 REA 记录 `ev_8d7f52759643d1c97c153ae6bfae620e50ed7363987d0909f3dff65ab0ad4b44` 和下表原模块。仓库保留已核对的[地区类型配置](../src/opportunity-types.js)，完整核对记录位于本地 `reports/source-opportunity-types-v3.2.2.json`。商家首页取数、面板内类型切换及导出使用模拟店铺响应验证。真实店铺列表读取的后续回证见本文开头，人工验证后的再次读取仍待单独回证。

## 历史接入

0.2.11 等待当前页面原生商机请求时，收到上下文就绪事件即继续读取。没有观察到对应请求时仍最多等待 2.4 秒，再提示刷新或重试。

0.2.10 依据 `project/background/categories__background__2Yb86.js` 和 `modules/e7d15fa7a53b53e1121f.js:674` 请求类目，读取响应顶层 `categories`，按父级关系构建三级路径，提交 `{cate_id, level}`。点击搜索或导出沿用已应用的条件，点击清空只修改编辑中的条件。数字页码按总量显示，类型 2 的搜索次数和在售商品在当前页按数值排序。导出按原版每批 100 条读取全部符合条件的页，保留原版列，尚无提报记录时留空提报状态。提报说明介绍原版流程，相关操作仍待接入。

0.2.7 在现有 Taste 面板接入商机只读列表、按名称搜索和分页。隔离扩展联调覆盖原生 fetch 和 XHR、筛选继承、动态列、长 ID、人工验证提示与重试。真实店铺待验证。

## 来源与链路

以下路径相对于同级 `tk-aurora-analysis/`，均为已恢复的原包源码。测试只执行隔离后的纯转换／请求构造，未加载原扩展、未调用原作者服务。

| 环节 | 原文件及位置 | 已确认内容 |
| --- | --- | --- |
| 页面搜索 | `modules/12b49d03abef785ddc23.js:17` | 商机名称、商机类目（多选）、搜索、清空；搜索回到第一页；清空只清控件，不直接调用搜索 |
| 类型与状态 | `modules/e0fe2b8177790d47c7e5.js:105` | 按店铺和地区建作用域；切换时清旧列表／选择／状态，异步响应检查作用域；初始类型取地区配置 `op.list[0].val` |
| 类目参数 | `modules/e0fe2b8177790d47c7e5.js:334` | 每条类目路径转换为 `{cate_id: Number(path.at(-1)), level: path.length}`；不能发送类目名称或只取固定三级 |
| 列表消息 | `project/components/api__chance__6jBIZ.js:129` | `productOpportunity` 消息，action=`fetchSEAOpportunities`；参数为 page、pageSize、opportunityType、categoryInfos、keyword |
| 后台转发 | `project/background/productOpportunity__background__bwimF.js:16` | 将来源 tabId／sourceUrl 加入参数；列表、店内匹配商品、提交关联、状态统计、提报记录是不同 action |
| HTTP 请求 | `modules/e7d15fa7a53b53e1121f.js:703` 和 `project/common/constantRegion__background__fl95w.js:43` | 地区 API 基址自带 `/api`，拼接后为 `POST /api/v1/product/oc/seller_product_opportunity/seller/lead/list` |
| 类型配置 | 同文件 `:728`；`project/common/mycrypto__chance__gmEeH.js:103` | 从地区对应的本地配置读取 `globalConfig.op.list`；按 `val === opportunityType` 选项，将 `extraGet` 最后合并到请求体；提交另用 `extraPost` |
| 字段转换 | `modules/674531149c1e1a07518b.js:147` | 保留原字段；补 category_path、价格范围、标签、兼容字段等 |
| 响应和去重 | `modules/e0fe2b8177790d47c7e5.js:216` | 背景消息外层 code=0，内层 TikTok 响应也有 code；内层 data 本身是数组，总量是 total_product_count；按 lead_id 去重 |
| 表格与动态列 | `modules/5e30d95c411f1cc8af7c.js:86`；`modules/d41d6e4f009eeaedc7ff.js:86` | `extraGet.opportunity_type ?? firstRow.opportunity_type` 转数字等于2才显示“搜索次数”“在售商品”；包含各自环比；商品名两行、类目路径和标签 |
| 已采集平台 | `modules/d41d6e4f009eeaedc7ff.js:165` | 从 `collectionDB.getAll()` 按 source_opportunity_id 汇总 1688／amazon；不是响应 collect 字段的同义项 |
| 分页 | `modules/d1730740928a73a92bf3.js:6`；`modules/d41d6e4f009eeaedc7ff.js:884` | 默认100条，可选20／50／100；表格分页继续带关键词、类型和类目 |
| 导出 | `modules/d41d6e4f009eeaedc7ff.js:443` | 原版按当前条件分批读取所有页，每批100，支持取消；不等同于当前商品管理的“仅本页”导出；CSV字段随类型变化 |
| 本地提报状态 | `modules/1091ef1f05e98b60b353.js:6` | 原本地库 `product_opportunity_submit_records`；读取时保留7天内记录，按商机ID合并 submitted／failed／not_submitted；不是平台当前审核状态 |
| 提报记录按钮 | `modules/d41d6e4f009eeaedc7ff.js:609`；`modules/24cc0398d51011d0e306.js:369` | 记录提报启动时间，查询原作者 `/api/tk-plugin/opportunity-submission-records`，按 sellerKey；界面最多最近10条；不是本地去重库，也不是平台审核结果 |
| 提交与进度 | `modules/e7d15fa7a53b53e1121f.js:753`、`modules/9450b7d9fc8212504e26.js:15`、`modules/051b6d39f5bb224e0c40.js:12` | relate 接口有类型相关请求差异；存在加载／匹配／提交进度及通过／审核中差值结果，需要单独核对后接入 |

## 0.2.7–0.2.11 只读接入方式

原版 `project/background/userInfo__background__9fn2w.js:30` 通过 `getclf` 获取地区配置；原包提供配置消费方式，具体地区类型值仍需核对。0.2.7 以当前商家页面原生请求为入口。扩展仅在商品机会页面请求已观察到的商家 API 来源，沿用原生 `opportunity_type`、`category_infos` 和初始 `search_text`。用户在面板中搜索、翻页时按原列表契约构造请求。类目和类型从商家页面切换。此适配仅转发已核对字段，地区配置额外字段的兼容性待实店核对。

请求观察器在当前文档内保存最近一份筛选上下文。0.2.8 按原版请求参数清单加入当前页面已经传过的 `fp`。签名参数、Cookie、认证头和响应内容不进入观察缓存。读取使用当前本人会话，权限或验证请求由商家页面处理。页地址、店铺、地区或原生筛选改变后废弃旧上下文。传输层在解析原始响应时保留超出安全整数范围的 ID，后台再转换、去重并计算分页。

## 源码契约

`src/opportunity-model.js` 只提供不含副作用的基础函数：

- `buildOpportunityListRequest`：构造路径、POST方法和请求体，默认 `use_like=false`、`sort_field=1`、`page_number=1`、`page_size=100`、`traffic_source=seller_organic`；空关键词和字面字符串 `"null"` 不传 search_text；非空 categoryInfos 原结构传入；extraGet 最后覆盖。
- `resolveOpportunityType`：使用原来的严格相等，不将字符串编号与数字编号自动混用，不猜测类型值。
- `convertSEAOpportunityData`：与原转换函数逐项比对。价格乘100、类目回退、标签属性拼写（包括原来的 `staling_key`）均保留。原兼容字段中的0不代表真实测得的GMV或有效期限；后续UI不能把这些0展示成平台指标。
- `opportunityColumns`：只提供原动态表头规则。当前 `original-ui.json` 中六列表头是控件汇总，不应当作为未来所有类型固定显示的列。
- `readOpportunityListPayload`：处理内层TikTok响应，转换并按lead_id去重。不会自行追加提报状态或采集平台。

配置式请求构造器用于运行时请求及离线校验，配置只作可选覆盖；分页函数接受正整数，菜单使用 20／50／100 条。接受数字 `0` 和字符串 `"0"`。商机为空数组时，或明确返回 `message: "success"`、无列表且无正数总量时，显示“暂无商机数据”。平台拒绝时显示数字错误码，格式异常时显示 `data` 类型，人工验证码 `10000` 提示用户回到商家页面。总量缺失时用当前页原始行数判断是否可继续翻页。

`tests/opportunity-model.test.mjs` 从原文件隔离执行转换函数、列表请求构造函数及分页常量：比较不同关键词／类目组合、配置覆盖顺序、缺失字段、0、长ID、标签和去重；所有类型配置均为明确的离线fixture，不是任何地区的真实配置。

## 后续接入顺序与未决项

1. 列表已通过用户真实店铺读取验证；其他读取条件和导出按对应功能单独记录。
2. 原版的选中提报和全店提报入口均先调用 `checkAuth`，全店流程还涉及店内商品匹配和提报去重。原类型 2 提交可能同时更新标题，写入需核对同意、结果与恢复流程。当前按既定范围暂缓原版账号和付费功能。
3. 原版提报记录依赖作者后端；同款按钮与批量采集先校验原版授权，再走各自的以图搜款和本地采集库。相关工作项仍待接入。

扩展联调记录见 `reports/page-integration-check.json` 中的 `opportunityReadOnly`、`overviewOpportunityRead`、`opportunityCollectionBadgesFollowCurrentShopAndRemoval` 和 `opportunityCurrentShopProductMatch`。
