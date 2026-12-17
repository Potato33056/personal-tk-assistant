# 在途及两月回款的估算提示与核算

## Goal

逐项对照官网演示资金卡的展示口径、筛选作用范围、回款日界线，区分汇率说明和实际到账。

## Requirements

- 按公开演示复核保证金、在途和本月、上月回款卡片的汇率说明及适用范围。
- 不修改真实店铺，不把演示汇率带入普通账户。保留缺价、部分同步、账单与付款分项时间。
- 回款按北京时间自然月，分开核每笔到账金额、结算原币及汇率。

## Acceptance Criteria

- [x] 至少两次不同日期的八店逐项核对，含筛选和移动端操作。
- [x] 单测与网页回归通过，普通账户、旧快照和星轨样表契约不变。
- [x] 更新 206 项工作簿、交接与本地提交，明确不能确认的原服务历史和取价时点。

## Notes

公开演示逐笔核对 85 条。离线 1,448 项、网页 41 项通过。第 154 项本人历史仍待证。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
