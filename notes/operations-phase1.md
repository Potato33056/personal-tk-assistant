# TK 运营中心第一期

本文记录一期本机已验收的配对码原型。后续按同账号直登和 Windows 局域网部署执行。 [同账号登录交接](operations-same-account-handoff.md)

一期接入逐店绑定、健康分、扣分违规和差评。绑定和查看使用星轨的共享服务，读取在已登录的商家页面中完成。绑定完成或开启健康统计时，当前店尝试同步。打开或切换到已登记的店、浏览器的 15 小时闹钟也会触发检查。手动同步跳过自动等待。运营中心可按店看已同步数据，临期申诉和未回复差评可打开原记录。

## 共享服务

1. 在两台电脑都可访问的验收主机上准备 Docker Compose 和 HTTPS 域名，域名解析指向验收主机。进入 `operations-service/`，为该环境配置 `XINGGUI_OPERATIONS_DOMAIN`、`XINGGUI_OPERATIONS_DB_PASSWORD`、`XINGGUI_OPERATIONS_USERNAME`、`XINGGUI_OPERATIONS_PASSWORD`。首次启动用后两个值初始化管理员账号。
2. 执行 `docker compose up -d --build`。用验收域名打开运营中心，检查 `/api/health` 返回成功。数据库持久卷保存店铺、设备和数据快照。验收和正式环境各自使用独立的域名、数据库和账号。
3. 登录验收网页，分别生成两个一次性配对码。在各自安装的验收扩展里打开「TK运营中心」并连接设备。在两台电脑各自的模拟商家页确认绑定。开启健康统计后，从网页或插件看两家店同步。

## 本机隔离验收

共享服务依赖安装在独立目录。本机脚本在 `reports/` 内构建隔离扩展、数据库和两份 Chromium 配置，用模拟商家接口跑绑定、自动同步、手动同步、看板明细和失败保留。它使用嵌入式 PostgreSQL 验证与部署服务共用的 SQL，浏览器实例相互独立。

```powershell
npm --prefix operations-service ci
node operations-service/acceptance.mjs
```

脚本默认使用仓库验收目录下的 Chrome for Testing，也可设置 `TK_TEST_CHROME` 指向验收浏览器。一次运行的结果和截图保存在对应的 `reports/operations-phase1-*/`。实体双机验收另记服务落点、两台设备和验收结果。

### 两台实体电脑

只在独立验收服务设置 `XINGGUI_OPERATIONS_FIXTURES=1`。在两台电脑使用同一份源码和各自的验收浏览器，安装本节所需依赖。先在验收网页生成 A、B 两个配对码，再在两台电脑分别设置 `XINGGUI_ACCEPTANCE_ORIGIN` 为验收 HTTPS 域名，`XINGGUI_ACCEPTANCE_PAIR_CODE` 为对应的一次性配对码。第一台运行 `node operations-service/acceptance.mjs --device=A`，第二台运行 `node operations-service/acceptance.mjs --device=B`。脚本会在各自独立的浏览器配置中配对并绑定模拟店。若没有仓库自带的 Chromium 和 Playwright，设定 `TK_TEST_CHROME` 并按 [开发与发布](../CONTRIBUTING.md) 准备 Playwright Core。

两台设备各自通过后，从任一台打开共享网页，确认两家都可查看。样例共 3 条临期申诉和 2 条未回复差评，两个数据入口都应能定位到对应模拟店。各设备生成的验收截图和结果分别保留。
