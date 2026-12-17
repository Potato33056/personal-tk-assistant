# 运营中心 · 资金缺失汇率和导出证据

## Goal

核对公开页面可确认的汇总和提示规则，补齐已知金额显示及跨币种边界，分开记录未证实的换汇、历史和文件内容。

## Requirements

- 在公开演示中核对保证金、在途与回款的币种提示和首次冻结显示。
- 区分持有原币但汇率缺失、余额缺失、未同步和零值。保留已读历史、站点隔离、列表排序和用户筛选。
- 仅依赖明确可用的估值。无私服汇率、文件或凭据时不造数据。

## Acceptance Criteria

- [x] 核对官网公开视图、原版读数字段与星轨现状，保留 CSV 尚未核实的文件内容。
- [x] 验证缺汇率、部分有汇率、全缺、零值、历史和跨站筛选。
- [x] 运行新旧离线测试和主题、交互模拟，更新逐项表与开发交接。

## Notes

1,364 项离线测试、资金专项 37 项、全网页主题触屏与两站模拟联测通过。网页 4 项完成，真实取价仍在 154。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
