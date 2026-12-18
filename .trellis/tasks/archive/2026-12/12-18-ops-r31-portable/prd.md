# 新版工作台回执修复与双击整合试用

## Goal

跟进商品工作台的新增修复。独立核对来源，保留 R30，提供可离线打开两个模块的单一整合包。

## Requirements

- 保留商品工作台开发分支的独立性，只从已提交且已验证的版本构建。
- 提供可直接运行的 Windows 本机模拟入口。旧包和旧记录不变。只用模拟数据，不连接多鸿或真实商家。
- 不改比特 R5、广州试用服务、两处原 dist、正式包和 main。

## Acceptance Criteria

- [x] 核对新商品工作台改动，复验订单匹配、手动入口、待核对记录与回退。
- [x] 完整解压后无需系统安装即能打开两个模块，导出样表和重启可用。
- [x] 确认整合包中没有浏览器用户数据、账号、联测凭证或现有数据库。保留实际未验项。

## Notes

R31 已完成 Windows x64 离线模拟整合。保留 R30 和在用环境，未推送。见 notes/operations-portable-kit.md。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
