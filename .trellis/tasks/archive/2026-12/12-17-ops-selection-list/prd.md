# 运营中心 175～179、181 · 本机选品结果、涨量和双币列表

## Goal

按官网选品指南验证已有选品入口的结果、翻页与筛选。保留没有榜单来源时的原入口。

## Requirements

- 只能使用显式启动的本机样例。页面不主动查询，关键词、店铺、价格和销量条件不出本机，未证类目与导出不补值。
- 按公开指南核对九站、本币和人民币金额、相邻涨量、已知属性下的白牌筛选，保留未知值和同号跨站隔离。
- 不发送官网查询、导出或收藏请求，不猜计费、跨页导出范围、定价或品牌匹配算法。

## Acceptance Criteria

- [x] 验证初始空表、每页 10 / 20、排序、分页、重置、单站与关键词组合和同名分类。
- [x] 验证已知属性、边界、降序、缺值，登录与未登录、普通服务与回环样例隔离。
- [x] 测试深浅色、跟随系统、键盘和小屏、历史返回与退出，更新 206 项表和文档。

## Notes

离线 1333 项、选品 6 项和网页 30 项通过。完成 177、178 的本机范围，余 72 项。原站额度、第三方查询及导出未使用。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
