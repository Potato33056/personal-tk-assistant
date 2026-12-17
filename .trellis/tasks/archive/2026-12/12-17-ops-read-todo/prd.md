# 运营中心 · 助手只读查询和大盘待办

## Goal

复核 204、89、93、123 的只读待办、筛选和跨店查询，保留旧字段与模拟授权。

## Requirements

- 核对官方接入指南和公开 OpenAPI，补齐已明示的 todo，保留星轨旧查询。
- 逐一核对网页与独立授权下的店号、评价、临期、资金和品牌词口径。仅用本机进程样本，不生成密钥，不访问商家或正式工具。

## Acceptance Criteria

- [x] 新旧字段的范围一致。关闭健康统计、只授权一店、撤销、过期和异常筛选均有覆盖。
- [x] 验证网页和只读工具的筛选、排序和明细，保持现有网页、插件和本机启动方式。
- [x] 同步 206 项文档和工作簿并运行回归。

## Notes

已验新旧字段与八项模拟只读查询。69 项专项和 1,419 项离线通过。真实服务签发、撤销和内容仍待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
