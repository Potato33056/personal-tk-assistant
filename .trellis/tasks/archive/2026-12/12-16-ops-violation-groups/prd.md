# 复核违规大类、处罚分布和工单筛选

## Goal

对照运营中心 107、108、126 及关联项，核实原包字段和官网展示范围，保持未知原文和历史筛选，模拟验证并同步进度。

## Requirements

- 以 v3.3.2 原始字段和公开演示明示的分类为证据，只在已证范围内实现。
- 按记录去重，不推测数值处罚、商品身份和其他私有字段。不触碰真实店铺及比特 R5。

## Acceptance Criteria

- [x] 核实五类违规、十一种处罚的标签与输入，以及官网示例计数和多项处罚的去重顺序。
- [x] 首页、列表、健康、详情共用分类，保留原始文字、旧筛选链接和未知码。
- [x] 通过定向、全量和隔离浏览器模拟验收，逐项更新文档和工作簿。

## Notes

本批验收见 notes/ui-acceptance-checklist.md#ops-violation-groups。完成 107、108、126，保留数字码和明确否定例外。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
