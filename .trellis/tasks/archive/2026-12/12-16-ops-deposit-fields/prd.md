# 核对封店余额与退款原始字段

## Goal

核对公开演示和 v3.3.2 已证实的保证金口径，修正封店合计，补齐有实际依据的退款识别，保留未知项。

## Requirements

- 按公开演示计算各币种封店余额和冻结明细，移除专为六家店匹配的合计值。
- 已验证字段独立处理，退款和提现分开，原有标记、数据及历史缺失状态保持。

## Acceptance Criteria

- [x] 用封店余额与冻结明细不同的模拟数据核对两页汇总、列表与排序，分币种、不猜未知值。
- [x] 核实 v3.3.2 退款主键及公开演示字段对应关系，不上传原始响应或第三方信息。
- [x] 跑定向、全量、模拟店和网页回归，同步工作簿、专项与开发文档。

## Notes

103 完成，133、137 保留证据缺口。离线 1205、定向 77、网页 28、菜单 15 通过，两站完整与分项异常模拟通过。见 notes/ui-acceptance-checklist.md#ops-deposit-fields。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
