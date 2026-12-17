# 运营中心 · 已搁置店铺的时间与还原

## Goal

依据公开店铺页还原已搁置状态的北京时间提示与适用范围。核对同一授权多站、旧记录、刷新与恢复，不接入原站写操作。

## Requirements

- 核对原站已搁置演示、经营标签和需关注统计。复用星轨现有状态与提示控件，保留两种主题和密度。
- 授权搁置与站点忽略、解绑分别处理。没有搁置时间的旧记录仍可还原，不从绑定或同步时间推算。
- 不接入真实账号、真实商家或远端操作，不改动 R5、旧包和已有待核对记录。

## Acceptance Criteria

- [x] 通过正常网页、同一授权多站、还原后再搁置、失效回滚和老库迁移测试。
- [x] 复核英国演示数据和北京时间，检查深浅色、键盘、筛选、刷新、旧提示和统计。
- [x] 全量离线、隔离浏览器和配套服务回归，更新逐项表、工作簿及交接。

## Notes

官网访客在用 7 店、搁置 1 店，已查搁置时间与限单来源。离线 1,403 项、两配置 50 项、32 项网页模拟及泰美登录态通过。79 部分实现，正式解绑与 ACCU 来源待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
