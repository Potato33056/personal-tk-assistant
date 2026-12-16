# 运营中心 R13 · 广告户、账号与三种选片更新整包

## Goal

打包第 36 到 39 批的可用本机进度，保留 R12 所有本机入口。

## Requirements

- 从已核对的同一提交构建插件、服务和只读工具。保留三个启动入口、隔离旧 R5 与原有目录。
- 解压件实测三种来源、广告和发布账号分离、旧功能与升级保护。

## Acceptance Criteria

- [x] 本机三入口、口令失效、八项工具、插件版本及本机账号交接通过。
- [x] 三种来源、两类连接、九个规则模板与导出实跑，不对外登录或投放。
- [x] 用七份旧版副本测试升级与备份，记录文件哈希、未验证项和本机使用说明。

## Notes

Windows x64 本机测试包，基于 ab24a51。三个入口、解压文件、账号和七版备份验证通过。未部署，首次授权弹窗未实测。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
