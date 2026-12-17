# 选品价格变化后的利润筛选与收藏回执

## Goal

只核本机报价和收藏的延迟结果，不查原站榜单，不导出或访问外部货源。

## Requirements

- 对照 P7、P8 和官网择品指南，不更改插件原有销量榜与国内查找入口。
- 同一店铺商品的价格或主体发生变化后不沿用旧收益，不让失效的结果重新进入国内有货。
- 验证收藏发生中途登录过期，保护当前模拟店和其他站点的已有收藏。

## Acceptance Criteria

- [x] 用本机样例复现并验收刷新、筛选、切站、跨窗口、过期与误配返回。
- [x] 保留原有筛选、分页、双币、报价和收藏回读。验证外观与无业务访问。
- [x] 更新 Git、验收、专项和总表，标明模拟与真实货源的边界。

## Notes

第九十三批。报价和收藏随实际商品、价格与会话核对。20 项选品测试、18 项浏览器与事务检查、1,478 项离线和 206 行对照通过。未访问真实榜单、店铺、货源或导出。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
