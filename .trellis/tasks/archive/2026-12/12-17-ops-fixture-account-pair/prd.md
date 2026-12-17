# 运营中心 · 同账号查看模拟店铺

## Goal

在隔离端口用解压件验证插件和网页对同一测试账号的店铺、健康和资金口径；不更换联测环境，不接入真实平台。

## Requirements

- 仅限本机模拟数据、临时插件和无头浏览器。与已有 18441 端口隔离。
- 验证网页和插件在一个账号下的店铺、健康、差评、忽略与还原。模拟资金与店铺身份一一对应。
- 先确认实际结果再编写新版使用指引，不更换正式安装、广州或比特 R5。

## Acceptance Criteria

- [x] 核对同号多站与模拟数据展示。保留未登录访问和正常网页登录的入口。
- [x] 验证忽略和还原不改变原有快照及资金，模拟网页重开不串账号。
- [x] 验收记录注明使用独立浏览器，未确认的异机和原站行为单列。

## Notes

在独立端口用 R18 解压件验证。异机与原站的统计、会话期限及退出逻辑仍单列待核。脚本随任务保留，运行位置与测试步骤见验收清单。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
