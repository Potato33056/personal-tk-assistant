# 核齐广告计划和素材的操作记录

## Goal

按公开平台说明第 4 节和已核实的本机模拟广告流程，复查 182、184、190、193、206 的变更前后值、已受理状态、冲突和历次回执。仅使用内置模拟数据，不接真实账户。

## Requirements

- 核对广告新建、编辑、关联素材的已知修改前后值和结果，保留现有手动开关、预算及 ROI 记录。
- 不扩大真实权限或保存第三方凭据。模拟受理与执行分开，保留未确认旧任务。

## Acceptance Criteria

- [x] 不同入口的模拟变更在同一历史核对，按广告账户隔离和分页。
- [x] 已受理不能当作完成。重复回执、并发修改、失败、撤销与重连均单列验证。
- [x] 复查窄屏及深浅主题，更新专项和开发文档。

## Notes

已验离线 73 项、挂商品和无头浏览器 32 项，验证 206 项表一致。保留真实审批、授权与冲突优先级待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
