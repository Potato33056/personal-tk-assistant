# 运营中心 · 近三十天普通差评率及跨店汇总

## Goal

根据原包去重计数和官网公开演示的普通率核对单店、网页筛选与全账号总数，保留商责率及历史保护。

## Requirements

- 以原包 3.3.2 去重和时间边界、官网公开大盘及健康页示例为依据。普通差评率只用同一完整窗口的计数。
- 保留原版明确上报的普通率含零值，区分普通率与商责率。不得按分页总数、问题分布或单店百分比平均。
- 核对网站筛选、待办、插件视图、排序与导出。保留旧版数据及未完成记录，不扩大个人信息读取或传输。

## Acceptance Criteria

- [x] 覆盖完整、空、重复、失败、部分、越界、旧记录、跨站和零值。
- [x] 验证全账号、单店、选中店群和多页共用正确的统计范围，保留原有两种率。
- [x] 运行离线、服务和浏览器测试，更新 206 项、Git 和开发交接。

## Notes

专项 78 项、服务 19 项、两个独立插件和网页多尺寸、五份导出工作簿均通过。68、77、104、123 完成。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
