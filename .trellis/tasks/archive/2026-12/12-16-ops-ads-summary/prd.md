# 运营中心 183 和 186，广告概览、计划与日期明细

## Goal

按官网可核对的广告概览、店户计划归属、日明细与趋势，用独立本机模拟数据验收。

## Requirements

- 延续未连接页面，只有本机模拟服务显式开启并登录后才显示数据。
- 复核账户时区、币种、按日走势、缺失和更新时间。未核实的广告连接或写入保持不可用。
- 沿用星轨页面、密度与深浅主题，保留旧入口和任务。

## Acceptance Criteria

- [x] 多户多店计划、筛选、排序、时间与授权边界通过模拟检查。
- [x] 跨币种、日期明细、缺日、无数据和指标一致性有回归。
- [x] 离线与隔离浏览器验证通过，206 表和交接同步。

## Notes

四户五店、跨户同号、日期范围、空日与缺数、混合币种、操作隔离、屏宽和主题切换已验。1252 项离线、广告服务与浏览器 6 项、原菜单 15 项、发布页 8 组流程（含总测试共 9 项）通过。206 表核对一致，完成 121 项。真实广告接入另记。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
