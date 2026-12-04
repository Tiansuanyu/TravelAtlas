import type { AtlasPlace } from '../catalog';

export function naverLink(p: AtlasPlace): string {
  if (p.naverPlaceId) return `https://map.naver.com/p/entry/place/${p.naverPlaceId}`;
  return `https://map.naver.com/p/search/${encodeURIComponent(p.nameKo)}`;
}

function kakaoLocation(p: AtlasPlace): string {
  const [lng, lat] = p.coordinates;
  return `${encodeURIComponent(p.nameKo)},${lat},${lng}`;
}

export function kakaoLink(p: AtlasPlace): string {
  if (p.kakaoPlaceId) return `https://place.map.kakao.com/${p.kakaoPlaceId}`;
  return `https://map.kakao.com/link/map/${kakaoLocation(p)}`;
}

export function kakaoRouteLink(p: AtlasPlace): string {
  return `https://map.kakao.com/link/to/${kakaoLocation(p)}`;
}

export function driverCardText(p: AtlasPlace): { title: string; address: string; phrase: string } {
  return { title: p.nameKo, address: p.addressKo, phrase: '여기로 가주세요' };
}
