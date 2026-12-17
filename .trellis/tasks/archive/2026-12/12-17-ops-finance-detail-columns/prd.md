# 保证金和回款明细列及状态

## Goal

复核公开演示的保证金抽屉与回款表，按星轨规范对齐金额、状态和窄屏交互。

## Requirements

- 使用公开演示已核的保证金 960 像素右侧窗口、三列金额、退款及在途两列金额对齐。
- 保留独立滚动、原排序、时间、失败和未取得状态，金额及汇率不改。
- 星轨深浅色和两种密度保持可用。

## Acceptance Criteria

- [x] 核对原版可见列、金额、负值和状态，未知码不误标。
- [x] 验窄屏、键盘、排序、模拟回款和样表。运行离线和网页测试。
- [x] 更新开发记录、专项进度和 Git。

## Notes

核对八家保证金及在途明细。六页跨页菜单和本页筛选分别验证，重新跑完 17 项登录验收。1,462 项离线、47 项网页及工作簿通过。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
