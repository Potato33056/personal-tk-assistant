# 运营中心发布账号分组与选择

## Goal

对照官网 WU 已公开的账号列表、筛选和分组控件，只在本机明确配置的模拟服务核验。

## Requirements

- 对照官网发布页 WU 的账号分组、单号资料和发布时选择，注明后续官网与原版插件的差别。
- 接入本机隔离模拟账号，禁用真实连接、解绑、上传、投放及发布。保留普通服务未连接提示。

## Acceptance Criteria

- [x] 核对官网原字段，覆盖同名账号、空选、全选、筛选范围和单号或批量设置。
- [x] 验证已授权的本机网页会话、退出、重启和过期写入，保持普通未连接页、设备接口及菜单。
- [x] 复验深浅色、紧凑、窄屏、键盘、旧版本与回执丢失。同步专项进度与交接。

## Notes

1221 项离线通过。本机五个模拟账号按 198 的分组验收通过，授权与发布未接。见 notes/ui-acceptance-checklist.md#ops-publish-groups。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
