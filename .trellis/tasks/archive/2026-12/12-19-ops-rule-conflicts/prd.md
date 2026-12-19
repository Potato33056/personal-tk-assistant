# 核对多条视频剔除规则命中后的保留条数

## Goal

第 190、193 项的本机模拟，合计检查多条规则的保留边界。

## Requirements

- 复用已有模拟规则的至少保留条数，不推定极光执行优先级。
- 依据公开表单说明频率与素材延迟，无管理权限的计划无需读取素材。
- 只读本机快照，保留手动修改和试运行日志的区别。

## Acceptance Criteria

- [x] 分别核对多条规则命中不同视频、重复命中同一视频与单条命中。
- [x] 合计剔除可能低于保留值时提示冲突，核对同名不同户、停用和待处理素材。
- [x] 预览和试运行共用核对逻辑，仅试运行写模拟日志，不执行广告动作或选定优先级。

## Notes

已核匿名公开页面提示。通过 21 项规则测试与 32 项广告浏览器验收。只核对模拟结果，不推断线上调度或审批。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
