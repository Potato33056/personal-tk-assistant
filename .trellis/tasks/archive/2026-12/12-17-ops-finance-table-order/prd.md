# 运营中心 · 资金排序还原及店铺识别

## Goal

按公开演示核对保证金与在途的排序复位、展开和店铺原名，校验星轨样表顺序。

## Requirements

- 核实官网表头恢复默认顺序的操作范围、店铺原名和备注的使用位置。
- 只补已证实交互。保留组合筛选、补缴优先规则、旧链接、缺值与汇率边界，回款可同时展开多店。
- 以模拟店验证网页、键盘焦点与星轨样表导出的排序，不接触真实账号、原站资金标记或联测环境。

## Acceptance Criteria

- [x] 核对公开演示的表头方向、复位结果和联动范围。
- [x] 验证资金抽屉、店铺名称、表头、筛选、页码与样表导出。
- [x] 回归模拟网页和离线用例，更新 206 项表与项目文档。

## Notes

公开演示只读核对，离线 1,435 项、网页 35 项和星轨样表 4 项通过。详见 ops-finance-order。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
