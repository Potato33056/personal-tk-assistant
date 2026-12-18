# 离线体验工作台直达当前运营中心

## Goal

从新解压的整合包复查工作台到本机运营中心、产品页和个人中心的跳转。只使用临时配置，不更改独立插件的登录和权限。

## Requirements

- 先从 R31 原件复现，读取本机演示的网页状态和插件页面状态，验证现有登录与跳转规则。
- 仅在隔离模拟体验的空配置内设置本次演示的已登录网页地址。禁止写入或复制插件凭证、改动权限和用户现有配置。
- 保留原 ZIP，验证能够一次打开两个模块、从工作台回到运营中心、退出后仍按原登录流程处理。
- 沿用星轨外观和旧任务行为，复验两个分支的离线入口，更新专项记录。

## Acceptance Criteria

- [x] 复现并留存原入口及实际去向，验证修正后的跳转、退出和重新启动，不额外授权。
- [x] 验证离线入口使用同一包内插件，用户原目录、两处 dist、云端与比特 R5 未变。
- [x] 记录本机模拟边界、发布差异和未验行为。

## Notes

复现首次点击到个人中心，验过直达修订、退出后访客页及 28 段进度对照。补充入口只增加新文件，未更新任何实际安装。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
