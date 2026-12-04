# TRIP 上游审计与静态化决策

2026-12-04，工作树起始干净。HEAD、origin/main、本地 upstream/main 及只读查询得到的上游 main 均为 `856b1edfe81a735fce4b544c2e16a6518cebf164`，本地可追溯 709 个提交。基准仓库是 [itskovacs/trip](https://github.com/itskovacs/trip/tree/856b1edfe81a735fce4b544c2e16a6518cebf164)。近期历史包含地图交互修正，公开仓库有 Issues 和 PR。不能据此推断其测试覆盖率。

## 源码走查

| 问题 | 在本提交中观察到的实现 | 对 TravelAtlas 的影响 |
|---|---|---|
| 工程 | src/package.json、package-lock.json、angular.json 定义 Angular 21、TypeScript 严格模式、CLI application builder、PrimeNG、Tailwind 4、Transloco、Leaflet 1.9 和 markercluster | 同一依赖锁、构建器及地图栈可产出独立入口 |
| 服务端 | backend/trip/main.py 挂载 API、附件及前端；db/core.py 使用 SQLModel、SQLite，Alembic 做迁移；有 JWT、OIDC、用户和权限 | 静态读取无须这个进程，原服务保留 |
| 入口 | src/src/app/app.routes.ts 的 home 和 trips 经过 AuthGuard，匿名分享仍凭 token 向服务端读取。app.config.ts 注册鉴权拦截器、翻译初始化、主题及 SW | Pages 入口独立 bootstrap，避免偷偷触发登录刷新、根路径翻译或旧 SW |
| POI | types/poi.ts 的 Place 使用数字 ID、单一 Category、图片、经纬度、外链和 visited/favorite；后两者原本可以回写 API | 旅游区、多分类、多语言、来源和核实状态另建只读模型，私人状态以后按稳定字符串 ID 关联 |
| 地图 | shared/map.ts 的 createMap 初始化 Leaflet、OSM 栅格、默认巴黎视图、上下文菜单；createClusterGroup 调用 markercluster。placeToMarker 绑定类别图像、颜色、标题与悬停提示 | 以可选参数配置起始视图、只读交互、图标与聚合阈值，保留旧调用默认值 |
| 联动 | components/dashboard/dashboard.component.ts 从 ApiService 获取 POI，signals 派生 filteredPlaces，moveend/zoomend 更新视口，注册 marker 点击和详情操作。services/trip-map.service.ts 同时依赖 trip/day/item 数据 | 保留双向联动模式，新增小型区域浏览视图，避免把攻略伪造成行程 |
| 列表与详情 | shared/place-box-content 注入 ApiService、UtilsService、Transloco，带编辑、删除、GPX 等动作。shared/place-list-item、link-chip 也有行程/对话框相关逻辑。MarkdownPipe 可独立使用 | 复用可独立运行的 Markdown 渲染器和图标，增加只读攻略面板 |
| 移动端 | 地图已有触摸平移/双指缩放、按设备启用 tooltip，面板和模态框有响应式断点；上游没有旅游区选择与攻略半屏这一组合 | 使用原生 Leaflet 手势和响应式面板，真机仍需验收 |
| 数据访问 | services/api.service.ts 使用根路径 /api，拦截器附令牌与处理刷新。仅替换 getPlaces 不能覆盖用户、配置、分类、图片、写操作等依赖 | 静态入口只加载同源数据，未来私人记录可单独使用 IndexedDB/localStorage |
| 部署 | upstream 的 gh-pages.yml 发布 Docusaurus 文档；docker-publish.yml 构建原产品容器；Angular 入口默认根路径，直接导航深层路由依赖服务器 | Pages 发布攻略构建产物，base href 使用相对路径，选择状态留在单页 |
| 离线 | 已有 Angular service worker、manifest、ngsw-config.json，适合后续复用；其缓存范围和 scope 须针对攻略重新设计 | 当前静态入口不注册 SW；不得预取 OSM 底图 |

## Demo 与基线实测

公开 Demo 首页返回 Angular HTML。实际下载并检查首页引用的 main-NAFMQMHN.js，内嵌示例数据，getPlaces 和 getCategories 直接返回 Observable，部分编辑仅操作内存或显示演示提示，登录动作会跳转。其 /api/info 返回 HTML。当前 main 源码及 angular.json 未提供对应的 Demo 配置或 mock 服务，不能按 README 链接假设本地存在开关。[在线 Demo](https://itskovacs-trip.netlify.app/)

在 src 执行 `npm run build -- --output-path /tmp/travelatlas-upstream-build` 成功，初始资源 2.45 MB，有预算和 CommonJS 警告。仅有静态产物不等于原有业务可以脱离 API。`npm test -- --watch=false` 实测因缺少 karma-jasmine 退出 127；当前提交没有受跟踪的 *.spec.ts 或 Python test 模块。无 lint script。没有修改或移除 Karma target，也未运行完整 Docker/数据库系统。

## 决策

选择**同仓 Angular 静态入口**。直接共用地图辅助函数、Leaflet 图层/聚合、PrimeIcons、现有 MarkdownPipe 和 Angular 构建工具。新增范围是静态目录读取、区域与地点选择、来源展示以及手机面板。鉴权、附件、管理员、多用户和日程页保留在原入口。相比全应用替换 API，这条路线无需维护大量无意义的模拟写接口。React/Vite + MapLibre 可以使用 OpenFreeMap 矢量服务，但需要迁移入口、交互、构建、类型与地图适配，在本轮的四区只读原型上没有相称的收益。OpenFreeMap 的 Leaflet 集成同样需要额外渲染层。[OpenFreeMap](https://openfreemap.org/)

上游 MIT，须分发原 license.txt 和 Kovacs 版权声明。生产包另保留依赖许可；行政边界、照片及在线瓦片独立署名。OSM 标准瓦片只供当前交互视口，必须保留可见署名、Referer 和 HTTP 缓存，不做批量下载。服务没有 SLA，保留列表入口。[瓦片政策](https://operations.osmfoundation.org/policies/tiles/)

审计时待验证的 GitHub Pages HTTPS 部署已于 2026-12-04 完成。首尔蜂窝网络速度和 iOS/Android 真机交互仍待验证，最新实测结果见 TESTING.md。

浏览器实测补记：Demo 根页面标题为 TRIP - Welcome；直接访问 /home 后标题为 TRIP - Map，出现地图、聚合计数、Places 和 Filters。观察这个加载窗口内没有发往同站 /api/ 的请求。这里只验证了匿名地图打开。静态原型的首次浏览器检查还发现 CommonJS 插件扩展在命名空间导入中不可见：共享 helper 改为使用 Leaflet 的真实默认导出，保留 markercluster 注入的方法。该回归由生产包浏览器测试覆盖。
