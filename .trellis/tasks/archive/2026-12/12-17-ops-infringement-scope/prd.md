# 商品侵权检测范围和已知回执

## Goal

按极光插件 v3.3.2 的 TK 商品页复核 166 及 167、168 的有效回执边界。

## Requirements

- 单次检测和风险徽标分开。未授权仅核对本次商品范围，不调用检测服务，不认领旧任务。
- 按 TK 页的筛选后商品、勾选交集和主图核对，并保留原有分页、操作、主题和待核对记录。
- 用隔离夹具核对给定回执，排除错误账号、地区、日期和作废信息。

## Acceptance Criteria

- [x] 核对无勾选、隐藏勾选、缺图、历史结果与控制条件。
- [x] 复验商品页虚拟滚动、原有批量功能、深浅色、紧凑和窄屏。
- [x] 同步清单和开发记录，不把离线回执算作真实检测。

## Notes

商品页隔离验收、目录回执、跨店提示和 1343 项离线测试通过。真实服务未接。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
