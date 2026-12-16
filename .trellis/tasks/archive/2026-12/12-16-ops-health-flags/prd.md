# 核对运营中心健康状态与店铺经营标签

## Goal

在原包与官网明确字段范围内补齐待处理数、风险、成长、限单和二审标签，核实各项触发和撤销边界，更新模拟验收及进度。

## Requirements

- 对照第 70、71、100、102、120～122 项，逐条确认官网标签、原版输入和已知状态的生效范围。
- 保留历史额度和原始字段、零值、未知状态。不同来源、账号、站点和旧数据不可混用。仅限隔离模拟，保留 R5 和已交付包。

## Acceptance Criteria

- [x] 复核完整与不完整的待处理、三态风险、关店优先、同号跨站和账户合计。
- [x] 核对成长、限单、二审提示的条件，检查列表、卡片、筛选、时效和缺值。
- [x] 本地模拟验收、全量回归、工作簿和开发交接同步。

## Notes

本批完成 70、71、100、102、120、122。121 仍缺账号 ACCU。源码 1197、网页 27、菜单 15 项通过，工作簿 206 行一致。参见 notes/operations-same-account-handoff.md#ops-health-flags。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
