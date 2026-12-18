# 核对保证金退款展开字段和冻结时间

## Goal

核 133、137、140、142。按原包一层展开的确切字段兼容退款金额，独立冻结时间不从流水和同步时间推断。

## Requirements

- 只接收原有退款字段和九种已核实标识。不得上传买家、银行或其他原文。
- 保持原有列表顺序、十页上限、60 个标量和丢响应时的历史。
- 模拟店核对时间、退款与星轨样表。禁止连真店、比特和云端。

## Acceptance Criteria

- [x] 先复现普通金额展开后丢失，再核对原包相同数据的键与数值。
- [x] 核对不同来源及冲突不可混币种，异常或未知时保留旧值。
- [x] 冻结时间与扣款、同步独立，验本机界面、导出和回归。

## Notes

原包离线核对两种普通金额形式。修正退款金额和币种，冲突沿用旧记录时间。冻结时间在按店样表独立核对。资金与服务 69 项、样表 15 项、全量 1495 项、网页 50 项通过。仍缺本人首次冻结来源及原版文件。详见 notes/ui-acceptance-checklist.md 的 ops-penalty-refund。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
