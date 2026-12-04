const TM_IMAGE_CDN_HOST_SUFFIX = ".transfermarkt.technology";

export function isTransfermarktImageCdnUrl(src: string): boolean {
  try {
    return new URL(src).hostname.toLowerCase().endsWith(TM_IMAGE_CDN_HOST_SUFFIX);
  } catch {
    return false;
  }
}

export function clubCrestCdnUrl(tmClubId: string): string {
  return `https://img.a.transfermarkt.technology/wappen/head/${tmClubId}.png`;
}

export function leagueBadgeCdnUrl(tmCompetitionCode: string): string {
  return `https://img.a.transfermarkt.technology/logo/header/${tmCompetitionCode.toLowerCase()}.png`;
}

export function clubCrestObjectKey(tmClubId: string): string {
  return `club/${tmClubId}/crest`;
}

export function leagueBadgeObjectKey(tmCompetitionCode: string): string {
  return `league/${tmCompetitionCode.toLowerCase()}/badge`;
}

/**
 * Object-store key for an honour's mark, from the Transfermarkt image CDN URL its titles
 * table renders. A title can show a trophy, a competition's tiny logo or a club's tiny
 * crest; every one gets a key under `honour/`, so an honour never replaces the big league
 * logo or club crest stored at `league/<code>/badge` or `club/<id>/crest`. Query strings drop.
 */
export function honourMarkObjectKeyFromCdnUrl(src: string): string | undefined {
  if (!isTransfermarktImageCdnUrl(src)) {
    return undefined;
  }
  try {
    const path = new URL(src).pathname.replace(/\/+$/, "");
    const wappen = /\/wappen\/(?:tiny|head|big)\/(\d+)/i.exec(path);
    if (wappen?.[1]) {
      return `honour/wappen/${wappen[1]}`;
    }
    const logo = /\/logo\/(?:tiny|header|head|big)\/([a-z0-9]+)/i.exec(path);
    if (logo?.[1]) {
      return `honour/logo/${logo[1].toLowerCase()}`;
    }
    const trophy = /\/erfolge\/(?:tiny|big)\/(\d+)/i.exec(path);
    if (trophy?.[1]) {
      return `honour/erfolge/${trophy[1]}`;
    }
    return undefined;
  } catch {
    return undefined;
  }
}
