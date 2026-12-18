# 核对各国截流选品类目，保留个人使用范围

## Goal

按用户允许的官网空表切换国家，独立核对原站各层类目。星轨个人版不引入会员、查询次数或付费限制。

## Requirements

- 以官网各站显示的类目为依据，保留搜索、层级勾选、空列表与切换清理。
- 按用户决定保持个人使用，不增加次数、会员、充值或商业授权限制。保留平台本身登录和店铺隔离。
- 未核实的类目、选品数据和原站导出不猜测，不触发真实查询或扣费。

## Acceptance Criteria

- [x] 逐站核对显示文案、层级、顺序、同名与缺项。
- [x] 离线与本地浏览器核对站点切换、搜索、模拟查询、重复使用、筛选和外观。
- [x] 更新相关进度和开发文档，列明原站及平台待核内容。

## Notes

九站分别正逆核对 2,274 行菜单，泰国另刷新默认页面核验。43 项离线、11 项模拟榜单及 18 项网站菜单通过。204 本机连续 605 次读取，通过显式配置另测原站 429。无收费、云榜查询、实际收藏或导出。未启动长测。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
