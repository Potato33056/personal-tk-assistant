# 运营中心 · R15 本机更新与交付复核

## Goal

隔离构建 0.2.118.15，本地提交 333253a。随包提供逐版进度页和 Excel。复验第 42～44 批和 R6 至 R14 升级路径。

## Requirements

- 隔离构建，既有包和两处 dist 不覆盖。不改动比特或外部服务。
- 随包提供直接打开的离线进度和表格，区分旧任务核对、实际提交和本机样例。
- 从解压件检查本机入口、旧版升级、回退和双主题插件行为，审查首次授权流程可验范围。

## Acceptance Criteria

- [x] 核对交付归档、进度对照、工作簿及扩展内文件和源码一致性。
- [x] 网页、店铺、选品、广告、发布、只读查询、扩展及缓存保护复验。
- [x] 临时目录检验 R6～R14 升级和回退副本，更新 Git 和交付文档。

## Notes

整包 125,139,492 字节，610 个文件。离线页 11 个区间，工作簿与来源一致。解压复验三个本机入口、插件登录交接、四组界面和八项只读工具。九个旧版副本的备份和升级结果按字节核对通过。只核对预先授予本机地址的临时配置，首次授权弹窗未验。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
