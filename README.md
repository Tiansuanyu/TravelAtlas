# TravelAtlas

Plan less. Explore more.

[打开首尔在线指南](https://tiansuanyu.github.io/TravelAtlas/) · 可直接用手机浏览器访问。

为随性旅行者准备的静态地图攻略。首站是 2026 年 12 月 21 日至 2027 年 1 月 9 日的首尔。打开地图，点选安岩、弘大、钟路或圣水，按兴趣筛选地点，读体验建议与原始来源，复制韩文地址，或打开 Naver Map 与 Kakao Map。高丽大学是公开校园参考点。

## 当前版本

Phase 0–3 原型包含 25 个行政区的 2020 年轮廓、4 个自定义探索区域、16 处地点、4 篇区域攻略。城市全览直接读取同源的 GeoJSON，区域和街区视图支持在线 OSM 街道、地点聚合、视口筛选以及地图与列表双向选择。手机使用可收起、半开、全开的底部面板。需要在弱网中查看已经加载的攻略时，可以切换“攻略列表”。

静态入口与原 TRIP 自托管应用共用 Angular、Leaflet、markercluster、PrimeIcons、地图辅助函数及 Markdown 渲染。普通浏览不需要登录或应用服务器。时间图层、私人收藏、笔记、备份与 PWA 列在后续计划中。[上游审计](docs/UPSTREAM_AUDIT.md) · [架构](docs/ARCHITECTURE.md) · [路线图](docs/ROADMAP.md)

## 本地运行

使用 Node.js 22.12+ 的 22.x 版本与 npm。仓库根目录进入前端：

```sh
cd src
npm ci
npm run start:atlas
```

打开终端输出的本地地址。原 TRIP 入口继续使用 `npm start`，其服务端部署方法见下方上游说明。

复现 Pages 子路径的生产版本：

```sh
npm run build:atlas
python3 ../scripts/preview.py
```

在本机浏览器访问 [生产预览](http://127.0.0.1:4173/TravelAtlas/)。在同一可信 Wi-Fi 上用手机访问时，可用 `python3 ../scripts/preview.py --bind 0.0.0.0` 启动，将地址中的 127.0.0.1 替换为电脑的局域网 IP。静态产物目录是 `src/dist/atlas/browser/`。

## 发布到 GitHub Pages

仓库 Settings → Pages → Build and deployment 选择 **GitHub Actions**。待代码进入你希望发布的分支，在 Actions → **TravelAtlas Pages** → **Run workflow** 选择该分支。工作流安装锁定依赖、校验数据、构建、执行浏览器测试，然后部署静态产物。推送到 main 时自动发布，也保留手动触发入口，取代该 fork 原先发布 Docusaurus 的 Pages 任务。页面内选择状态保存在内存中，刷新当前发布目录可返回城市全览。线上地址以部署任务输出为准。

## 数据与开发

公开数据位于 `data/<cityId>/`。先在 sources.json 登记资料，再给地点或区域添加稳定 ID、坐标、来源、核实日期和原创攻略。补充照片需要有可再分发的许可和署名。运行 `npm run validate:data` 校验，再打开地图核对位置。私人住宿和个人记录不得放进公开数据。[数据规范](docs/DATA-SPEC.md) · [测试与手机验收](docs/TESTING.md) · [开发约束](AGENTS.md)

## 许可

程序保留 TRIP 的 MIT 许可与 Kovacs 版权声明。生产包包含原始 license.txt 和 Angular 导出的依赖许可证。行政区、OSM 地理数据、攻略汇编和照片分别随附来源与授权；每张改编照片沿用其原许可。“指南信息”中可以查看在线署名。[程序许可](license.txt) · [地图与数据许可](docs/MAP-DATA.md) · [摄影署名](data/seoul/photos/credits.json)

<details>
<summary>上游 TRIP 自托管项目说明</summary>

<p align="center"><img width="120" src="./src/public/favicon.png"></p>
<h2 align="center">TRIP</h2>

<div align="center">

[![Support](https://img.shields.io/badge/Support-30363D?style=for-the-badge&logo=GitHub-Sponsors)](https://ko-fi.com/itskovacs)
![Status](https://img.shields.io/badge/status-active-success?style=for-the-badge)
[![GitHub Issues](https://img.shields.io/github/issues/itskovacs/trip?style=for-the-badge&color=ededed)](https://github.com/itskovacs/trip/issues)
![Pulls](https://img.shields.io/badge/pulls-350k+-2596be?style=for-the-badge)

</div>

<div align="center">

![TRIP Planning](./.github/screenshot.jpg)

</div>

## 📦 About <a name = "about"></a>

TRIP (*Tourism and Recreational Interest Points*) is a self-hostable **minimalist Map tracker** and **Trip planner** to visualize your points of interest (POI) and organize your next adventure details.

**Core Features:**
- Map and manage POIs on interactive maps
- Plan multi-day trips with detailed itineraries
- Collaborate and share with travel companions

No telemetry. No tracking. No ads. Free, forever. [☕ Donations](https://ko-fi.com/itskovacs) help keep it that way.

See the [📸 demo](#demo) to explore TRIP in action.

<br>

## 🌱 Getting Started <a name = "getting_started"></a>

If you need help, feel free to open a [discussion](https://github.com/itskovacs/trip/discussions).

Deployment is designed to be simple using Docker.

### Option 1: Docker Compose (Recommended)

Use the `docker-compose.yml` file provided in this repository. No changes are required, though you may customize it to suit your needs.

Run the container:

```bash
docker-compose up -d
```

### Option 2: Docker Run

```bash
# Ensure you have the latest image
docker pull ghcr.io/itskovacs/trip:1

# Run the container
docker run -d -p 8080:8000 -v ./storage:/app/storage ghcr.io/itskovacs/trip:1
```

### Configuration

Refer to the [configuration documentation](https://itskovacs.github.io/trip/docs/getting-started/configuration) to set up OIDC authentication and other settings.

> [!TIP]
> See [Documentation](https://itskovacs.github.io/trip/docs/intro) to learn more.

<br>

## 📸 Demo <a name = "demo"></a>

A demo is available at [itskovacs-trip.netlify.app](https://itskovacs-trip.netlify.app/).

<div align="center">

|         |         |
|:-------:|:-------:|
| ![](./.github/sc_map.jpg) | ![](./.github/sc_map_filters_list.jpg) |
| ![](./.github/sc_trip.jpg) | ![](./.github/sc_trips.jpg) |

</div>

<br>

<div align="center">

Made with ❤️ in BZH  

<a href='https://ko-fi.com/itskovacs' target='_blank'><img height='36' style='border:0px;height:36px;' src='https://storage.ko-fi.com/cdn/kofi1.png' border='0' alt='Buy Me a Coffee at ko-fi.com' /></a>  
</div>

</details>
