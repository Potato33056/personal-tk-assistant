# R24 运营中心本机模拟更新包

## Goal

固化近期发布账号保护、公开演示、健康详情、列表及资金修正，验证移动交付件和旧版本升级。

## Requirements

- 从本地固定提交创建独立预览与更新包，保留原始 R5、根目录两处 dist、正式包和原有验证记录。
- 核对发布列表账户切换、健康详情、统计日期、分页、保证金、在途和模拟导出。
- 仅使用新临时浏览器与模拟数据，不推远端、不部署。

## Acceptance Criteria

- [x] 与 R23 逐文件比对服务、更新件和校验和。
- [x] 核对启动器、登录、菜单、移动尺寸和本机模拟店样表，复测账号失效和升级回滚。
- [x] 记录进度、运行说明、已知待核项和本地 Git 提交。

## Notes

源提交 192d570。通过解压后 12 组脚本、配对 43 项、两套和五套本机浏览器配置、18 个版本副本升级及 10 次凭据过期测试。原站 CSV 与实机结论待核。详见 notes/ui-acceptance-checklist.md#ops-r24-local。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
