# 静态模式架构

| 层 | 入口与职责 |
|---|---|
| 构建隔离 | src/angular.json 的 atlas 配置使用独立 index、main、tsconfig、assets 和样式，附原 MIT 与依赖许可。上游默认 build、serve、Karma、后端和 Docker 保留 |
| 读取 | src/src/atlas/catalog.ts 从相对路径 data/index.json 找到默认城市，并行读取城市配置、区域、地点、来源、背景及署名。区域 Markdown 在用户选择后读取。请求失败可重试 |
| 选择状态 | main.ts 的 Angular signals 保存区域、地点、关键词、类别、视口与面板状态。地图和列表读取同一筛选结果。列表可限定当前区域或切换到视野内所有区域 |
| 地图 | atlas-map.ts 管理 Leaflet 各图层、cluster、fitBounds、setView 与 ResizeObserver。坐标只在 Leaflet 边界转为纬经度。区域多边形与标签均可选择；移动或缩放后向列表发布 bounds |
| 语义缩放 | zoom < 13 显示行政区名称、旅游区标签及地标。13–14 级显示地铁站、主要地点和选中区内地点。15 级起显示所有符合筛选的地点，16 级起展开密集点。筛选指定类别时可在全览中看到匹配项 |
| 地图复用 | shared/map.ts 可选配置视图、禁用编辑菜单、延后创建栅格层及改变聚合阈值。原 placeToMarker 与静态模式共用 createPlaceMarker；两者保留自己的分类图标外观 |
| 内容展示 | atlas.html、atlas.css 提供只读攻略、地图/列表切换、弹性布局与手机三档面板。复用上游 Angular CDK 的剪贴板指令复制韩文地址。用户可主动打开来源、Naver 名称搜索和 Kakao 坐标地图。区域 Markdown 经过上游 MarkdownPipe 和 Angular 的 HTML 净化 |
| 降级 | 本地城市背景独立于在线瓦片；瓦片错误提示可进入列表。列表与地图切换保留当前阅读对象。关键目录文件加载失败显示错误及重试，不把错误伪装成零个地点 |

## 请求路径

打开发布目录后，浏览器仅从同源读取静态产物和公开数据。放大到区域或街区时，Leaflet 可按需读取 city.tileUrl，在图层面板可以关闭。应用无鉴权 interceptor、无 /api 调用、无运行时 AI、无前端路由回退要求。刷新或重新打开后从城市全览开始。

## 下一条边界

新增活动时以 placeId 关联地点，独立管理时间与核实状态。私人数据另建浏览器存储层，以稳定 ID 关联公开攻略。构建过程不能把个人备份或真实住宿位置复制到 Pages。
