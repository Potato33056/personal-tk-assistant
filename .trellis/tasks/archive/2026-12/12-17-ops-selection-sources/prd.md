# 运营中心 179、181 · 本机国内同款和货源明细

## Goal

根据公开选品指南补充已核实的货源展示与筛选规则，仅用本机模拟条件。

## Requirements

- 同站同商品下使用明确给定的同款标记及样例报价。只取相似度前十，按已核实的下限判断有货，不推定异常价倍数。
- 已搜结果可见数量、进价、估算利润与逐个货源。未搜由用户发起本机演示。金额缺失不补零，无真实 1688 跳转。
- 保留无样本、未登录、原有插件入口和恢复草稿。未核定成本公式、运费、扣点、税、计费和导出不接入。

## Acceptance Criteria

- [x] 核对同款数、前十、奇偶中位数、金额和百分比两个门槛及缺失值。
- [x] 核对模拟详情、未搜、失败、重试、迟到结果、页签返回、焦点及登录失效。
- [x] 深浅色、紧凑、窄屏和旧网页回归通过，更新 206 项进度与文档。

## Notes

离线 1337、选品及货源 9 项和网页 30 项通过。179 保留部分实现，181 仍缺依据。未使用原站榜单额度，未连接真实 1688。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
