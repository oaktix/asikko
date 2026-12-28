/** Turns a public video link into an embed. Links only: no uploads or pasted code. */
export interface VideoEmbed {
  provider: "YouTube" | "Vimeo" | "TikTok" | "Instagram" | "Facebook";
  src: string;
  vertical: boolean;
  thumbnail: string | null;
}

export function parseVideo(raw: string): VideoEmbed | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/^(www|m|web|music)\./, "");
  const path = url.pathname;

  if (host === "youtube.com" || host === "youtu.be" || host === "youtube-nocookie.com") {
    const id =
      host === "youtu.be" ? path.slice(1).split("/")[0] : (url.searchParams.get("v") ?? path.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1]);
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    return {
      provider: "YouTube",
      src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
      vertical: path.startsWith("/shorts/"),
      thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    };
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = path.match(/^\/(?:video\/)?(\d+)(?:\/([a-z0-9]+))?/i);
    if (!m) return null;
    const hash = m[2] ?? url.searchParams.get("h");
    const key = hash && /^[a-z0-9]+$/i.test(hash) ? `&h=${hash}` : "";
    return { provider: "Vimeo", src: `https://player.vimeo.com/video/${m[1]}?autoplay=1${key}`, vertical: false, thumbnail: null };
  }
  if (host === "tiktok.com") {
    const id = path.match(/^\/@[\w.-]+\/video\/(\d+)/)?.[1];
    return id ? { provider: "TikTok", src: `https://www.tiktok.com/player/v1/${id}?autoplay=1`, vertical: true, thumbnail: null } : null;
  }
  if (host === "instagram.com") {
    const m = path.match(/^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/);
    if (!m) return null;
    return { provider: "Instagram", src: `https://www.instagram.com/${m[1] === "p" ? "p" : "reel"}/${m[2]}/embed/`, vertical: true, thumbnail: null };
  }
  if (host === "facebook.com") {
    const isVideo = /\/videos\/(?:[^/]+\/)?\d+/.test(path) || /^\/reel\/\d+/.test(path) || (/^\/watch\/?$/.test(path) && /^\d+$/.test(url.searchParams.get("v") ?? ""));
    if (!isVideo) return null;
    return {
      provider: "Facebook",
      src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url.href)}&show_text=false&autoplay=true`,
      vertical: path.startsWith("/reel/"),
      thumbnail: null,
    };
  }
  return null;
}
