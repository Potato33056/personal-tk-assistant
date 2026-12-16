# 运营中心 R12 · 更新整包和验收

## Goal

交付含备注、评价分页和八项只读查询的本机模拟更新整包。

## Requirements

- 使用当前已提交的分支快照在单独的 reports 目录构建。
- 普通网页、广告和发布、只读工具均用模拟数据。保持原可选授权，不增加外站访问。
- 仅向解压生成的测试副本升级，保留 R5、旧用户资料和正式版。

## Acceptance Criteria

- [x] 校验压缩包路径、版本、内容和校验和。
- [x] 从 R6～R11 测试副本升级，核对备份和新文件。
- [x] 运行解压后的页面、插件和只读工具，验证关联与隔离。

## Notes

ab4ceb3 构建 R12。独立的本机店铺操作模拟便于验证备注、101 条评价和资金页，只在临时空库启动。通过 15 条路径、3 个启动入口、8 个只读查询、R6～R11 六份测试升级与逐文件备份校验。插件登录交接用临时预授的本机权限，未实测首次授权弹窗。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
