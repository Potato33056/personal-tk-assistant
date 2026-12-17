# 保持五页表格的分页入口可见

## Goal

核实官网五个列表的页脚和滚动范围，避免操作被遮挡。

## Requirements

- 对照店铺、健康、违规、保证金和在途资金列表的实际分页位置、卷动与筛选。
- 保留分页、已应用条件、未提交草稿、表格自身滚动与焦点。样表仍仅限模拟店，导出格式待核。

## Acceptance Criteria

- [x] 逐页检查宽屏和窄屏、长表和空列表，核实最后一行及操作可达。
- [x] 测试翻页、排序、展开明细、键盘和模拟样表。
- [x] 更新专项进度、工作簿和开发文档，提交本地 Git。

## Notes

访客五页均复核分页。修复键盘切入时分页遮挡与排序按钮只露出边缘。1,462 项离线、46 项网页检查、445 组尺寸和工作簿验收通过。原版 CSV 继续待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
