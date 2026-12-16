# 核对原版资金状态、申诉映射和普通差评率

## Goal

把官网公开演示的明确状态与 v3.3.2 插件字段逐一配对，按证据完成到账、保证金、申诉和普通差评率排序核对。保留旧数据、零值和未知值。

## Requirements

- 复核原版 v3.3.2 的资金、评价和申诉字段与官网公开演示的对应关系。按 206 项表逐项验收，不扩大到未经验证的商家规则。
- 保留旧快照、明文、零值、未知状态和权限边界。只在本机进行模拟回归。不接触比特 R5、广州、正式包和真实店。

## Acceptance Criteria

- [x] 按确切状态区分到账和未到账、提现和退款，保证列表、月统计、最近记录、抽屉与详情一致。
- [x] 以有出处的普通差评率样本重验默认排序，复核演示汇总与单行的区别。
- [x] 只映射官方确认的申诉码。区分待处理、申诉资格和到期统计。
- [x] 回归已登录和演示、深浅色及窄屏。同步逐项进度、工作簿和技术文档。

## Notes

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
