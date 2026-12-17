# R27 本机模拟更新和 206 项对照

## Goal

按已提交代码生成 R27 本机独立测试包。复核网页、插件、三种星轨样表、旧版副本升级及剩余条件。不修改广州、比特与正式包。

## Requirements

- 以本地 Git 已提交源码为准，提供从 R26 与更早版本的 206 项对照。
- 校验星轨样表只在本机模拟店已生效筛选内提供，原站 CSV 和真实授权继续待核。
- 新版独立目录，保持原安装、两处 dist 和联测环境。

## Acceptance Criteria

- [x] 核准 206 项与新旧版本差异，运行完整离线回归。
- [x] 核对解压件、插件配套服务、样表和 R6 至 R26 副本升级。
- [x] 记录文件和校验值、模拟范围、测试结果与未核项，更新本地 Git。

## Notes

记录解压回归、三类星轨样表、两代插件、21 份升级和 13 组到期恢复。压缩包、截图和临时库不入 Git。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
