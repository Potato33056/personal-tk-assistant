# 运营中心 · R16 本机更新包

## Goal

从 568a00b 独立构建本机测试整包，检查网页、插件、离线进度对照与旧版升级。

## Requirements

- 从 568a00b 归档生成 0.2.118.16 本机测试包，保留早期包和已有测试环境。
- 按本机模拟方案核对四个资金项、普通差评率、分批同步、店铺读取时间和 R15 进度对照。

## Acceptance Criteria

- [x] 解压后核对版本、离线总表、本机启动器和网页展示。
- [x] 用旧版临时副本核对升级前备份和升级后数据，检查插件与服务配合。
- [x] 保存复现步骤、散列和未验证边界。

## Notes

构建 568a00b。通过解压件、15 个页面路由、四组插件界面、十个旧版副本升级与两种会话更新场景、42 项服务及插件检查和三浏览器同机模拟。首次浏览器授权弹窗未验。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
