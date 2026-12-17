# 复核 #95 与 #205 原站窄屏登录菜单

## Goal

只查看原站已经登录的账号能展示的菜单。核对登录和访客布局的真实差别，保持星轨样式、模拟环境和原有入口。

## Requirements

- 只读取菜单，不访问真实店铺、收费查询和导出。
- 仅以现有账号为准，不推断员工、未授权或版本差别。
- 验证窄屏、桌面以及返回后的页面状态。

## Acceptance Criteria

- [x] 记载原官网能核实的可见入口、顺序和分组。
- [x] 对照星轨现有实现并验证入口。
- [x] 更新交接和专项记录，注明尚未覆盖的权限。

## Notes

已核本人原账号菜单，员工权限仍需其他证据。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
