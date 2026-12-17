# 健康与评价列表、店群统计和详情核对

## Goal

按公开演示核对店铺选择、待回复和严重条件联动、时间精度、评价详情。原服务账号口径独立待核。

## Requirements

- 保持六项统计、全部和有严重违规、未回复与选店直接可用。按官网核对并列条件及明细。
- 保留按站点、同步状态、关键词和其他筛选，保证键盘可达。未核实的跨日统计与字段来源继续待核。

## Acceptance Criteria

- [x] 同一批演示数据复核全部、严重、未回复、指定店铺组合和空结果。
- [x] 模拟账号登录未登录、窄屏、明暗、密度、分页、详情、原有筛选和返回状态回归。
- [x] 更新专项表、开发记录、UI 验收与本地 Git。

## Notes

公开演示核对六卡、选店和评价默认页签。星轨保留其他筛选和已知的异常说明。离线 1455 项及网页 45 项通过，专项 206 行一致。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
