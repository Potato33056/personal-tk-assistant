# 统一网页与只读查询的违规工单证据

## Goal

按官网公开只读指南与 v3.3.2 本地核对的范围，复查 73、93、125、163、172、204。列表、商品反查和最近违规只使用当前站点有效的工单与商品，不新增猜测的补查。

## Requirements

- 按官网公开文档核对只读范围，保留星轨模拟格式和不限次数。
- 不得使用真实店铺、原站账号或查询接口。

## Acceptance Criteria

- [x] 异站、同号冲突和旧工单不会贡献补查图文，当前工单自身商品号仍可见。
- [x] 商品反查合并工单直接记录和已核实的同店补查，单件多单和一单多件正确。
- [x] 只读样例与回归测试通过，更新进度、专项文档和 Git。

## Notes

复现和修正 3 处关联、排序问题，旧申诉汇总回归通过。离线 1542 项、网页 51 项和 206 项对照表通过。原站接口只读公开说明，未调用查询。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
