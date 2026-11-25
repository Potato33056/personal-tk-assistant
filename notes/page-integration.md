# 0.2.0 网页入口、固定布局与页面联动

> 本文下方保留0.2.0的来源与阶段记录。当前0.2.37已实际挂载商品／机会／合规／活动结束／榜单／视频／达人／妙手／美客多页面工具；对应 typed worker、MAIN读取、实际注册编辑页及异步销毁均已接通。原生商品四开关和齿轮并非基础配置九开关。最终范围与私有依赖见[0.2.37交付表](../.trellis/tasks/11-24-business-parity-audit/research/0.2.37-parity-delivery.md)，模拟／实店分开。

本轮修复由用户确认的优化方案实施，业务字段不增删。保留已认可的紫色视觉。

## 原包证据

所有行号相对于 `tk-aurora-analysis/` 的可读工厂文件；这些是静态证据，不是运行原商业后台的证明。

- `project/contents/chance__chance__jczRt.js:108`：原内容脚本目标域，包括卖家、妙手、FastMoss 和其他页面。
- 同文件 263—278 行：商品编辑、商品管理、商机/全店商机、资格、妙手、达人、带货视频、榜单、FastMoss、联盟页面的独立条件。
- 同文件 282—303 行：营销活动管理页还要求 `tab=3`，原实现以500ms间隔跟踪该参数。
- 同文件 312—355 行：页面工具与九个浮窗控制开关的绑定；卖家主入口和联盟工作台分别处理。
- `project/pages/productOpportunity__chance__8VdBJ.js:24` 起：浮动按钮点击打开主面板；不是每次进入页面自动弹开整个主面板。
- `project/components/FloatingButton__chance__k4KpG.js:25` 起：主入口可拖动；移动与点击分开处理。
- `project/hooks/useDrag__chance__8atRl.js:11` 起：入口初始位置由视口计算，并约束在视口内。
- `project/components/ProductOpportunityModal__chance__5yFRY.js:1040` 起：右侧Drawer，宽度90%，关闭触发onCancel；1170行起的原菜单带折叠按钮、固定宽度与独立纵向滚动。
- `project/common/floatingControls__chance__da92B.js`：九项开关的原key和名称。
- `modules/a5a750935470a41ccd72.js:405` 起：页面按钮控制修改后立即生效。
- `project/common/tiktokCreatorRoute__chance__8ioaV.js:8`：`/@账号`、`/@账号/video/ID` 的达人路由条件。
- `project/common/affiliateWorkspace__chance__e8Qfo.js:17` 起：联盟独立host及卖家`/affiliate`路径。
- `project/components/AffiliateWorkspaceDrawer__chance__7uAJb.js:69`：联盟入口原名称“达人邀约工作台”。
- `project/common/productRankingTools__chance__6xylf.js:10`：热卖榜路径`compass/marketing/product-rankings`，不能与主菜单远端榜单混为一个入口。

## 已实现

1. 顶部、左导航、右侧内容拆成独立区域；整个文档不再承载长列表滚动。导航过长在导航区滚动，业务区在右侧滚动；表格有独立滚动和粘性表头。保持折叠及展开菜单的能力。
2. 在原卖家站点自动注入可拖动的“TK极光”入口，点击打开90%宽的右侧面板；小屏使用全宽。浏览器工具栏复用同一控制器作为备用入口，不重复创建面板。
   支持关闭按钮、遮罩和Esc关闭，再次打开保持单实例；打开后将焦点交给面板。关闭与任务状态通过扩展内部消息按当前面板ID传递，旧面板的迟到通知不会关闭新面板。
3. 商品管理、商机、活动、妙手、达人、带货视频、FastMoss、榜单、联盟等路由分开识别；已提取的页面工具以各自的原名称/原控件呈现。页面内业务尚未接通的按钮禁用并标明状态。
4. 页面按钮控制九项开关接通显示隐藏，立即广播到已注入页面。内容脚本通过后台仅取得布尔开关，不读取私有AI配置、任务记录或Key。
5. SPA跳转、URL店铺参数变化、页面已发生商品请求中的店铺/地区变化会使旧面板和旧读取上下文失效。旧请求返回前后都检查上下文；UI同时检查请求代次，避免异步返回覆盖新界面。
6. 在途AI等待收到页面失效会中止本地等待并保留待核对语义，不宣称服务端取消。关闭仍有任务的面板会确认。后台上下文代次保存到session，服务worker重启后不丢失。

## 当前边界

恢复自动注入和页面识别不代表补齐原页面的全部业务。原页内商品勾选联动、曝光数据插入原商家列表、AI批量写回、自动提报、活动结束、妙手处理、达人抓取、视频下载及榜单采集仍未实现；这些原控件继续保留为待接通，不能点击后假报成功。

页面工具的完整原布局和参数还需逐项补齐，当前只呈现已核对的入口/控件，没有宣称像素级或全流程还原。原作者云端和付费体系仍暂缓。

当前验证使用隔离Chrome for Testing和模拟网页响应，不操作真实店铺、不调用付费AI。结果见 `reports/page-integration-check.json`；本地函数与原文来源检查见 `tests/*.test.mjs`。更新后需在扩展管理页重载 `dist`，并刷新目标网页，自动内容脚本才会运行。
