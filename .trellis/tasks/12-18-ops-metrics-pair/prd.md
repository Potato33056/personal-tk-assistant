# 运营中心 128、129 同账号分项补验

## Goal

**2026-12-18 暂缓。** 用户将全部长测移至最终验收，原定时与专用服务已停止。129 的观察时间、旧值和跨机回款已另记 12-18-ops-metrics-observed。美国店 60 分钟到期后缺最后一次恢复回执，128 保留待验证。该归档的 metrics 目录保存了本轮共用的主机、场景、路由及回放脚本。

以下保留本轮原计划。

在与现有联测隔离的模拟环境验证同一站点的跨设备失败退避、观察时间与迟到写入。

## Requirements

- 不改现有双机窗口、真实商家、系统设置或浏览器配置。仅临时回环或约定的指定设备。
- 重用已核实的极光行为，不修改业务口径。实体、模拟和原服务留存证据分开。

## Acceptance Criteria

- [ ] 验证两个独立设备身份中的旧结果不会覆盖另一端更新的字段。
- [ ] 核对缓存、限流和四档重试。记录已经取得和仍然缺失的实际时间证据。
- [ ] 归档不含联测码、账号凭证、地址、浏览器数据或数据库。

## Notes

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
