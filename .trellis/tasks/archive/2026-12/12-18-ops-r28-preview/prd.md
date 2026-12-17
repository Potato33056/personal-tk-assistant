# R28 本机模拟更新包和版本回归

## Goal

打包已复核的星轨插件和本机服务。旧配置和待核对状态在各自副本验证。保留 R5 联测现场、原包及两处 dist。

## Requirements

- 仅使用干净的提交构建本机更新和解压验收，不生成正式包。
- 兼容旧测试副本与前一代插件，保留星轨样表、未确认回执及登录前偏好。
- 核对新插件的分项同步重试、配套服务的标记和登录交接时限、只读工具筛选及已登录移动菜单。

## Acceptance Criteria

- [x] 复核构建点、解压件、两代插件与旧版副本和回退。
- [x] 三类星轨样表保留模拟店范围。检查实际登录和两种限流路径。
- [x] 更新离线进度和开发记录，区分原站与本地、短测与长测的结果。

## Notes

构建点 7b9f20c，已核对备份、重开、恢复再升级、七组健康页到违规样表。四组旧版正常回退和两组登录到期回退均使用临时副本。长时间观察单列。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
