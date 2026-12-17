# 在途单店估值及星轨样表原币金额

## Goal

按已确认的币种估值精度核对单店、币种、概览、排序与样表。保留原币四位精度和各店实收款项，维持未核的换汇来源。

## Requirements

- 对照官网访客在途资金与原包 P4 的原币字段。
- 模拟店按生效筛选导出原始金额。未启用汇率时不填估值。

## Acceptance Criteria

- [x] 单店与仅含该店的同币小计和顶部总额一致。
- [x] 半分边界、负数、原币四位精度、无报价、筛选与样表回归。
- [x] 复验深浅色、系统和窄屏展示并更新 206 项。

## Notes

按原币一次折算单店估值，保留小计规则和样表精度。复查官网 8 个演示店和三种排序。89 项关联、15 项样表和传输、49 项网页模拟及 206 项表格通过。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
