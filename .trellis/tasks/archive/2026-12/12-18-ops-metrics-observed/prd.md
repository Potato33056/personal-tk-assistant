# 跨机分项观察时间和迟到回执

## Goal

用已完成的两台实体机并发保存及限流恢复记录单验 129。128 的四档计时独立跟进。

## Requirements

- 仅限已取得的模拟店双机数据，不扰动在计时的联测。
- 按原包七组分项的上报行为核对。云端保留和换汇规则仍由 94、154 单列。

## Acceptance Criteria

- [x] 核对两台的时间差、同轮观察时间和不同轮次到达顺序，确认旧结果未替换新数量与回款。
- [x] 复核失败时的有效时间、退避期间刷新与恢复范围，保留最后一档待验。
- [x] 脱敏快照可独立复核。同步更新原编号、工作簿、项目总表和验收说明。

## Notes

跨机模拟店两端的时间、迟到写入和恢复范围已核对。按用户要求，128 的最后一档和全部长测推至最终验收，相关计划和历史记录保留。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
