"use client";

import Image from "next/image";
import { useState } from "react";
import { projectMediaViewports } from "@/data/project-media";

type Props = { title: string; category: string; status?: string; imageSrc?: string; size?: "card" | "hero" };
export default function ProjectThumbnail({ title, category, status, imageSrc, size = "card" }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = imageSrc && failedSrc !== imageSrc;
  const viewport = imageSrc ? projectMediaViewports[imageSrc] : undefined;
  return <div className={`project-media relative aspect-[16/10] w-full overflow-hidden bg-slate-100 ${size === "hero" ? "rounded-xl border border-slate-200" : ""}`}>
    {showImage ? viewport ? <div className="project-viewport-stage"><div className="project-content-viewport" style={{ aspectRatio: `${viewport.width} / ${viewport.height}` }}><Image src={imageSrc} alt={`${title} 프로젝트 화면`} width={viewport.width} height={viewport.sourceHeight} unoptimized sizes="(max-width: 768px) 85vw, 35vw" className="project-captured-screen" style={{ position: "absolute", left: 0, width: "100%", top: `${-viewport.top / viewport.height * 100}%`, height: `${viewport.sourceHeight / viewport.height * 100}%` }} onError={() => setFailedSrc(imageSrc)} /></div></div> : <Image src={imageSrc} alt={`${title} 프로젝트 화면`} fill unoptimized sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 40vw" className="project-standard-screen object-contain" onError={() => setFailedSrc(imageSrc)} /> : <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"><span className="font-mono text-4xl font-medium tracking-tight text-slate-400">{title.slice(0, 2).toUpperCase()}</span><span className="text-sm text-slate-500">{category} · {title}</span></div>}
    {status ? <span className="absolute bottom-3 right-3 rounded-md border border-slate-200 bg-white/95 px-3 py-1.5 text-sm font-medium text-slate-700">{status}</span> : null}
  </div>;
}
