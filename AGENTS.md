# personal-tk-assistant 维护约定

- 开始修改前先读 `README.md`。业务以本地参考目录 `tk-aurora-analysis` 中恢复的 TK 极光 v3.2.2 源码为基准，界面沿用已认可的 Taste 版。参考材料的配置方法见 `CONTRIBUTING.md`。
- 改动前核对原版入口、默认值、显示条件、筛选、分页、导出、请求和结果。只移除个人版自行加上的业务限制，不增设业务门槛。保留平台登录、验证、权限和店铺隔离。
- 缺少原版地区配置、原服务授权或真实响应时，在对应页面的对接说明记录缺口和来源。使用真实的配置与响应，不猜地区类型值或提交参数。模拟验证与真实店铺验收分别记录。
- 继续使用本人配置的 AI 服务。暂缓引入原作者账号、权限和付费接入。依赖授权的原版功能保留入口和相关控件，标明待接入。可用当前商家会话完成的阶段继续推进。
- 自主分阶段推进。每轮先看 README 和对应对接笔记，只复查当前阶段相关的源码。阶段结束记录版本、验收结果和剩余依赖，下一轮直接接续。

<!-- TRELLIS:START -->
# Trellis Instructions

These instructions are for AI assistants working in this project.

This project is managed by Trellis. The working knowledge you need lives under `.trellis/`:

- `.trellis/workflow.md` — development phases, when to create tasks, skill routing
- `.trellis/spec/` — package- and layer-scoped coding guidelines (read before writing code in a given layer)
- `.trellis/workspace/` — per-developer journals and session traces
- `.trellis/tasks/` — active and archived tasks (PRDs, research, jsonl context)

If a Trellis command is available on your platform (e.g. `/trellis:finish-work`, `/trellis:continue`), prefer it over manual steps. Not every platform exposes every command.

If you're using Codex or another agent-capable tool, additional project-scoped helpers may live in:
- `.agents/skills/` — reusable Trellis skills
- `.codex/agents/` — optional custom subagents

Managed by Trellis. Edits outside this block are preserved; edits inside may be overwritten by a future `trellis update`.

<!-- TRELLIS:END -->
