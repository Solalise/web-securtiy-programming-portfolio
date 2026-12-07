import type { GuestbookItem } from "@/lib/guestbook";
import type { NoticeItem } from "@/lib/notices";

const publishedAt = "2026-12-07T09:00:00+09:00";

export const welcomeNotices: NoticeItem[] = [
  {
    id: "welcome",
    title: "포트폴리오에 오신 것을 환영합니다",
    content: "웹 개발과 보안을 공부하며 만든 프로젝트와 활동 기록을 모아두었습니다.\n프로젝트 페이지에서는 구현한 기능과 고민했던 내용을, 소개 페이지에서는 관심 분야와 성장 과정을 확인하실 수 있습니다. 편하게 둘러봐 주세요!",
  },
  {
    id: "project-guide",
    title: "프로젝트와 활동 기록, 이렇게 둘러보세요",
    content: "직접 만든 서비스가 궁금하다면 프로젝트 메뉴를 확인해 주세요. RepoTutor와 TravelGuard 등 각 프로젝트의 배경과 구현 과정을 정리했습니다.\n활동·실습 메뉴에는 프로젝트 밖에서 배우고 경험한 내용도 함께 담았습니다.",
  },
  {
    id: "guestbook-guide",
    title: "방명록에 짧은 인사를 남겨주세요",
    content: "방문 소감이나 궁금했던 점, 다음에 보고 싶은 프로젝트 이야기를 자유롭게 남겨주세요. 짧은 응원 한마디도 환영합니다.\n방명록 작성에는 로그인이 필요하며, 작성한 내용과 닉네임은 공개됩니다. 연락처나 비밀번호 같은 개인정보는 적지 말아 주세요.",
  },
  {
    id: "feedback-guide",
    title: "오류 제보와 프로젝트 문의 안내",
    content: "화면이 어색하게 보이거나 링크가 열리지 않는다면 문의 메뉴로 알려주세요. 문제가 발생한 페이지와 사용한 기기, 어떤 상황에서 발생했는지 함께 적어주시면 확인하는 데 도움이 됩니다.\n프로젝트에 대한 질문이나 협업 제안도 문의 메뉴를 이용해 주세요.",
  },
].map(notice => ({ ...notice, createdAt: publishedAt, updatedAt: publishedAt }));

export const presentationGuestbook: GuestbookItem[] = [
  { authorName: "코딩하는감자", body: "RepoTutor 아이디어 재밌네요! 코드 처음 볼 때 파일이 많으면 어디부터 봐야 할지 막막한데, 흐름을 따라가면서 볼 수 있다는 점이 좋아 보여요." },
  { authorName: "보안새싹", body: "저도 웹 보안 공부 중이라 실습 기록 관심 있게 봤습니다. 개발하면서 보안까지 같이 챙기려니 쉽지 않던데 같이 힘내요 ㅎㅎ" },
  { authorName: "지나가던개발자", body: "프로젝트 구경하고 갑니다. 결과만 있는 게 아니라 구현 과정이랑 고민한 내용도 있어서 읽는 재미가 있네요." },
  { authorName: "오후의커피", body: "TravelGuard 잘 봤어요. 여행 중에 당황스러운 일이 생겼을 때 필요한 정보를 정리해 주는 서비스라 유용할 것 같아요. 모바일 화면도 궁금합니다!" },
  { authorName: "하루한줄", body: "포트폴리오 깔끔하네요 :) 공부한 내용을 이렇게 모아두니까 성장 과정이 잘 보이는 것 같아요. 다음 프로젝트도 기대할게요!" },
].map((entry, index) => ({ ...entry, id: `presentation-guestbook-${index + 1}`, createdAt: publishedAt, updatedAt: publishedAt, canManage: false }));
