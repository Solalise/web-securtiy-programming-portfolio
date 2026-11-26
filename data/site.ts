// 사이트 이름, 메인 문구, 공통 메뉴, Footer와 외부 링크를 수정하는 파일입니다.
export const siteIdentity = {
  name: "BW.PORTFOLIO",
  description: "개인 개발자 포트폴리오 웹사이트입니다.",
} as const;

export const heroContent = {
  eyebrow: "WEB DEVELOPMENT · SECURITY",
  titleBefore: "직접 만들어 보면서,",
  titleAccent: "웹 개발과 보안을",
  titleAfter: "배우고 있습니다.",
  description:
    "정보보호를 공부하며 웹 개발에도 관심을 갖게 됐습니다. 직접 프로젝트를 만들고, 문제가 생기면 원인을 찾아 해결하는 과정을 기록하고 있습니다.",
  projectsButton: "프로젝트 보기",
  contactButton: "연락하기",
} as const;

export const mainNavigation = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/about", label: "About", icon: "about" },
  { href: "/projects", label: "Projects", icon: "projects" },
  { href: "/experiences", label: "Experiences", icon: "experiences" },
  { href: "/devlog", label: "Dev Log", icon: "devlog" },
  { href: "/bookmarks", label: "Bookmarks", icon: "bookmark" },
  { href: "/guestbook", label: "Guestbook", icon: "guestbook" },
  { href: "/contact", label: "Contact", icon: "contact" },
] as const;

export const footerContent = {
  description: "개인 포트폴리오 웹사이트 | Next.js · TypeScript 기반 제작",
  copyright: "© 2026 Bowon Portfolio. All rights reserved.",
} as const;

export const footerNavigation = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/projects", label: "Project" },
  { href: "/experiences", label: "Experience & Labs" },
  { href: "/contact", label: "Contact" },
] as const;

export const projectImagePaths: Record<string, string> = {
  repotutor: "/images/projects/repotutor.png",
  travelguard: "/images/projects/travelguard.png",
  portfolio: "/images/projects/portfolio.png",
  "portfolio-semester1": "/images/projects/portfolio-semester1.png",
  majormate: "/images/projects/majormate.png",
  "security-guide": "/images/projects/security-guide.png",
};

export const quickLinks = [
  { label: "GitHub", href: "https://github.com/Solalise", icon: "github" },
  { label: "Blog", href: "https://choebowon0.tistory.com/", icon: "blog" },
] as const;

export const interestBadges = [
  "Next.js",
  "TypeScript",
  "MongoDB",
  "Web Security",
  "Backend",
] as const;
