# R22 运营中心本机模拟更新与带状态升级

## Goal

从最新本地提交构建独立的 0.2.118.22 模拟更新整包，保留 R21。纳入违规建议、店铺关键词、判罚和品牌来源、指纹状态及旧缓存恢复。用解压副本复验网页、扩展、样表、会话和老版本升级。

## Requirements

- 沿用仅本机运行的三个入口，端口 18445。完整保留旧版和原状态，仅在测试副本中演练升级。
- 配套包含第六十六至六十九批。进度页补 R21 版本基线，保留模拟样表和原格式待核说明。
- 不操作用户浏览器、R5、广州服务、正式包或共享构建目录。

## Acceptance Criteria

- [x] 构建点、文件清单、校验和与 R21 差异吻合。
- [x] 对解压件检查本机网页、配套插件、账户、广告、素材、样表和新增的违规及指纹状态。
- [x] 在副本中验证 R6 至 R21 备份升级、重复运行、旧任务和过期恢复，更新本地 Git 及开发文档。

## Notes

R22 从 628a3dc 独立构建，已验 16 版升级与 8 组会话失效恢复。见 ops-r22-local。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
