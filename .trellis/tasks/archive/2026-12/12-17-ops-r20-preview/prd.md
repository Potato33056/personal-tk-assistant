# 运营中心 · R20 本机模拟更新包

## Goal

交付修正首次登录等待和跨页面授权的本机更新整包。保留旧任务、设置和退回副本。

## Requirements

- 用本地提交构建 Windows 预览，包含修正跨页登录的测试插件、离线对照和三个独立模拟入口。
- 使用新端口和新目录，保留旧版本、旧任务与回退副本。不接触真实账户、真实店铺或其他测试环境。

## Acceptance Criteria

- [x] 核对版本、整包、更新和 SHA-256，不覆盖原目录。
- [x] 复查扩展、网页、进度页、只读助手、配套服务和模拟升级。
- [x] 更新开发文档与本地 Git。
- [x] 区分未授权等待、模拟授权答复与人工确认。

## Notes

R20 由 2ec12da 离线构建。614 个文件，全部散列已核。真实等待、模拟延迟授权、4 页和 5 配置、网页及资金和广告场景、14 个版本升级和 6 个过期重登均通过。测试单独修正跨分钟相对时间比对。后续真实计时分开记录。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
