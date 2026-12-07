<div align="center">

<img src="docs/readme/app-icon.svg" alt="TravelAtlas" width="68" />

<h1>TravelAtlas</h1>

<p><strong>Plan less. Explore more.</strong></p>

<p>适合 P 人体质的静态城市探索地图——不用提前排死日程，按当天心情与所在片区随手逛。无需登录，手机打开即用。</p>

<br />

<a href="https://tiansuanyu.github.io/TravelAtlas/"><img alt="打开首尔指南" src="https://img.shields.io/badge/打开首尔指南-0071E3?style=for-the-badge" /></a>
&nbsp;
<a href="license.txt"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-6B7280?style=for-the-badge" /></a>

</div>

---

<div align="center">

<a href="https://tiansuanyu.github.io/TravelAtlas/">
  <img src="docs/readme/hero-overview.webp" alt="TravelAtlas 城市全览" width="100%" />
</a>

</div>

<br />

## 功能

<table>
<tr>
<td width="50%" valign="top">

#### 🗺️ 地图探索

- **按片区浏览**：将首尔划分为 6 个漫游商圈，附各区简短画风速览
- **逐级缩放**：从城市分区平滑放大到街区路网、建筑轮廓与地点聚合
- **条件筛选**：支持按品类、当前视野、当前可能营业及中韩英关键词检索

</td>
<td width="50%" valign="top">

#### 📍 地点与活动

- **主力店收录**：涵盖服饰、包袋、香氛、配饰、咖啡、美食与美术馆共 142 处，同品牌原则上只保留一家主力店
- **到店参考**：提供地铁出口、营业时间、价位区间与简短逛店备注
- **当季活动**：按出行窗口列出冬季展览、市集与快闪，标注展期与公休日

</td>
</tr>
<tr>
<td width="50%" valign="top">

#### 📱 手机使用

- **自由拖拽面板**：底部抽屉支持随手上下拉动，弱网时可切换列表视图浏览
- **本地地图跳转**：一键复制韩文地址，直接跳转 Kakao Map、Naver Map 与路线导航
- **链接分享**：可复制任意片区或单个地点的直达链接

</td>
<td width="50%" valign="top">

#### 🔒 本机记录

- **免登录**：无账号系统，不上传个人行程数据
- **个人标记**：支持标记想去、去过、收藏，并记录笔记与实际花费，仅存本机浏览器
- **导入导出**：支持通过 JSON 文件备份与恢复个人记录

</td>
</tr>
</table>

<br />

## 界面预览

<table>
<tr>
<td width="50%" valign="top">
  <img src="docs/readme/street-seongsu.webp" alt="圣水洞街区探索" width="100%" />
  <p align="center"><sub><b>街区探索</b> · 分类图标与限时活动高亮</sub></p>
</td>
<td width="50%" valign="top">
  <img src="docs/readme/place-detail.webp" alt="单店详情" width="100%" />
  <p align="center"><sub><b>地点详情</b> · 实用信息、本机笔记与地图导航</sub></p>
</td>
</tr>
<tr>
<td colspan="2" align="center">
  <img src="docs/readme/mobile-showcase.webp" alt="手机端体验" width="90%" />
  <p align="center"><sub><b>手机端</b> · 底部可拖拽抽屉与单手筛选</sub></p>
</td>
</tr>
</table>

<br />

## 本地运行

```sh
cd src
npm ci
npm run start:atlas
```

生产构建与本地预览：

```sh
cd src
npm run build:atlas
python3 ../scripts/preview.py
```

访问 `http://127.0.0.1:4173/TravelAtlas/`。更多文档见 [数据规范](docs/DATA-SPEC.md)、[架构说明](docs/ARCHITECTURE.md) 与 [路线图](docs/ROADMAP.md)。

## 许可

保留上游 TRIP 的 [MIT 许可](license.txt) 与版权声明；地图与摄影署名见 [地图与数据许可](docs/MAP-DATA.md) 及应用内「指南信息」。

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
