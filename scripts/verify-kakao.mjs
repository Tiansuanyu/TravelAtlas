// Batch-verify Seoul place coordinates, official road addresses, and Kakao Place IDs
// via Kakao Local REST API. Reads KAKAO_REST_API_KEY from repo-root .env (never logs it).
// Usage:
//   node scripts/verify-kakao.mjs [--report /path/to/report.json]   (dry-run audit)
//   node scripts/verify-kakao.mjs --apply [--report /path/to/report.json]

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PLACES_PATH = path.join(ROOT, "data/seoul/places.json");
const SOURCES_PATH = path.join(ROOT, "data/seoul/sources.json");
const ENV_PATH = path.join(ROOT, ".env");

const SEOUL_BOUNDS = {
  minLng: 126.76,
  maxLng: 127.18,
  minLat: 37.41,
  maxLat: 37.7,
};

// Pure street/corridor/district POIs whose coordinates represent an area rather than one shop.
const SKIP_AREA_IDS = new Set([
  "hongdae-busking-street",
  "bukchon-hanok-village",
  "k-star-road-cheongdam",
  "sinsa-garosugil",
  "anam-chamsari-street",
  "yeonnam-forest-path",
]);

// Baseline landmark coordinates deliberately pinned to an official gate/entrance.
const PRESERVE_COORDS_IDS = new Set(["gyeongbokgung", "seoul-forest"]);
const PRESERVE_LINK_IDS = new Set(["gyeongbokgung"]);

const NOISE_POI_RE =
  /주차장|전기차|충전소|화장실|ATM|정류장|출입구|엘리베이터|교차로|지하철|환승/;

const STREET_NOTE_MARKERS = [
  "街巷参考点",
  "街口参考点",
  "街道参考点",
  "街区中心",
];

const REGION_HINTS = {
  seongsu: "성수",
  hongdae: "홍대",
  hannam: "한남",
  jongno: "종로",
  gangnam: "강남",
  anam: "안암",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadApiKey() {
  if (process.env.KAKAO_REST_API_KEY)
    return process.env.KAKAO_REST_API_KEY.trim();
  const raw = await readFile(ENV_PATH, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (key === "KAKAO_REST_API_KEY") {
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (val) return val;
    }
  }
  throw new Error("KAKAO_REST_API_KEY not found in .env or environment.");
}

function haversineMeters([lng1, lat1], [lng2, lat2]) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(a)));
}

function normalizeText(s) {
  return (s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\(.*?\)|（.*?）/g, " ")
    .replace(/[^a-z0-9가-힣\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractRoadKey(addr) {
  if (!addr) return null;
  const m = /([가-힣0-9]+(?:로|길)(?:\d+[가-힣]*길)?)\s+(\d+(?:-\d+)?)/.exec(
    addr,
  );
  return m ? `${m[1]} ${m[2]}` : null;
}

function extractAreaHint(place) {
  const addr = place.addressKo || "";
  const gu = /([가-힣]+구)/.exec(addr)?.[1] || "";
  if (addr.includes("명동")) return "명동";
  if (addr.includes("을지로")) return "을지로";
  if (addr.includes("여의")) return "여의도";
  if (addr.includes("압구정") || addr.includes("도산")) return "도산";
  if (addr.includes("청담")) return "청담";
  if (addr.includes("신사")) return "신사";
  if (addr.includes("연남")) return "연남";
  if (
    addr.includes("합정") ||
    addr.includes("독막로") ||
    addr.includes("양화로")
  )
    return "합정";
  if (addr.includes("한남") || addr.includes("이태원")) return "한남";
  if (
    addr.includes("안암") ||
    addr.includes("고려대") ||
    addr.includes("개운사")
  )
    return "안암";
  if (addr.includes("종암")) return "종암";
  if (
    addr.includes("성수") ||
    addr.includes("연무장") ||
    addr.includes("서울숲")
  )
    return "성수";
  if (gu) return gu;
  return REGION_HINTS[place.regionId] || "서울";
}

function shortenKoreanName(nameKo) {
  return nameKo
    .split("·")[0]
    .replace(/\(.*?\)|（.*?）/g, " ")
    .replace(
      /\s*(플래그십\s*스토어|플래그쉽\s*스토어|플래그십스토어|하우스바이|아틀리에|스토어|스페이스|챕터|본점|직영점|도산점|압구정본점|한남점|성수점|홍대점|연남점|명동점|합정점)\s*/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

function nameSimilarity(place, candidateName) {
  const cand = normalizeText(candidateName);
  const candCompact = cand.replace(/\s+/g, "");
  if (!candCompact) return 0;

  const refs = [place.nameKo, shortenKoreanName(place.nameKo), place.nameEn]
    .filter(Boolean)
    .map(normalizeText);
  let best = 0;
  for (const ref of refs) {
    const refCompact = ref.replace(/\s+/g, "");
    if (!refCompact) continue;
    if (candCompact === refCompact) return 1;
    if (candCompact.includes(refCompact) || refCompact.includes(candCompact)) {
      const ratio =
        Math.min(candCompact.length, refCompact.length) /
        Math.max(candCompact.length, refCompact.length);
      best = Math.max(best, 0.72 + 0.25 * ratio);
    }
    const refTokens = ref.split(" ").filter((t) => t.length >= 2);
    const candTokens = cand.split(" ").filter((t) => t.length >= 2);
    if (refTokens.length && candTokens.length) {
      let hits = 0;
      for (const rt of refTokens) {
        if (candTokens.some((ct) => ct.includes(rt) || rt.includes(ct))) hits++;
      }
      best = Math.max(best, hits / refTokens.length);
    }
  }
  return Number(best.toFixed(3));
}

async function kakaoGet(endpoint, params, apiKey) {
  const url = new URL(`https://dapi.kakao.com/v2/local/search/${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "")
      url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, {
    headers: { Authorization: `KakaoAK ${apiKey}` },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `Kakao ${endpoint} HTTP ${res.status}: ${body.slice(0, 160)}`,
    );
  }
  return res.json();
}

function isNoiseDoc(doc) {
  return (
    NOISE_POI_RE.test(doc.place_name || "") ||
    NOISE_POI_RE.test(doc.category_name || "")
  );
}

function scoreCandidate(place, doc) {
  const lng = Number(doc.x);
  const lat = Number(doc.y);
  const dist = haversineMeters(place.coordinates, [lng, lat]);
  const sim = nameSimilarity(place, doc.place_name);
  const targetRoad = extractRoadKey(place.addressKo);
  const candRoad = extractRoadKey(doc.road_address_name);
  const exactRoad = Boolean(targetRoad && candRoad && targetRoad === candRoad);
  const sameStreet = Boolean(
    targetRoad &&
    candRoad &&
    targetRoad.split(" ")[0] === candRoad.split(" ")[0],
  );

  let score = sim * 60;
  if (exactRoad) score += 60;
  else if (sameStreet) score += 18;
  if (dist <= 60) score += 22;
  else if (dist <= 200) score += 14;
  else if (dist <= 500) score += 6;
  else score -= Math.min(45, Math.floor((dist - 500) / 100) * 5);

  return {
    doc,
    coords: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
    dist,
    sim,
    exactRoad,
    sameStreet,
    score: Number(score.toFixed(1)),
  };
}

function inSeoul([lng, lat]) {
  return (
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= SEOUL_BOUNDS.minLng &&
    lng <= SEOUL_BOUNDS.maxLng &&
    lat >= SEOUL_BOUNDS.minLat &&
    lat <= SEOUL_BOUNDS.maxLat
  );
}

function isStreetLevel(place) {
  const note = place.coordinateNote || "";
  return STREET_NOTE_MARKERS.some((m) => note.includes(m));
}

function buildQueries(place) {
  const areaHint = extractAreaHint(place);
  const full = place.nameKo
    .split("·")[0]
    .replace(/\(.*?\)|（.*?）/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const short = shortenKoreanName(place.nameKo);
  const firstWord = short.split(" ")[0];
  const list = [
    full.includes(areaHint) ? full : `${areaHint} ${full}`,
    short.includes(areaHint) ? short : `${areaHint} ${short}`,
    short,
    firstWord && firstWord.length >= 2 && firstWord !== short
      ? `${areaHint} ${firstWord}`
      : "",
  ];
  return [...new Set(list.filter((q) => q.length >= 2))];
}

async function verifyPlace(place, apiKey) {
  const streetLevel = isStreetLevel(place);
  if (
    SKIP_AREA_IDS.has(place.id) ||
    place.categories.includes("district") ||
    place.addressKo.includes("일대")
  ) {
    return {
      id: place.id,
      name: place.name,
      nameKo: place.nameKo,
      regionId: place.regionId,
      streetLevel,
      status: "SKIP_AREA",
      reason: "Pure district / street / plaza area POI",
      origCoords: place.coordinates,
    };
  }

  const [origLng, origLat] = place.coordinates;
  const queries = buildQueries(place);
  const seenIds = new Set();
  const scored = [];

  for (const q of queries) {
    const data = await kakaoGet(
      "keyword.json",
      {
        query: q,
        x: origLng,
        y: origLat,
        radius: 2500,
        size: 8,
      },
      apiKey,
    );
    await sleep(90);
    for (const doc of data.documents || []) {
      if (seenIds.has(doc.id) || isNoiseDoc(doc)) continue;
      seenIds.add(doc.id);
      const item = scoreCandidate(place, doc);
      if (inSeoul(item.coords)) scored.push(item);
    }
    if (scored.some((c) => c.exactRoad && c.sim >= 0.45 && c.dist <= 500))
      break;
  }

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0] || null;

  // Detect strong named match that is > 500m away (possible relocation or different branch) -> MANUAL_REVIEW.
  const strongFarMatch = scored.find(
    (c) => c.dist > 500 && c.sim >= 0.65 && !c.exactRoad,
  );

  // Confident keyword match within 500m (avoid overwriting 본점 with 분점/신관 on another street).
  const wrongBranch =
    best &&
    !best.exactRoad &&
    place.nameKo.includes("본점") &&
    /분점|신관/.test(best.doc.place_name);
  const confidentKeyword =
    best &&
    !wrongBranch &&
    best.dist <= 500 &&
    ((best.exactRoad && best.sim >= 0.25) ||
      (best.sameStreet && best.sim >= 0.45) ||
      (best.sim >= 0.72 && !best.doc.place_name.includes("신관")));

  if (confidentKeyword) {
    return {
      id: place.id,
      name: place.name,
      nameKo: place.nameKo,
      regionId: place.regionId,
      streetLevel,
      status: "MATCH_KEYWORD",
      origCoords: place.coordinates,
      kakaoCoords: best.coords,
      distanceMeters: best.dist,
      sim: best.sim,
      exactRoad: best.exactRoad,
      sameStreet: best.sameStreet,
      kakaoPlaceId: best.doc.id,
      kakaoPlaceName: best.doc.place_name,
      kakaoPlaceUrl: best.doc.place_url,
      kakaoRoadAddress: best.doc.road_address_name || best.doc.address_name,
      origAddressKo: place.addressKo,
    };
  }

  // If Kakao found the exact named business > 500m away and nothing matches locally, flag MANUAL_REVIEW!
  if (strongFarMatch) {
    return {
      id: place.id,
      name: place.name,
      nameKo: place.nameKo,
      regionId: place.regionId,
      streetLevel,
      status: "MANUAL_REVIEW",
      reason: `Strong named Kakao match "${strongFarMatch.doc.place_name}" is ${strongFarMatch.dist}m away (>500m; possible relocation or branch mismatch)`,
      origCoords: place.coordinates,
      origAddressKo: place.addressKo,
      kakaoCoords: strongFarMatch.coords,
      distanceMeters: strongFarMatch.dist,
      kakaoPlaceId: strongFarMatch.doc.id,
      kakaoPlaceName: strongFarMatch.doc.place_name,
      kakaoRoadAddress:
        strongFarMatch.doc.road_address_name || strongFarMatch.doc.address_name,
    };
  }

  // Fallback: Address search using clean road address.
  const cleanAddr = place.addressKo
    .replace(/\s+\d*층.*$/, "")
    .replace(/\s+B\d+.*$/i, "")
    .replace(/\s*\(.*?\)/g, "")
    .trim();
  const addrData = await kakaoGet(
    "address.json",
    { query: cleanAddr, size: 3 },
    apiKey,
  );
  await sleep(90);
  const addrDoc =
    (addrData.documents || []).find(
      (d) => d.road_address && inSeoul([Number(d.x), Number(d.y)]),
    ) ||
    (addrData.documents || []).find((d) => inSeoul([Number(d.x), Number(d.y)]));

  if (addrDoc) {
    const coords = [
      Number(Number(addrDoc.x).toFixed(6)),
      Number(Number(addrDoc.y).toFixed(6)),
    ];
    const dist = haversineMeters(place.coordinates, coords);
    if (dist <= 500) {
      // Check if there was a nearby exact-building candidate with slightly different Korean spelling (e.g. 내로우패스 vs 네로우패스).
      const exactBuildingCand = scored.find(
        (c) => c.exactRoad && c.dist <= 100,
      );
      return {
        id: place.id,
        name: place.name,
        nameKo: place.nameKo,
        regionId: place.regionId,
        streetLevel,
        status: exactBuildingCand ? "MATCH_KEYWORD" : "MATCH_ADDRESS",
        origCoords: place.coordinates,
        kakaoCoords: exactBuildingCand ? exactBuildingCand.coords : coords,
        distanceMeters: exactBuildingCand ? exactBuildingCand.dist : dist,
        kakaoPlaceId: exactBuildingCand ? exactBuildingCand.doc.id : undefined,
        kakaoPlaceName: exactBuildingCand
          ? exactBuildingCand.doc.place_name
          : undefined,
        kakaoRoadAddress: exactBuildingCand
          ? exactBuildingCand.doc.road_address_name ||
            exactBuildingCand.doc.address_name
          : addrDoc.road_address?.address_name || addrDoc.address_name,
        origAddressKo: place.addressKo,
        bestKeywordRejected:
          !exactBuildingCand && best
            ? {
                placeName: best.doc.place_name,
                roadAddress: best.doc.road_address_name,
                dist: best.dist,
                sim: best.sim,
                kakaoPlaceId: best.doc.id,
              }
            : null,
      };
    }
    return {
      id: place.id,
      name: place.name,
      nameKo: place.nameKo,
      regionId: place.regionId,
      streetLevel,
      status: "MANUAL_REVIEW",
      reason: `Address fallback distance ${dist}m > 500m`,
      origCoords: place.coordinates,
      kakaoCoords: coords,
      distanceMeters: dist,
      kakaoRoadAddress:
        addrDoc.road_address?.address_name || addrDoc.address_name,
      origAddressKo: place.addressKo,
    };
  }

  return {
    id: place.id,
    name: place.name,
    nameKo: place.nameKo,
    regionId: place.regionId,
    streetLevel,
    status: best ? "MANUAL_REVIEW" : "UNMATCHED",
    reason: best
      ? `Keyword candidate uncertain (dist=${best.dist}m, sim=${best.sim}, exactRoad=${best.exactRoad})`
      : "No keyword or address result",
    origCoords: place.coordinates,
    origAddressKo: place.addressKo,
    bestKeywordCandidate: best
      ? {
          placeName: best.doc.place_name,
          roadAddress: best.doc.road_address_name,
          coords: best.coords,
          dist: best.dist,
          sim: best.sim,
          kakaoPlaceId: best.doc.id,
        }
      : null,
  };
}

function normalizeSeoulAddress(addr) {
  if (!addr) return addr;
  return addr.replace(/^서울\s+/, "서울특별시 ");
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const reportIdx = args.indexOf("--report");
  const reportPath = reportIdx !== -1 ? args[reportIdx + 1] : null;

  const apiKey = await loadApiKey();
  const places = JSON.parse(await readFile(PLACES_PATH, "utf8"));

  const results = [];
  for (const place of places) {
    const res = await verifyPlace(place, apiKey);
    results.push(res);
  }

  const summary = {
    total: results.length,
    skipArea: results.filter((r) => r.status === "SKIP_AREA").length,
    matchKeyword: results.filter((r) => r.status === "MATCH_KEYWORD").length,
    matchAddress: results.filter((r) => r.status === "MATCH_ADDRESS").length,
    manualReview: results.filter((r) => r.status === "MANUAL_REVIEW").length,
    unmatched: results.filter((r) => r.status === "UNMATCHED").length,
    streetLevelTotal: results.filter((r) => r.streetLevel).length,
    streetLevelMatched: results.filter(
      (r) =>
        r.streetLevel &&
        (r.status === "MATCH_KEYWORD" || r.status === "MATCH_ADDRESS"),
    ).length,
  };

  if (reportPath) {
    await writeFile(
      reportPath,
      JSON.stringify({ summary, results }, null, 2) + "\n",
      "utf8",
    );
  }

  console.log("Kakao Local API verification summary:", JSON.stringify(summary));

  if (apply) {
    const sources = JSON.parse(await readFile(SOURCES_PATH, "utf8"));
    const kakaoSourceId = "kakao-local-api-2026";
    if (!sources.some((s) => s.id === kakaoSourceId)) {
      sources.push({
        id: kakaoSourceId,
        title: "Kakao Local REST API · 首尔官方门牌坐标与场所 ID 核验",
        url: "https://map.kakao.com/",
        platform: "Kakao Map / Local API",
        retrievedAt: "2026-12-07",
        supports: ["门牌级坐标", "韩国官方道路名地址", "Kakao Map 场所直达 ID"],
      });
      await writeFile(
        SOURCES_PATH,
        JSON.stringify(sources, null, 2) + "\n",
        "utf8",
      );
    }

    const byId = new Map(results.map((r) => [r.id, r]));
    let coordsUpdated = 0;
    let streetUpgraded = 0;
    let idsAdded = 0;
    let addrUpdated = 0;

    for (const place of places) {
      const r = byId.get(place.id);
      if (!r || (r.status !== "MATCH_KEYWORD" && r.status !== "MATCH_ADDRESS"))
        continue;

      let touched = false;
      const preserveCoords = PRESERVE_COORDS_IDS.has(place.id);
      const shouldUpdateCoords =
        !preserveCoords &&
        (r.streetLevel || (r.distanceMeters >= 20 && r.distanceMeters <= 500));
      if (shouldUpdateCoords) {
        place.coordinates = r.kakaoCoords;
        place.coordinateNote =
          r.status === "MATCH_KEYWORD"
            ? `坐标经 Kakao Local API 核验（${r.kakaoPlaceName}，距原参考点 ${r.distanceMeters} 米）。`
            : `坐标经 Kakao Local API 道路名地址门牌核验（距原参考点 ${r.distanceMeters} 米）。`;
        coordsUpdated++;
        if (r.streetLevel) streetUpgraded++;
        touched = true;
      }

      if (
        !PRESERVE_LINK_IDS.has(place.id) &&
        r.status === "MATCH_KEYWORD" &&
        r.kakaoPlaceId &&
        /^\d+$/.test(r.kakaoPlaceId)
      ) {
        if (!place.kakaoPlaceId) idsAdded++;
        place.kakaoPlaceId = r.kakaoPlaceId;
        touched = true;
      }

      if (r.kakaoRoadAddress && !preserveCoords) {
        const official = normalizeSeoulAddress(r.kakaoRoadAddress);
        const isRoadAddr = /[가-힣0-9]+(?:로|길)/.test(official);
        if (
          isRoadAddr &&
          official !== place.addressKo &&
          !place.addressKo.includes("층")
        ) {
          place.addressKo = official;
          addrUpdated++;
          touched = true;
        }
      }

      if (touched && !place.sourceIds.includes(kakaoSourceId)) {
        place.sourceIds.push(kakaoSourceId);
      }
      if (touched) {
        if (place.verification === "community_reported") {
          place.verification = "cross_checked";
        }
        place.verifiedAt = "2026-12-07";
      }
    }

    await writeFile(
      PLACES_PATH,
      JSON.stringify(places, null, 2) + "\n",
      "utf8",
    );
    console.log(
      `Applied updates: coordsUpdated=${coordsUpdated} (streetUpgraded=${streetUpgraded}), kakaoPlaceIdsAdded=${idsAdded}, addrUpdated=${addrUpdated}`,
    );
  }
}

await main();
