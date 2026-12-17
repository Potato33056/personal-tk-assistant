# 运营中心 · 保证金退款明细的原包读取范围

## Goal

按原包的一层展开、标量预算和候选顺序识别可确认的退款记录，仍不传无关账号字段。核对官网退款列。

## Requirements

- 按 P3 的顺序识别退款行和可确定属于退款或订单的标识，保留九种字段优先级、标量范围和旧摘要。
- 沿用星轨最少上传范围，不上报原始字段或任意用户、付款、银行标识。官网对照表为空时不显示退款状态。

## Acceptance Criteria

- [x] 验证多种列表、展开顺序、60 个标量边界、冲突、旧值保留、跨页及标识隔离。
- [x] 覆盖明细、摘要、升级与深浅色页面。同步开发记录、核对表和验收范围。

## Notes

离线 1,380 项、范围回归 88 项及网页 30 项通过。原包在内存用模拟响应比对。工作簿 206 行一致，保留 133 的其他标识待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
