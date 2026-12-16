# 运营中心 184、193，批量调整计划及异常回执

## Goal

仅本机模拟验开关、预算和 ROI、明示目标与跳过项、回执冲突和未知结果，不实投。

## Requirements

- 对照官网的批量入口、调整范围和失败反馈，真实授权及平台边界单列。
- 不改变未连接行为。只允许本机回环模拟数据，不能跨设备、账户或暗改筛选外计划。
- 先预览再明确确认。未知结果不得自动重交，旧待核对项保留。

## Acceptance Criteria

- [x] 选择与跨页、逐行调整和统一填值、条件跳过、成功和部分失败均有回归。
- [x] 会话、过期、重复及响应丢失时可验证结果，模拟操作不会连接或修改外部广告。
- [x] 通过隔离浏览器与离线验收，更新库存表、任务和交接。

## Notes

本机已验四类调整、50 项边界、选择和预览、另一窗口先修改时的部分失败、失联和错户回执核对。离线 1260 项、广告专项 11 项通过。206 表逐列与状态核对一致，完成 122 项。193 仍缺平台依据。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
