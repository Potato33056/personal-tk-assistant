# personal-tk-assistant 维护约定

- 开始修改前先读 `README.md`。原有 TK 业务以本地参考目录 `tk-aurora-analysis` 中恢复的 TK 极光 v3.2.2 源码为基准，保留星轨 0.2.116 已合入的 v3.3.2 对齐改动。涉及 v3.3.2 差异时按原包和模块笔记复核。参考材料的配置方法见 `CONTRIBUTING.md`。
- 改动前核对原版入口、默认值、显示条件、筛选、分页、导出、请求和结果。只移除个人版自行加上的业务限制，不增设业务门槛。保留平台登录、验证、权限和店铺隔离。
- 缺少原版地区配置、原服务授权或真实响应时，在对应页面的对接说明记录缺口和来源。使用真实的配置与响应，不猜地区类型值或提交参数。模拟验证与真实店铺验收分别记录。
- 继续使用本人配置的 AI 服务。暂缓引入原作者账号、权限和付费接入。依赖授权的原版功能保留入口和相关控件，标明待接入。可用当前商家会话完成的阶段继续推进。
- 当前按个人自用开发。星轨不设使用次数和商业配额，不增加会员、充值、计费或商用授权门槛。保留外部平台本身的授权、限流与错误处理。分页大小、同步间隔和失败退避按已核实的业务要求执行。
- 自主分阶段推进。每轮先看 README 和对应对接笔记，只复查当前阶段相关的源码。阶段结束记录版本、验收结果和剩余依赖，下一轮直接接续。

## 内部自用开发原则

适用于运营中心、商品工作台、插件和配套服务。先保证常用操作直接、简单、可靠。新增拦截前先说明省掉它会造成的具体错误。没有明确风险就省掉，有实际需求再补。细则见[项目开发规范](CONTRIBUTING.md#internal-use)。

- 可用数据先展示，可导出的记录直接导出。缺少可选字段只影响相关字段，独立任务逐条处理。一次汇总失败与待核对项，避免重复确认。默认沿用有效登录，不为将来的商业化预设配额、审批或角色门槛。
- 保留平台必要条件、账号和店铺隔离、金额准确性及防重复提交。不可逆删除、真实投放和发布要确认实际对象及范围。结果不明先查回。未经授权不读写真店。
- 已核实的原行为继续沿用。原站规则缺失且用户同意自主设计时，按星轨规则开发并记录依据。分别报告星轨实现、原版对照、真实环境验收，不以缺少原站证据阻止独立实现，不编造接口或返回值。

## 星轨界面开发约定

1. 新增或改造界面前先读[视觉规范 V1](notes/ui-design-system.md)和[交互规范](notes/ui-interaction-guidelines.md)。按[页面模板](notes/ui-page-templates.md)确定结构，按[组件复用清单](notes/ui-component-library.md)核对已有实现。未迁移的页面保留现状，不因局部修复重做整个模块。
2. 星轨界面统一支持浅色、深色和跟随系统，首次浅色。密度分标准、紧凑，默认标准。复用语义颜色和控件，样式只作用于星轨容器。切换外观保留输入、选择和任务，不能触发业务请求。专用组件的例外在模块笔记写明依据与验证方式。
3. 模板图使用模拟数据。保留图中省略的入口和原功能。逐项核对空选、跨页、全店、计费、权限和店铺范围。区分提交、核验和最终结果，保留旧任务待核对记录，未知结果不得重复提交。涉及业务差异先说明原行为、调整理由和影响，另行确认。
4. 按[验收清单](notes/ui-acceptance-checklist.md)复验受影响的界面，记录主题、尺寸、操作、预期、实际和证据。未验项标明原因。更新对应模块笔记与[项目进度总表](notes/project-progress.md)，保留原编号。共用规则有变动时同步更新规范、示例和验收项。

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
