# 侵权词与判罚库的筛选草稿及创建人

## Goal

按公开演示区分输入内容、已应用条件及刷新结果，补充已核实的本人归属和审核说明。

## Requirements

- 核实词库和判罚库的检索、切换范围、审核与页长行为，保留星轨的筛选、重置、历史返回。
- 仅明确为本人的记录可标本人，创建人和删除权限分列。不同账号不能看到他人个人词。
- 保留个人词导入、回执和异常处置。全局审核和撤销权限未核实前保持原限制。

## Acceptance Criteria

- [x] 公开演示只读复核和本地单测均有记录。
- [x] 复验浅色深色界面、键盘、窄屏、筛选未提交及站点隔离。
- [x] 更新专项执行进度、工作簿、开发记录与本地 Git。

## Notes

官网页面只读对照，离线 1451、网页 43、商品与服务 35 项通过。见 ops-keyword-drafts。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
