# 跨登录的店铺绑定与统计开关

## Goal

复核原授权边界。用本机模拟登录检查提交前退出、切换或事务等待中到期后店铺和开关的状态。

## Requirements

- 对照原包身份归属和星轨已核的撤权处理，复现退出后仍可绑定或修改开关的情形。
- 保护绑定、健康统计、商品设置、关联指标写入及个人词。保留正常提交和历史待核对，不改变正式权限及计时。
- 只使用隔离的本机模拟数据，不访问真店和远端。

## Acceptance Criteria

- [x] 复现网页和插件提交的登录变化，核对未写入或完整回滚。
- [x] 正常提交、在途绑定、授权移除、商品、指标、旧列表与回执回归通过。
- [x] 更新对应编号、验收和开发文档，按本地 Git 分阶段提交。

## Notes

7 项提交中到期或重登模拟通过，配套服务 48 项、菜单 17 项、双配置建议 9 项与离线 1,476 项通过。未改动已确认记录和已有联测环境。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
