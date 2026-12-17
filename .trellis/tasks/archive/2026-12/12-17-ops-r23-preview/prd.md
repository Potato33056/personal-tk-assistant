# R23 运营中心本机更新整包

## Goal

收录第七十至第七十四批，核对三个本机启动方式、隔离模拟店导出、配套插件和旧副本升级。

## Requirements

- 仅用锁定提交和本机缓存，保留原测试包与用户数据，不动广州、比特 R5、正式版和两处 dist。
- 新目录构建，在解压件核对店铺八列和明细、健康筛选、独立回款时间、关键词和三份星轨样表。

## Acceptance Criteria

- [x] 逐一核对交付件与 R22 差异，确认包和版本、校验和、说明、进度表一致。
- [x] 核验回环网页、独立模拟店、广告和素材、服务与插件配对、离线回归和浏览器交互。
- [x] 仅在副本核对 R6～R22 升级、备份、重跑和登录失效后的老任务。归档文档与 Git。

## Notes

按 aa0f617 打包核对。整包 616 个文件，插件 297 个，12 组解压件验证、43 项授权与并发、2 和 5 配置、4 种商家回归、17 组升级及 9 组过期重登通过。仅本机模拟，未更改 R5。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
