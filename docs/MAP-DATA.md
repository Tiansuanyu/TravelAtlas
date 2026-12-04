# 首尔地图数据与署名

截至 2026-12-04，全局地图可从项目内的两份 WGS84 GeoJSON 绘制。它们各自携带来源及许可证，可随静态资源下载。旅游区域是 TravelAtlas 编辑的近似范围，和行政区独立。

## 行政区

`data/seoul/districts.geojson` 使用 geoBoundaries 与 City Population 的 **KOR ADM2 2020**。从全国数据中按首尔范围和区名提取 25 个区，保留源要素编号，增补中韩文名称，并将坐标统一保留五位小数。这是历史概化轮廓，适合城市尺度的空间定位。首尔市政府 2025 年资料可以佐证区数，无法用来证明每段历史边线的现状。[数据元信息](https://www.geoboundaries.org/api/current/gbOpen/KOR/ADM2/) · [固定快照](https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/KOR/ADM2/geoBoundaries-KOR-ADM2.geojson) · [首尔市政府](https://english.seoul.go.kr/city-hall/history-of-administration/2-evolution-of-the-administrative-districts/)

署名为 **geoBoundaries / City Population**，按 CC BY 3.0 分发。数据集编号为 `KOR-ADM2-91817680`，下载文件的 SHA-256 为 `97f9064d72bc6a047d61eab951ba80036e22850b53dc6fc817ee21cff0f52a4f`。候选 southkorea/seoul-maps 记录的两套来源分别是 2013 年 KOSTAT 和 2015 年 JUSO。geoBoundaries 的数据年份较近，API 也列明原始数据许可。[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) · [southkorea/seoul-maps 来源说明](https://github.com/southkorea/seoul-maps#sources)

## 城市地理背景

`data/seoul/context.geojson` 是可自由取得的衍生地理数据库，单独按 ODbL 1.0 分发。显示时保留 **© OpenStreetMap contributors** 及版权链接。提取源为 BBBike Seoul 的 OSM PBF，服务器 Last-Modified 为 2026-11-28，SHA-256 为 `3a53875a6b21d339a7902c7fb3d8d9b9cbf9568ac33244de3cfce8ddf112711f`。原始 PBF 与地图瓦片均无需随网站打包。[BBBike Seoul](https://download.bbbike.org/osm/bbbike/Seoul/) · [OpenStreetMap 版权](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

提取范围为东经 126.70° 至 127.25°、北纬 37.38° 至 37.76°。处理过程使用 pyosmium 4.3.2 解析要素与多边形，Shapely 2.1.2 裁剪和合并，最终将经纬度精度设为五位小数。BBBike 抽取范围截断了部分汉江关系成员，另从 OSM API 读取完整关系 152336（v55）和 3769500（v28），按 outer/inner 环重新构面，再与水系合并。城市视图省略部分狭窄水道、小片绿地、道路、住宅巷道和站点。[汉江西段关系](https://www.openstreetmap.org/relation/152336) · [汉江东段关系](https://www.openstreetmap.org/relation/3769500)

| kind | 来源字段和处理 |
| --- | --- |
| forest | natural=wood 或 landuse=forest。合并林地后忽略小于 0.000055 平方度的斑块，简化外轮廓和小孔洞 |
| park | leisure=park 或 leisure=nature_reserve，保留主要绿地 |
| water | natural=water 或 waterway=riverbank。裁剪后合并大于 0.000012 平方度的水面，补全汉江 |
| street | highway=secondary 或 tertiary，按连接端合并线段 |
| primary | highway=primary |
| highway | highway=motorway 或 trunk |
| rail | railway=rail 或 subway，排除标有 service 的侧线 |
| station | 23 个有名字的地铁站定位点，含本轮攻略区域附近站点与部分换乘参照 |

线形简化容差 0.00026°，绿地和水体采用 0.00014–0.00046° 量级的容差。缩放到街区后，精简线形只宜用于确定相对方位。GeoJSON 中的 `license` 字段及本节说明应随数据再分发。

## 在线底图

Leaflet 可按需请求 OSMF 标准栅格 HTTPS。使用瓦片时须发送有效 Referer，显示可见且可点击的作者署名，遵循服务器缓存头，依靠浏览器普通缓存。仅请求用户当前交互视口所需瓦片，无需密钥；服务由捐赠支持，按可用容量提供，没有承诺的请求额度或 SLA。批量下载、Service Worker 预抓瓦片和机器人平移缩放抓图都违反其政策。此项目的城市背景来自开放原始矢量数据，独立于瓦片服务。增长到公共大流量前应重新评估供应方。[OSMF 瓦片政策](https://operations.osmfoundation.org/policies/tiles/)

2026-12-04 对首尔中心 `12/3492/1586` 的单次 HTTPS HEAD 返回 HTTP 200、`image/png`、`Access-Control-Allow-Origin: *`、44,137 字节及有效 Cache-Control。该检查确认了一个资源的响应头；韩国蜂窝网络、隧道内弱网和长期可用性仍须实测。自动化地图手势测试应拦截外部瓦片请求。[标准瓦片 URL 与访问要求](https://operations.osmfoundation.org/policies/tiles/#1-correct-tile-url)

OpenFreeMap 的公共服务提供全球矢量瓦片，无需注册或密钥，服务方声明无地图浏览或请求数配额，但不承诺 SLA。其 Leaflet 集成需 MapLibre GL JS 及桥接包；现阶段保留已有 Leaflet 渲染栈。若改用此服务，需要相应更新 OpenMapTiles 和 OSM 的署名、补测韩国覆盖和手机渲染，并按当时条款评估缓存。[OpenFreeMap](https://openfreemap.org/) · [官方 Leaflet 集成](https://openfreemap.org/quick_start/#using-leaflet)

## 攻略坐标与文字

places.json 使用逐点列出的 OSM 要素作为坐标参考。地点坐标及其数据库汇编按 ODbL 1.0 提供，分发时保留 **© OpenStreetMap contributors**。本项目中可取得同一版本的完整 places.json 和 sources.json。coordinateNote 区分入口、建筑或区域代表点。攻略文字为本项目整理的中文摘要，允许按项目 MIT 许可复用；来源网站的文章与图片仍由原权利人授权。四张区域照片另按署名记录的 CC BY-SA 4.0 分发，包含裁切、缩放和 WebP 转换。[OSM 版权](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)
