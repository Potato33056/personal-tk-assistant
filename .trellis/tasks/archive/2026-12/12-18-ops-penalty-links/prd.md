# 判罚商品多工单和有效违规入口

## Goal

复核 73、125、163、172。主工单离开当前站点时，核对同一商品其他已核实工单的入口，保留站点、商品号和工单三重校验。

## Requirements

- 按极光 3.3.2 P10 已核的站点、工单和商品关系复查，不生成新的补查名单或请求。
- 保留既有看违规记录、查看详情和商品页动作，不依据当前商品标题猜测工单。
- 仅在本地模拟，原服务、比特 R5 和真实店铺保持不动。

## Acceptance Criteria

- [x] 复现首个工单不在当前列表，其他有效工单仍可从同店商品进入。
- [x] 跨站同号、已撤销或冲突的工单不能补链。单工单、多工单与多商品保留原逻辑。
- [x] 核对模拟网页、离线测试和执行记录。

## Notes

旧版在主工单移出后隐藏入口，复现用例修复前失败。修复后商品 29 项及浏览器 50 项通过。浏览器实测从同站商品进剩余工单、排除同号异站并返回原入口。真实补查名单、主图生成及平台权限待核。见 notes/ui-acceptance-checklist.md 的 ops-penalty-refund。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
