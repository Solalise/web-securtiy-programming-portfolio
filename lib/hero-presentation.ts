import { heroContent } from "../data/site";

type Hero = { eyebrow: string; titleBefore: string; titleAccent: string; titleAfter: string; description: string };
const normalized = (value: string) => value.replace(/[\s,.·]/g, "");
const legacyTitles = [
  "웹 보안과 백엔드에 관심 많은 초보 개발자",
  "웹 보안과 백엔드에 집중하는 포트폴리오",
  "서비스를 만들고, 보안까지 고민하는 개발자.",
  "직접 만들어 보면서, 웹 개발과 보안을 배우고 있습니다.",
].map(normalized);
const legacyDescriptions = [
  "취약점 분석과 안전한 구현을 함께 익히고 있습니다.",
  "정보보호를 공부하며 웹 개발에도 관심을 갖게 됐습니다. 직접 프로젝트를 만들고, 문제가 생기면 원인을 찾아 해결하는 과정을 기록하고 있습니다.",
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
    description: legacyDescriptions.some(description => normalized(description) === normalized(hero.description)) ? heroContent.description : hero.description,
  };
}
