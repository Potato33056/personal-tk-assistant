# R30 整合源码与可复查进度

## Goal

把两个模块保留在同一份本地 Git 源码，验证整包对应关系和 206 项进度，保持独立分支。

## Requirements

- 仅创建独立本地整合分支，固定已验的运营与商品工作台两个来源。保留原工作区改动，不推送。
- R30 进度记录以归档提交为准，区分包内 R29 快照和后续专项验证。

## Acceptance Criteria

- [x] 核对两份父提交、插件源文件、服务和独立整合目录的全套测试。
- [x] 复核进度页 R29 至 R30 的 3 项状态变化和 206 行。

## Notes

R30 本地独立整合分支 ec815c5，未切换或合入其他开发分支。1563 项中起初有两项缺少 54 类配置样本。已补齐同一提交的样本并重跑两份测试文件，36 项通过。进度页 27 个对照区间通过。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
