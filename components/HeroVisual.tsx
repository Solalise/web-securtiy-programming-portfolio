"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { heroVisual } from "@/data/hero-visual";

export default function HeroVisual() {
  const [failed, setFailed] = useState(false);
  if (heroVisual.src && !failed) return <div className="hero-photo" style={{ "--hero-position": heroVisual.desktopPosition, "--hero-mobile-position": heroVisual.mobilePosition } as React.CSSProperties}><Image src={heroVisual.src} alt={heroVisual.alt} fill sizes="(max-width: 767px) 100vw, 45vw" className="hero-photo-image" preload onError={() => setFailed(true)} /></div>;
  return <aside className="hero-notes" aria-label="기록을 보는 방법">
    <p className="eyebrow">BUILD · LEARN · DOCUMENT</p>
    <h2>기록을 보는 방법</h2>
    <p className="hero-notes-intro">프로젝트의 기능과 역할을 먼저 보고, 상세 페이지에 작성된 과정과 회고를 이어서 읽을 수 있습니다.</p>
    <nav aria-label="기록 탐색"><div className="hero-note"><Link href="/projects">프로젝트별로 살펴보기</Link></div><div className="hero-note"><Link href="/experiences">활동·실습별로 살펴보기</Link></div><Link href="/about#growth" className="text-link">연도별 기록 보기</Link></nav>
  </aside>;
}
