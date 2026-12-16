# 运营中心 204 · AI 助手只读查询

## Goal

按官方 OpenAPI 与 Agent 接入指南，核对八组查询与权限边界。

## Requirements

- 以极光公开文档为限，保留未知的生产授权、计费余额和响应结构。
- 复用星轨本机模拟数据，按八组查询的公开筛选项提供只读信息，保护店铺和站点归属。
- 独立手动运行，不新增未核实的菜单，不访问真店、比特 R5、广州或原作者账号。

## Acceptance Criteria

- [x] 覆盖八项工具、分页和参数拒绝。
- [x] 验证权限、数据隔离、资金明细与健康开关。
- [x] 本机协议回归并更新进度、交接和工作簿。

## Notes

12 组专项和 1310 项离线测试通过。网页 30 项、419 组尺寸及双配置商品与资金回归通过。204 转为部分实现。模拟密钥不离开进程，仅手动启动，未联真实授权。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
