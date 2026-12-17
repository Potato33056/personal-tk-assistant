# 另一设备抢先保存时的分项限流和失败等待

## Goal

核对 v3.3.2 分项读取受限和服务回复相遇时的等待。两模拟设备竞争同一站点，只在临时数据库和独立浏览器核对。

## Requirements

- 原包 P2 七项周期和失败退避不变。拒绝旧序号或登录变化不能把失败当成功。
- 不把旧轮次的数据写入服务器，不给未到期、其他账号和其他店铺增加等待。
- 不动用户浏览器、云端、正在观察的副本和已构建的 R27。

## Acceptance Criteria

- [x] 复现同站竞争下的平台限流回执与未确认状态。
- [x] 核对原定 5、15、30、60 分钟及首屏重入、15 小时和身份变化。
- [x] 临时服务、专项与离线回归通过，更新 128、129，实体机仍待验证。

## Notes

复核原站点收到限流时，另端先存、旧页面刷新与回执未保存。短测和离线通过。一小时自然等待另记。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
