# 核实同账号网页与设备读取期间的会话边界

## Goal

复核 03、81～85、94。使用本机模拟服务和隔离插件检查列表读取期间的到期、退出、重登和交接，不推断原站时限。

## Requirements

- 网页和设备列表读取期间会话到期、退出或被替换时不再交付旧会话的数据。
- 保持既有登录期限、授权交接和网页与设备彼此独立的退出规则，保留原任务和历史。
- 原版实际授权、续期与本人账号范围继续待核。

## Acceptance Criteria

- [x] 构造网页和同一账号两设备的到期、重登、旧会话迟到模拟。
- [x] 验收正常登录、退出、读取、重开、授权交接和模拟导出。
- [x] 同步进度、交接与验收，逐条检查 206 项。

## Notes

复现 4 处读取期间登录变化。会话等回归 73 项、菜单 17 项、三份模拟样表和 1,464 项离线测试通过。原站期限、免登和实体五机待核。详见 notes/ui-acceptance-checklist.md#ops-overview-session。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
