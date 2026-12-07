<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/logo-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/readme/logo-light.svg" />
  <img src="docs/readme/logo-light.svg" alt="TravelAtlas" height="84" />
</picture>

### Plan less. Explore more.

专为随性慢逛旅行者打造的**纯静态交互式城市探索地图**——打开即用、零服务器、零追踪。<br />
首站聚焦 **2026.12.21 – 2027.01.09 首尔 19 天深度慢逛**：收录 **6 大画风商圈 · 142 处门牌级核验点位 · 23 项冬季限时活动**，让你每天醒来按心情与天气一眼定调。

<br />

<a href="https://tiansuanyu.github.io/TravelAtlas/"><img alt="Live Atlas" src="https://img.shields.io/badge/Live_Atlas-打开首尔指南-0F172A?style=for-the-badge" /></a>
&nbsp;
<a href="#截图一览"><img alt="Seoul Catalog" src="https://img.shields.io/badge/Seoul-6_商圈_·_142_点位-0284C7?style=for-the-badge" /></a>
&nbsp;
<a href="docs/MAP-DATA.md"><img alt="Vector Map" src="https://img.shields.io/badge/Basemap-OpenFreeMap_Vector-475569?style=for-the-badge" /></a>
&nbsp;
<a href="license.txt"><img alt="License" src="https://img.shields.io/badge/License-MIT-64748B?style=for-the-badge" /></a>

</div>

---

<div align="center">

<a href="https://tiansuanyu.github.io/TravelAtlas/">
  <img src="docs/readme/hero-overview.webp" alt="TravelAtlas 首尔城市全览 — 6 大探索商圈与悬浮毛玻璃指南面板" width="100%" />
</a>

<sub>桌面端「城市全览」：25 个首尔行政区柔和分色、6 大核心商圈光晕气泡与 Apple Maps 风格悬浮毛玻璃面板</sub>

</div>

<br />

## 截图一览

<table>
<tr>
<td width="50%" valign="top">
  <img src="docs/readme/street-seongsu.webp" alt="圣水洞街区探索 — OpenFreeMap Monocle 矢量底图与炭灰毛玻璃聚合球" width="100%" />
  <p align="center"><sub><b>圣水洞街区探索</b> · 定制 OpenFreeMap Monocle 渐进矢量底图、炭灰毛玻璃聚合与莫兰迪品类图钉</sub></p>
</td>
<td width="50%" valign="top">
  <img src="docs/readme/place-detail.webp" alt="单店详情 — P 人实用短评、地铁出口、营业时间与 Kakao/Naver 地图直达" width="100%" />
  <p align="center"><sub><b>单店详情卡片</b> · P 人必买/退税/避坑短评、地铁口与营业时间、一键复制韩文地址与双地图直达</sub></p>
</td>
</tr>
<tr>
<td colspan="2" align="center">
  <img src="docs/readme/mobile-showcase.webp" alt="手机端适配 — 城市全览与圣水洞底部三段抽屉" width="92%" />
  <p align="center"><sub><b>手机优先体验（390 × 844）</b> · 零悬停依赖、可收起/半开/全开底部抽屉、安全区适配与弱网列表降级</sub></p>
</td>
</tr>
</table>

<br />

## 核心特性

<table>
<tr>
<td width="50%" valign="top">

#### 🗺️ 统一画风的渐进矢量地图

- **全层级视觉统一**：全览采用离线优先的本地 GeoJSON 极简底图，放大进入区域与街区后无缝懒加载 **OpenFreeMap + MapLibre GL** 定制 Monocle 矢量样式，色板与详略平滑衔接
- **零杂讯街区视图**：彻底剥离公寓小区名、医院/教堂标与公交编号堆叠，只保留清爽浅灰建筑轮廓、主街路名与水系绿地，让 142 个探店图钉一目了然
- **莫兰迪线性图标体系**：咖啡、潮牌、买手店、香氛、美术馆与美食各有独立线性 SVG 图标，高饱和朱红色仅留给冬季快闪与限时活动
- **地图与列表实时联动**：支持视口联动筛选、当前可能营业过滤、关键词中韩英检索以及弱网自动切回「攻略列表」

</td>
<td width="50%" valign="top">

#### 🛍️ 19 天首尔深度慢逛策展

- **6 大画风商圈**：明洞·光化门·西村、圣水洞、弘大·延南洞、汉南洞·梨泰院、狎鸥亭·新沙·汝矣岛、高丽大·安岩·东大门，每区顶部自带「3 秒 P 人画风速览」
- **142 处门牌级核验点位**：覆盖韩系设计师潮牌/包袋/买手店、本土小众香氛、银饰与平替墨镜、7 大冬季避寒美术馆与精选咖啡烘焙；均经 Kakao Local REST API 复核门牌坐标与直达 ID
- **23 项冬季限时活动**：严格按 `Asia/Seoul` 时区核验 2026-12-21 至 2027-01-09 窗口内的美术馆特展、圣诞市集与 K-pop 快闪（含例外公休日与待核实标注）
- **实用逛街短评**：每家主力旗舰店写清「招牌必买 + 价位与退税 + 实探避坑」，遵循一牌一主力店防刷屏原则

</td>
</tr>
<tr>
<td width="50%" valign="top">

#### 🔒 纯静态架构与本机隐私保护

- **零账号、零后端、零追踪**：所有公开地理与攻略数据以静态 JSON / GeoJSON / Markdown 托管于 GitHub Pages，不依赖任何运行时 API 服务器
- **私人记录仅留本机**：想去 / 去过 / 收藏标记、个人笔记与韩元实际花费全部保存在浏览器本地存储，并支持随时导出/导入 JSON 备份
- **自动化防泄露门禁**：每次构建运行 `check:dist` 与数据校验，严格禁止私人住宿、备份文件或 API 密钥进入公开数据与构建产物

</td>
<td width="50%" valign="top">

#### ⚡ 手机出行优化与工程质量

- **单手友好交互**：手机端配备三段高度底部抽屉、连接式分段筛选条，一键复制标准韩文道路名地址，直接唤起 **Kakao Map**、**Naver Map** 与路线导航
- **可核查的数据溯源**：`sources.json` 登记 153 条公开核实来源，详情页清晰展示核实级别、核实日期与原链接，未知营业时间如实标注 `unknown`
- **完整自动化验收**：涵盖 Schema 与隐私单测（`test:data`）、过滤/时区/存储逻辑测试（`test:logic`）及拦截外网瓦片的 Playwright 桌面/Android 端到端测试

</td>
</tr>
</table>

<br />

## 本地运行与预览

需要 **Node.js 22.12+** 与 `npm`。从仓库根目录进入 `src/`：

```sh
cd src
npm ci
npm run start:atlas
```

本地复现 GitHub Pages 子路径（`/TravelAtlas/`）生产构建：

```sh
cd src
npm run build:atlas
python3 ../scripts/preview.py
```

在浏览器打开 `http://127.0.0.1:4173/TravelAtlas/`。同一局域网下用手机真机预览时，可使用 `python3 ../scripts/preview.py --bind 0.0.0.0` 并将地址换为电脑局域网 IP。

> 原上游自托管 TRIP 入口保持完整保留，可通过 `npm start` 启动；服务端部署详见文末折叠的「上游 TRIP 自托管项目说明」。

---

## 数据校验、测试与发布

在 `src/` 目录执行完整质量检查：

```sh
npm run validate:data      # 校验城市、区域多边形、142 点位、23 活动与 153 来源
npm run test:data          # 数据 Schema 与隐私防泄露单元测试
npm run test:logic         # 筛选、时区窗口、外链与本地存储逻辑测试
npm run typecheck:atlas    # Angular / TypeScript 严格类型检查
npm run format:check:atlas # Prettier 代码格式检查
npm run build:atlas        # 校验数据 + 生产构建 + check:dist 产物扫描
npm run test:atlas         # Playwright 端到端测试（自动拦截在线瓦片请求）
```

### 发布到 GitHub Pages

在仓库 **Settings → Pages → Build and deployment** 中选择 **GitHub Actions**。每次推送至 `main` 分支都会自动触发 **TravelAtlas Pages** 工作流，依次执行依赖安装、数据校验、生产构建与浏览器测试后发布至 Pages（亦支持在 Actions 页面手动触发）。

### 数据与文档导航

| 文档 | 说明 |
| --- | --- |
| [架构说明](docs/ARCHITECTURE.md) | 静态入口、懒加载矢量底图与 TRIP 共享模块结构 |
| [数据规范](docs/DATA-SPEC.md) | `data/<cityId>/` 目录格式、ID 约定、来源登记与校验规则 |
| [路线图](docs/ROADMAP.md) | 阶段目标与后续演进计划 |
| [测试与手机验收](docs/TESTING.md) | 自动化测试矩阵与移动端实机验收清单 |
| [上游审计](docs/UPSTREAM_AUDIT.md) | 上游 TRIP 模块复用边界与保留声明 |
| [开发约束](AGENTS.md) | 隐私边界、数据核实标准与发布守则 |

---

## 许可与署名

程序代码保留上游 TRIP 的 **MIT 许可**与 Kovacs 版权声明，生产构建产物附带原始 [license.txt](license.txt) 与 Angular 导出的第三方依赖许可。地图底图基于 OpenFreeMap / OpenStreetMap 开放数据，行政区轮廓、区域摄影与公开攻略来源分别保留原许可与署名，可在应用右上角「指南信息」弹窗中随时查阅。

[程序许可](license.txt) · [地图与数据许可](docs/MAP-DATA.md) · [摄影署名](data/seoul/photos/credits.json)

---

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
