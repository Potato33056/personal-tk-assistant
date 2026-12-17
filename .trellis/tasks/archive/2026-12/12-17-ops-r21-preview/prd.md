# 运营中心 · R21 本机模拟测试整包

## Goal

把数字分页、资金排序和仅限预设店铺的星轨样表做成可回退的本机测试包，保留原安装、R5 联测与正式版本。

## Requirements

- 只读使用历史包和现有构建依赖，在隔离副本生成 0.2.118.21。保留正式版本、两处 dist、广州与比特 R5。
- 保留原有三个入口与上一版测试能力。店铺模拟采用新版预设店清单和星轨样表，复核编号 93、142、153。
- 仓库 206 项总表、开发文档、可查看的离线进度和更新包保持同步。

## Acceptance Criteria

- [x] 验证新版本、隔离安装、SHA-256 和历史 R6 至 R20 升级及回退保护。
- [x] 核查临时账号、扩展、配套服务及浏览器实际下载、分页、排序和旧功能。
- [x] 仅提交本机代码、文档和可复验构建步骤，保留先前未提交的记录。

## Notes

解压件、三份星轨样表、15 个版本升级和 7 个版本过期恢复通过。见 ops-r21-local。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
