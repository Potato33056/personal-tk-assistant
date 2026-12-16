# 运营中心 200，本机音乐试听与混音预览

## Goal

按官方页面控制项补视频配乐的本机交互，模拟音频仅由本机合成，不接触真实曲库。

## Requirements

- 核对音乐选择、试听、移除、默认值与音量限制。
- 本机只用明确标注的合成测试音，保留原视频、标题、封面及排期。
- 曲库来源、授权和平台混音结果不作推断。

## Acceptance Criteria

- [x] 核对账号国家与曲目切换，停止和释放试听。
- [x] 核音量边界、全静音、返回原声、切换账号和草稿。
- [x] 复验浏览器明暗、窄屏与发布页，更新总表、文档与 Git。

## Notes

200 为部分实现。1245 项离线和 8 组发布浏览器流程通过。使用本机两段合成音，未接入真实曲库。详见 notes/ui-acceptance-checklist.md#ops-posting-music。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
