# 运营中心 · 定时发布失联后的排期核对

## Goal

只在本机模拟排期复现响应丢失、迟到提交及取消后刷新。保留待核对编号，不改发布方式、时区或实际平台权限。

## Requirements

- 仅处理已提供的本机模拟定时发布。按原有确认、账号和时区规则核对，不推断真实平台接口。
- 模拟新建和取消的回执丢失后，可用原操作编号核对。旧版请求与已有排期继续可用。
- 保留待核对记录，切页、刷新和过期登录不造成重复提交。

## Acceptance Criteria

- [x] 复现响应丢失后只看列表的歧义。覆盖先核对后收到原请求、两次取消和重登。
- [x] 保留跨时区、原有确认、深浅色、窄屏及旧任务测试，验证仅回环开启。
- [x] 同步 206 项总表、验收和本地 Git。

## Notes

原排期与取消记录仍可用。17 项专项、15 项浏览器、1,423 项离线通过，206 条工作簿、公式和窄屏复验通过。仅限本机模拟，平台排期回执未接。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
