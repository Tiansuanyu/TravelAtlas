<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/logo-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/readme/logo-light.svg" />
  <img src="docs/readme/logo-light.svg" alt="TravelAtlas" height="72" />
</picture>

### Plan less. Explore more.

一份为 **P 人体质**准备的城市漫游地图。<br />
不用提前排死每天几点去哪——睡醒打开地图，看看今天想去哪种画风的街区、避寒看展还是顺路逛店，走到哪逛到哪。无需登录，手机打开即用。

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

## 你会用到什么

<table>
<tr>
<td width="50%" valign="top">

#### 🧭 按心情选区，不用排表

- **一眼定调的画风商圈**：把城市拆成 6 个不同气质的漫游片区（西村与明洞、圣水洞、弘大延南、汉南洞、新沙与汝矣岛、安岩与东大门），每个区开头自带「3 秒画风速览」，醒来看天气和心情直接出发
- **全览到街区一眼看清**：缩小时看全城分区与商圈分布，放大直接看到街道轮廓和扎堆好店；没有密密麻麻的无关地标，满屏都是真正值得去的地方
- **按此刻状态随手筛**：支持「仅看当前视野」「当前可能营业」与品类筛选，人在哪条街就逛哪条街，不用走回头路

</td>
<td width="50%" valign="top">

#### 🛍️ 精简不踩雷的探店与看展

- **一牌一主力店**：精选潮牌服饰、设计师包袋、小众香氛、银饰墨镜、咖啡烘焙与 7 座室内美术馆，同一品牌只留最好逛的主力旗舰，保持地图清爽不刷屏
- **直给 P 人短评**：每家店用两三句话讲清「必买什么、大概什么档位、能不能现场退税、要不要爬坡或排队」，不写废话
- **当季限时活动**：按出行窗口收录美术馆冬季特展、圣诞市集与 K-pop 限时快闪，标注展期、公休日与预约方式，不错过也不白跑

</td>
</tr>
<tr>
<td width="50%" valign="top">

#### 📱 走路时也能单手顺手用

- **跟手抽屉面板**：手机底部面板支持自由上下拖拽，停在任意高度都顺手；地铁里弱网时可直接切到「攻略列表」继续翻看
- **无缝衔接当地地图**：一键复制标准韩文道路名地址，或直接唤起 Kakao Map、Naver Map 与路线导航，出地铁口就能跟着走
- **轻松分享给同行伙伴**：任意区域或单个地点都可一键复制直达链接，发微信点开直接落到同一家店

</td>
<td width="50%" valign="top">

#### 🔒 自己的清单，只留给自己

- **零账号、零广告、零追踪**：打开网页就能用，不收集任何个人行程数据
- **私密打卡与记账**：随手标记「想去」「去过」「收藏」，记录排队体感、买到的好物和实际花费，全部只保存在你的本机浏览器里
- **随时备份迁移**：换手机或清缓存前，在「指南信息」里一键导出备份文件，随时恢复

</td>
</tr>
</table>

<br />

## 界面预览

<table>
<tr>
<td width="50%" valign="top">
  <img src="docs/readme/street-seongsu.webp" alt="圣水洞街区探索" width="100%" />
  <p align="center"><sub><b>街区探索</b> · 干净的街区底图，按品类区分图标，限时快闪单独高亮</sub></p>
</td>
<td width="50%" valign="top">
  <img src="docs/readme/place-detail.webp" alt="单店详情" width="100%" />
  <p align="center"><sub><b>地点详情</b> · 实用短评、地铁口、营业时间、私人笔记与双地图直达</sub></p>
</td>
</tr>
<tr>
<td colspan="2" align="center">
  <img src="docs/readme/mobile-showcase.webp" alt="手机端体验" width="90%" />
  <p align="center"><sub><b>手机端</b> · 自由上下拉动面板，单手筛选与导航</sub></p>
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

访问 `http://127.0.0.1:4173/TravelAtlas/`。开发说明与数据维护详见 [数据规范](docs/DATA-SPEC.md)、[架构说明](docs/ARCHITECTURE.md) 与 [路线图](docs/ROADMAP.md)。

## 许可

保留上游 TRIP 的 [MIT 许可](license.txt) 与版权声明；地图数据与区域摄影署名见 [地图与数据许可](docs/MAP-DATA.md) 及应用内「指南信息」。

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
