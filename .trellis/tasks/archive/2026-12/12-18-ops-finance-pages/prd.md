# 核对保证金退款和回款分页，防止残缺记录覆盖历史

## Goal

优先处理运营中心 133、137、141、154 及关联项。对照 v3.3.2 的停止条件，核对交易记录和页面一致性。只用模拟数据。

## Requirements

- 严格采用原包已核实的读数条件。
- 重复不多翻页，冲突不覆盖上次有效记录。
- 不读取真实店，不上传不明字段，不推定私服历史规则。

## Acceptance Criteria

- [x] 用原包离线执行与模拟商家页复现分页停止条件，核对请求次数、方法及时间。
- [x] 复查单号重复、总数冲突、保留时间、成功空单、读取上限与金额明细，保持已有回执、人工标记及保密边界。
- [x] 完成本机专项与回归，更新 206 项进度、开发文档和 Git，长测后置。

## Notes

124 项专项、MV3、51 项网页模拟、菜单、过期回滚、样表及工作簿核验通过。未改真实服务和原部署。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
