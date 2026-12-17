# 运营中心 · 未回复差评及评价明细

## Goal

按 v3.3.2 和官网访客演示复核 74、75、76、89 的明细范围及评价空结果，保留本店、旧记录和跨店隐私边界。

## Requirements

- 核实原包多星级读取与上报范围，区分星轨最少上传约定、原站实际留存及网页展示。
- 依据公开演示核对健康页筛选和评价明细。在不完整、旧数据或回复状态未知时不得把缺少明细判为已回复。
- 沿用星轨页面模板、键盘操作和筛选，禁止新增身份或其他星级正文上报。只用本机模拟数据。

## Acceptance Criteria

- [x] 覆盖已回复、无差评、未同步、未知回复和历史数据，复核去重、切店和入口。
- [x] 模拟网页、服务和离线全量通过，保留旧显示和原始记录。
- [x] 更新逐项内容、工作簿、开发与验收笔记，区分已知与待证。

## Notes

官网七店八种顺序及 1、0、1 评价组已验。1,412 项离线和 33 项网页回归通过。89 部分实现，原服务留存及跨日待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
