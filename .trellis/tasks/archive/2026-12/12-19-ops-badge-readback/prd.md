# 核对检测回流、旧缓存和跨日提示

## Goal

复核 155、159、160。按极光 3.3.2 商品风险模块对照读取前后时间和同步后缓存。只用本机模拟检测。

## Requirements

- 不调用原站或外部检测，不改变授权、开关、重查周期和站点归属。
- 核对检测时间跨整天、缓存读写中途变更和写入失败时页面所见。

## Acceptance Criteria

- [x] 原版和本机用相同模拟时钟、相同响应验证缓存期限和跨日摘要。
- [x] 写入失败或延迟时，开关、换店、退出及既有页面不再显示已失效的风险提示。
- [x] 只跑短时离线和模拟浏览器验收，更新专项表和开发记录。

## Notes

原包摘要和缓存期限、登录切换和存储失败验证通过。18 项专项、16 项界面、泰美双站及全量 1550 项通过。真实检测源仍待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
