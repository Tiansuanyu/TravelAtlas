# 攻略数据规范

静态数据全部采用 UTF-8。data/index.json 的 defaultCity 指向同级城市目录。新增城市时复制目录结构并替换数据，最后切换 defaultCity。UI 当前使用简体中文。

| 文件 | 约定 |
|---|---|
| city.json | id、name、nameEn、nameKo、country、countryCode、timezone、language、center、bounds、zoom、tripStart、tripEnd、dataVersion。regionOrder 指定导航顺序，regionStyles 配置 PrimeIcons 名与颜色，categories 为多标签的 ID 到中文名映射。landmarks 为地图文字参照 |
| districts.geojson | FeatureCollection of Polygon/MultiPolygon，properties 有稳定 id、名称、来源和边界年份；为行政轮廓 |
| regions.geojson | 自定义近似旅游区，可以交叠。每个区域含 id、kind=travel、中英韩名称、center、summary、tags、guide 和有效的闭合几何。guide 必须在 guides/ 内 |
| context.geojson | 带来源和独立许可的地理背景，properties.kind 决定水系、绿地、道路、轨道、站点的样式 |
| places.json | 数组。稳定 id、cityId、regionId、name、nameKo、coordinates、addressKo、categories、tags、summary、experiences、cautions、sourceIds、verifiedAt、verification、landmark。coordinateNote 记录坐标取点依据。首个类别用于图标，其余类别同样可筛选 |
| sources.json | 数组。id、title、platform、原始 HTTPS url、retrievedAt、supports。supports 限定该来源支持的事实，可分别标记地址、坐标、场所特色或公告 |
| photos/ 和 guides/ | 每区一张同名 WebP、一篇 Markdown。credits.json 记录 regionId、title、author、sourceUrl、license、licenseUrl、changes |

坐标全程按 GeoJSON **[经度, 纬度]** 存储。日期为目的地本地 YYYY-MM-DD。核实状态使用 unverified、community_reported、cross_checked、official_verified、stale、conflicting。cross_checked 只覆盖来源记录支持的事实。营业时间、价格、预约和临时闭馆信息缺少可靠依据时不作承诺。原型未采用无法核实的小红书原帖；详情列出本次真正使用的来源。

## 维护一个地点

1. 以韩文名称核对商家或机构身份、地址，从允许再分发的数据源确认经纬度。添加或复用原始来源，记录核实日期和支持字段。
2. 在 places.json 添加地点。改名、纠正坐标、排序均保留原 id。将最主要的分类放在 categories 首位。
3. 执行 src 中的 `npm run validate:data`。检查引用、日期、URL、GeoJSON、坐标顺序和范围；构建后在手机视口打开该区域，检查标记及可读性。
4. 有来源冲突时在 cautions 说明具体字段。社区体验应原创摘要，未经授权的图片不可随包分发。

事件模型和导入校验在 Phase 4 加入，届时约束 placeId、regionId、sourceIds、时区、场次、暂停日与有效期。静态公开数据不能包含私人记录和住宿细节。
