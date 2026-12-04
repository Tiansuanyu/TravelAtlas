# TravelAtlas 开发约束

- 先读 docs/UPSTREAM_AUDIT.md 和 docs/ROADMAP.md。保留 TRIP 原入口、Git 历史、许可和可复用的模块。新功能从静态入口和当前阶段需求出发。
- 城市、区域、地点、来源和事件数据独立于 UI。使用稳定 ID 与 GeoJSON 经纬度顺序。地图和列表共享筛选状态，手机交互不能依赖 hover。
- 公开来源逐字段核实。区分行政区与近似旅游区，记录年份与再分发许可。活动按目的地时区核实年份、场次及例外日期。未知信息如实保留。
- 私人住宿、笔记、打卡、备份不得进入公开数据或构建产物。不得预抓地图瓦片、虚构小红书原帖、复制第三方文章或无授权照片。
- 在 src 执行 npm run validate:data、npm run typecheck:atlas、npm run build:atlas 和 npm run test:atlas。自动化测试拦截在线瓦片。记录实际测试与未核实平台。
- 保持 Pages 相对资源路径，不注入上游鉴权或运行时 API。推送、发布以及远程设置变更须有用户明确授权。
