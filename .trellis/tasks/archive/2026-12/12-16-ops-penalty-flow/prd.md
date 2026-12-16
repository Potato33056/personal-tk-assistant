# 运营中心 73、125、163、172 · 违规商品明细补查

## Goal

仅以原包确认的待补清单为起点验证主同步、匹配、回传、网页反查和隔离。

## Requirements

- 仅使用模拟商家和显式给定的待补清单，按原包核对时机、分组和回执。不得推测清单来源或从对象编号猜商品。
- 区分平台判罚和自动比对，保留历史、未知回执与账号站点边界。
- 不访问原版服务、真店或 R5，不增加未核实的菜单或网络读取。

## Acceptance Criteria

- [x] 核对原包调用顺序、限流、用户切换和回执。
- [x] 模拟整链路覆盖同商品多工单、多店重号、忽略、迟到回执及权限隔离。
- [x] 网页和插件回归，更新 Excel、项目总表与验收记录。

## Notes

已核 v3.3.2 P10，1310 项离线、7 组服务、两配置专项与常规验收和 30 项网页检查通过。只启用本机显式样本，未接原站清单和线上回传。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
