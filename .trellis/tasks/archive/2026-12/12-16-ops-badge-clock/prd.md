# 实测风险徽标的跨站隔离、同步后缓存和键盘操作

## Goal

对照原包复核 155、159、160，两个隔离模拟站走真实插件和临时服务，记录 15 分钟与 1 小时缓存。

## Requirements

- 原包 v3.3.2 的 `5e7daeaaf4ec56ee6d22.js`、`productRiskCache__background__ba1Sk.js` 和 `useProductRiskBadges__chance__8IbbL.js` 是复查缓存、内容、展示的依据。
- 使用本机临时数据库和独立浏览器配置，模拟相同商品编号的不同站点。保持商品开关独立，不加入未经核实的自动读取、付费检测或卖家写操作。
- 检查商家页徽标的显示、清理、键盘、窄屏和查看入口。保留原有工具条和选中商品。

## Acceptance Criteria

- [x] 从真实扩展入口走通临时服务与模拟商家页，核对同号商品、两个缓存时限、权限与开关。
- [x] 徽标明细不阻塞原页面操作，主题、密度、焦点、触屏、返回与状态更新可复验。
- [x] 更新本地验收、项目进度、专项记录、工作簿和 Git。将检测来源与授权模式待核保留。

## Notes

- 不接触广州、比特 R5、正式包、其他配置、真实店铺或 TUN。
- 本机 `--badges --natural` 两轮证据见 `reports/operations-commerce-t4sA5z/` 与 `reports/operations-commerce-uWLdu1/`。普通 1 小时、待检测 15 分钟实测通过，均未重交商品。
