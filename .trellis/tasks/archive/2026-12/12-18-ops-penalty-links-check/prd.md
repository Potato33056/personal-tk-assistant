# 判罚商品和工单的站点核对

## Goal

核对原包和官网演示的按店查看违规、工单归属与判罚来源，复查原单不在列表和后续工单有商品号的情形。

## Requirements

- 仅把对应站点及确切商品号用于已有的看违规记录入口，保留原单号和已有多单多商品能力。
- 独立核对当前工单号、商品号和站点冲突，原工单失效时不得用别的单打开详情。
- 原始补查条件、真实判罚来源和相似度阈值待核实，不对真店发起任何请求。

## Acceptance Criteria

- [x] 核对原包按工单、站点和商品匹配逻辑及官网演示的商品反查。
- [x] 单测缺少旧单、同站新单、跨店同号、失效和重复单，检查列表、抽屉和搜索。
- [x] 浏览器及本地模拟回归，更新专项执行进度、验收和交接。

## Notes

已复核 v3.3.2 原包、官网演示「已违规」7 件商品的按号搜索和模拟跨店冲突。相关单测 192 项、独立服务 12 项、网页 51 项通过。原服务补查规则及三种 CSV 原件待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
