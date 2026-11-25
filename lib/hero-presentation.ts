import { heroContent } from "../data/site";

type Hero = { eyebrow: string; titleBefore: string; titleAccent: string; titleAfter: string; description: string };
const normalized = (value: string) => value.replace(/[\s,.·]/g, "");
const legacyTitles = [
  "웹 보안과 백엔드에 관심 많은 초보 개발자",
  "웹 보안과 백엔드에 집중하는 포트폴리오",
  "서비스를 만들고, 보안까지 고민하는 개발자.",
].map(normalized);
const legacyDescriptions = [
  "웹 보안에 대한 관심을 바탕으로 백엔드 개발과 취약점 분석을 학습하고, 실제 서비스를 만들며 성장하는 개발자입니다.",
  "Next.js와 TypeScript를 기반으로 웹 서비스를 구현하고, 인증·인가와 취약점 분석을 학습하며 더 안전한 서비스를 만드는 경험을 쌓고 있습니다.",
  "정보보호학과에서 공부하며 Next.js와 TypeScript로 웹 서비스를 개발하고 있습니다. 최근에는 백엔드 기능을 구현하고, 인증과 권한 관리 등 웹 보안과 관련된 부분을 함께 공부하고 있습니다.",
];

// Only recognized former starter copy is presented with the new wording.
// Persisted values and arbitrary administrator-authored copy remain untouched.
export function presentHero(hero: Hero): Hero {
  const legacyTitle = legacyTitles.includes(normalized(hero.titleBefore + hero.titleAccent + hero.titleAfter));
  return {
    ...hero,
    ...(legacyTitle ? { titleBefore: heroContent.titleBefore, titleAccent: heroContent.titleAccent, titleAfter: heroContent.titleAfter } : {}),
    description: legacyDescriptions.includes(hero.description.trim()) ? heroContent.description : hero.description,
  };
}
