# 本机模拟更新整包与 64 项清单

## Goal

将多工单、保证金退款金额、断开时的旧请求拦截和 64 项清单打入独立的 R29 本机模拟测试包。

## Requirements

- 基于本地 Git 提交构建。隔离目录，保留 R28、比特 R5、广州、旧库和两处 dist。
- 沿用本机模拟的三个入口，说明更新、回退和未确认范围。不引入真实凭据，不访问真店。
- 保留此前已验的模拟店样表和进度对照，增加 R28 对照点和未结事项。

## Acceptance Criteria

- [x] 检查内外两层包、源码版本、路径、签名清单、可选范围及旧插件回退。
- [x] 对解压件验收访客、模拟账户、导出和插件读取。验证本批改动确实在包内。
- [x] 交付可独立启动的本机测试包和散列，记录实际验收和仍未验项目。

## Notes

R29 本机模拟更新已交付，23 个旧版的插件更新、15 组到期、6 组回退与重升均通过。步骤和限制见 bundle/README.md 及 ops-r29-local 交接。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
