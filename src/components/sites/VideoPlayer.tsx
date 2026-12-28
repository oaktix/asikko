"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { parseVideo } from "@/lib/sites/video";

/** Shows a cover first; the provider's player loads only when someone taps play. */
export default function VideoPlayer({ url, caption, cover }: { url: string; caption: string; cover: string }) {
  const [playing, setPlaying] = useState(false);
  const video = parseVideo(url);
  if (!video) return null;
  const image = cover || video.thumbnail;
  return (
    <figure className={video.vertical ? "mx-auto w-full max-w-sm" : "w-full"}>
      <div className={`relative overflow-hidden rounded-[var(--radius)] bg-black ${video.vertical ? "aspect-[9/16]" : "aspect-video"}`}>
        {playing ? (
          <iframe
            src={video.src}
            title={caption || `${video.provider} video`}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 h-full w-full border-0"
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} className="absolute inset-0 grid h-full w-full place-items-center" aria-label={`Play ${caption || "video"} on ${video.provider}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {image && <img src={image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-80" />}
            <span className="relative grid h-16 w-16 place-items-center rounded-full" style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
              <Play className="ml-1 h-7 w-7 fill-current" aria-hidden />
            </span>
            <span className="absolute bottom-3 left-4 text-sm font-bold text-white">{video.provider}</span>
          </button>
        )}
      </div>
      {caption && <figcaption className="mt-3 text-sm" style={{ color: "var(--soft)" }}>{caption}</figcaption>}
    </figure>
  );
}
