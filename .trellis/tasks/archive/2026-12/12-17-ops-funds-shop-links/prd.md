# 运营中心 · 资金页选店与回款明细

## Goal

复核 115、137、138、141、151～154 的保证金和在途跳转、已提取与搁置筛选、明细和汇率提示。

## Requirements

- 复核官网公开保证金与在途页面的选店参数、账户状态、退款和回款日期展示。按原版公开行为修复可复现差异。
- 保留星轨站点隔离、历史数据、默认筛选、同号保护、失联核对和资金缺值。只使用本机模拟资金。
- 真实账号资金来源、汇率供给与权限单列，不模拟扣款，不操作原站写入。

## Acceptance Criteria

- [x] 验收已提取店、未提取店、补缴和同号异站在旧入口及新直达中的最终范围。
- [x] 复核资金金额、明细行、返回操作、深浅色及窄屏。
- [x] 全量离线、浏览器和配套服务验收，更新 206 项文档和工作簿。

## Notes

英国店的已提取状态、11 笔回款和两条流水已核。103 项专项、33 项网页、1,414 项离线以及配套服务标记测试通过。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
