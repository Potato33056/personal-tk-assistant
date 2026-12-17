# 运营中心 · 86 独立测试插件首次登录

## Goal

复核首次安装测试包、回环访问申请和登录结果。只用全新模拟环境，不打开或修改既有浏览器。

## Requirements

- 只读核对解压件，清空白配置初始状态，测试前不预授回环权限。
- 复核浏览器权限申请、取消及登录，不改真实账号、用户原有配置和浏览器设置。
- 如首次授权无法由无头环境复现，保留未验说明。网站正式安装地址仍待核。

## Acceptance Criteria

- [x] 记录安装来源、授权范围、登录请求次数和结果。
- [x] 验证未获授权时不向服务传递账号或密码，用户仍可自行重试。
- [x] 开发记录区分新装、已有授权、实体机与原版网站。

## Notes

本机首次真实等待时 0 次登录，允许和拒绝使用模拟回调。四页并发仅 1 次登录，旧申请未覆盖当前账号。离线 1,424 项、深浅色登录页和健康页、16 个进度区间及工作簿一致性通过。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
