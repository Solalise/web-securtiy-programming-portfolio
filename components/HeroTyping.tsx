"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

const words = ["웹 보안", "웹 개발", "백엔드 개발"];
const subscribe = (callback: () => void) => {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};

export default function HeroTyping() {
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia("(prefers-reduced-motion: reduce)").matches, () => false);
  const [frame, setFrame] = useState({ word: 0, letters: 0, deleting: false, pause: 0 });
  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => setFrame(current => {
      if (current.pause > 0) return { ...current, pause: current.pause - 1 };
      if (!current.deleting && current.letters < words[current.word].length) return { ...current, letters: current.letters + 1 };
      if (!current.deleting) return { ...current, deleting: true, pause: 14 };
      if (current.letters > 0) return { ...current, letters: current.letters - 1 };
      return { word: (current.word + 1) % words.length, letters: 0, deleting: false, pause: 3 };
    }), 130);
    return () => clearInterval(timer);
  }, [reduced]);
  return <><span className="sr-only">웹 보안, 웹 개발, 백엔드 개발을 공부합니다.</span><span aria-hidden="true" className="typing-word">{reduced ? words[0] : words[frame.word].slice(0, frame.letters)}<span className="typing-cursor">│</span></span></>;
}
