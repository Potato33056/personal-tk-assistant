# 运营中心 · 大盘风险卡和跨页明细

## Goal

复核公开大盘侵权商品在售、下架、检测数字和近七天违规列表。仅处理可验证的访客展示及同口径的星轨已读结果。

## Requirements

- 按公开页面逐一核对大盘数字、链接和明细，保留原有判罚数和历史查询。
- 检测缺项、真实零值、搁置店、旧服务、同号异站需分别验证，不采集新数据。
- 时间窗口只按能证实的范围调整，保留无法证实时的独立待核说明。

## Acceptance Criteria

- [x] 大盘与侵权商品列表相应计数一致，按在用店、站点或搜索缩小范围时不混入其他店。
- [x] 逐条核对近 7 天的跳转条件、时间示例与明细，未验证的服务规则单列。
- [x] 离线与网页、窄屏及深浅色检查，更新工作簿、交接、开发记录和 Git。

## Notes

公开访客演示检查 42 条发生时间、近七天分界和侵权汇总。大盘与商品页对齐，旧服务和未检测状态保留。72 项定向、1,459 项全量离线、45 项网页检查、423 组尺寸、146 张截图通过。平台回流与判罚清单待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
