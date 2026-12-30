# 网站跨团队只读共享实施与验收

范围：自部署 Umami，团队 A 已拥有网站 W，按需共享给 B、C。只增加读取授权，
不复制网站、不迁移事件、不改埋点、计费归属或公开分享链接。个人网站先不支持。
接收团队所有当前成员均可查看网站分析（包括事件、会话明细），不新增回放、
原始数据导出、查看公开链接或通过看板二次分享的权限。独立取得的其他权限不被降级。

## 逐项实施与验收

按顺序执行，每步完成后记录证据。未实际运行的验收不算通过。

1. [x] 数据模型与生命周期。新增 website_team_share，网站和接收团队组成主键，
   按团队建索引，两侧外键级联；转移、软删除在原事务内清理。重置不变更归属。
   验收：迁移可执行；同一组合最多一条；B 删除不影响 W，转移后旧授权失效。
2. [x] 授权管理。提供网站下的 team-shares 查询、添加、移除接口。系统管理员
   或有写权限的源团队所有者/经理可管理，添加时还须有目标团队管理权限；
   移除不要求仍在目标团队。拒绝自身、已删除团队、个人站和伪造身份。
   验收：只返回可选团队及已授权团队的 ID/名称；重复操作幂等，普通成员和
   仅接收方管理员直接请求均不能授权，转移与新增并发不遗留旧授权。
3. [x] 列表与只读鉴权。团队查询并入共享关系，全局搜索、分页按网站去重；
   详情、统计、筛选和批量图表使用同一成员关系，保留原有所有权、计费和
   公开令牌边界。屏蔽共享用户不需要的分享码及采集配置，不扩大写入及看板权限。
   验收：B、C 看到同一 ID 和历史数据，非成员看不到；B 不能修改、重置、删除、
   转移、再分享。撤销 B 或成员退出后下一次读取失败，A、C 不受影响。
4. [x] 管理界面。源团队网站设置新增团队共享区，选择、添加、查看、移除，
   提供加载、空态、错误和操作反馈。接收方列表标记只读，隐藏不适用入口，
   不依赖前端限制授权。验收：设置页操作后刷新仍正确；接收方从自己的团队
   打开分析，无需切换到 A，不能从设置直链操作。检查中文和英文显示。
5. [x] 回归与交付。执行 Prisma、类型、格式、相关单测和可用的隔离数据库/API、
   界面验证，记录通过、失败及未验证项。核对变更和部署步骤，不连接或变更生产。

## 上线与回退

现有 Dockerfile.custom 默认只在官方镜像上包装埋点脚本，不会编译本地源码。
先用根 Dockerfile 构建源码镜像，再指定它作为自定义镜像的基础，保留原埋点过滤逻辑：

```sh
docker build -f Dockerfile -t umami-local:3.5.1-team-share-src .
docker build -f Dockerfile.custom --build-arg UMAMI_BASE_IMAGE=umami-local:3.5.1-team-share-src -t umami-local:3.5.1-custom.2 .
```

确认最终镜像包含 28_website_team_share 迁移、团队共享 API 和包装后的 script.js。
deploy/compose.override.yml 指向 custom.2，发布前保留 custom.1 和原配置。新镜像的
scripts/start-docker.sh 在启动服务前运行 check-db.js，检查迁移日志及状态后再放流量。

备份数据库，先应用增量迁移再切换应用，使用测试团队复验添加、读取和撤销。
回退时先停止共享管理和撤销授权再回退应用，保留空关联表；旧版本未实现转移清理，
重新启用前复核授权。不得以回退为由清空网站或历史数据。

## 本地开发阶段验收记录

1. 本地独立 PostgreSQL 空库执行 prisma migrate deploy，01 至 28 全部成功；
   prisma generate 成功。网站和团队查询单测 13/13 通过（含转移清理断言）。
   关联表约束及真实删除已在第 3、5 步联验。另在含测试数据的 27 版库成功增量应用 28。
2. GET /api/websites/{websiteId}/team-shares，POST 同路径发送 teamId 和
   action: add/remove；服务端从登录身份推导授权，事务内按当前归属更新并锁住网站。
   本地 Playwright 管理接口用例通过，覆盖个人站、身份、跨团队、角色、重复操作。
   定向运行默认全库覆盖率门槛未满足，最后跑全套。OpenAPI 194/194 显式契约。
3. 新增 API 用例 2/2 通过。在本地 PostgreSQL 先采集再授权，B/C 读到 A 的同一条
   访问；验证了搜索去重、批量图表、拒绝写入和看板再分享、两条授权路径独立、
   移除成员、撤销、删除接收团队和并发转移。
4. Browser plugin not available，使用仓库 Playwright Chromium。桌面 1366×900、
   手机 390×844，英中界面。从 A 设置页添加并刷新，B 列表显示只读，进入分析
   返回 200，设置直链无表单；从 A 确认移除，B 刷新后消失。原有网站增删改及
   新用例共 4 项和测试初始化通过。无横向溢出、页面异常或框架报错浮层；
   示例域名的外部 favicon 返回 404，不影响统计。
5. 本地功能验收通过。完整回归存在下述基线问题，未修改无关断言。没有推送、
   切换镜像、操作生产库或为真实团队授权。

| 检查 | 结果 |
| --- | --- |
| Prisma validate、tsc --noEmit、git diff --check | 通过 |
| Biome check（变更的手写 TS/TSX） | 37 个文件通过，仓库配置版本和弃用提示保留 |
| OpenAPI / API client | 194/194 显式契约；重新生成后客户端检查通过 |
| TZ=UTC vitest run --maxWorkers=4 | 196 个文件，1559/1559 通过；本机默认时区首次运行有 date、crypto 两条日期相关断言失败 |
| 全量 PostgreSQL API | 280/281 通过。tests/api/event-data.spec.ts:276 预期对象未包含实际返回的 grandTotal；另取未修改 f7a45c088、独立 27 版数据库复现。覆盖报告另有 6 个目标/漏斗端点未覆盖 |
| 本地生产模式构建 | 隔离副本按 Dockerfile 放入 docker/proxy.ts，SKIP_BUILD_GEO=1 pnpm build:docker 通过；filter-tracker.mjs 包装成功 |
| 构建产物联验 | 本地启动 .next/standalone/server.js，teams、websites、website-team-shares 三组 API 共 33/33 通过；共享 Chromium 流程及初始化 2/2 通过 |
| 未验证 | Docker 服务未运行，未构建或启动实际镜像；未跑 ClickHouse、真实域名、线上验收 |

### 定向复验

仅在隔离、可丢弃的本地数据库和服务上运行，API 测试会重建固定测试数据，
浏览器初始化会更换测试库默认管理员密码。两套测试应使用独立库或先 API 后浏览器。
按 docker-compose.test.yml 的环境启用测试配置，先生成 Prisma 客户端、OpenAPI 和工作区包。

```sh
pnpm exec playwright test -c playwright.api.config.ts tests/api/website-team-shares.spec.ts tests/api/teams.spec.ts tests/api/websites.spec.ts --reporter=list
pnpm exec playwright test --project chromium tests/e2e/website-team-shares.spec.ts tests/e2e/website.spec.ts --workers=1
```

撤销影响后续请求，不会清除已显示或已保存的数据；同时加入 A 或其他获授权团队的成员
仍按剩余授权访问。若 A 主动删除网站或所属团队，原有删除语义不变，共享不是备份。
