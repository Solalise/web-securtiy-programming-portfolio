import nextEnv from "@next/env";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import mongoose from "mongoose";

nextEnv.loadEnvConfig(process.cwd());
const require = createRequire(import.meta.url);
require("../mongodb-dns.cjs").configureMongoDns();

const inquiries = [
  {
    name: "코딩모임", category: "collaboration",
    title: "방학 중 웹 프로젝트 같이 진행할 수 있을까요?",
    content: "안녕하세요. 방학 동안 3~4명이서 스터디 일정과 출석을 관리하는 웹 서비스를 만들어보려고 합니다.\n포트폴리오에서 Next.js와 로그인 기능을 구현하신 내용을 보고 문의드립니다. 주 1회 온라인 회의로 진행하고, 우선 작은 기능부터 완성해보려는데 관심 있으실까요? 참여 가능하신 시기와 맡고 싶은 역할이 궁금합니다.",
  },
  {
    name: "웹보안스터디", category: "collaboration",
    title: "웹 취약점 실습 스터디 참여 문의",
    content: "정보보호를 공부하는 학생들끼리 웹 취약점 실습 스터디를 준비하고 있습니다. 허용된 실습 환경에서 인증, 접근 제어, 입력 검증 등을 공부하고 각자 정리한 내용을 공유하려고 합니다.\n개발과 보안을 함께 공부하고 계신 것 같아 연락드렸습니다. 주말에 온라인으로 참여 가능하신지, 관심 있는 주제가 있는지 여쭤봅니다.",
  },
  {
    name: "구조공부중", category: "development",
    title: "RepoTutor는 코드의 연결 관계를 어떻게 찾나요?",
    content: "RepoTutor 소개를 읽다가 궁금한 점이 생겼습니다. 함수 간 연결 관계는 AI가 코드를 읽고 추측하는 방식인가요, 아니면 AST 분석 결과를 먼저 만든 다음 설명을 붙이는 방식인가요?\n여러 파일에 나뉜 함수 호출이나 동적으로 정해지는 호출은 어떻게 처리하는지도 궁금합니다. 비슷한 주제를 공부하고 있어 질문드립니다.",
    answer: "관심 가져주셔서 감사합니다. RepoTutor는 AST 기반 정적 분석으로 코드 관계를 먼저 추출하고, 선택한 기능과 관련된 코드 및 줄 번호를 바탕으로 설명을 제공하는 방향으로 설계했습니다. 동적 호출처럼 정적 분석만으로 확인하기 어려운 관계는 한계가 있으며, 추론한 관계를 실제 실행 결과와 구분해 보는 것이 중요합니다.",
  },
  {
    name: "프론트연습생", category: "development",
    title: "회원과 관리자 권한은 어느 단계에서 확인하나요?",
    content: "개인 프로젝트에 관리자 페이지를 추가하고 있는데 권한 검사를 어디에 넣어야 할지 고민입니다. 메뉴를 숨기고 페이지에 접근할 때만 확인하면 되는지, 글 수정이나 삭제를 처리하는 함수에서도 다시 확인해야 하는지 궁금합니다.\n포트폴리오에도 회원과 관리자 기능이 있어서 구현할 때 어떤 점을 신경 쓰셨는지 여쭤보고 싶습니다.",
    answer: "관리자 메뉴 표시와 별개로 서버에서 권한을 확인해야 합니다. 이 사이트는 관리자 화면 접근뿐 아니라 수정·삭제를 처리하는 서버 작업에서도 관리자 권한을 다시 검사합니다. 일반 회원의 글은 로그인 여부와 함께 해당 글의 작성자인지도 확인하도록 구성했습니다.",
  },
  {
    name: "모바일방문자", category: "other",
    title: "모바일에서 긴 프로젝트 제목을 확인하기 조금 어려워요",
    content: "휴대폰으로 포트폴리오를 둘러봤습니다. 세로 화면에서 긴 프로젝트 제목이 여러 줄로 나뉘다 보니 카드 내용을 한눈에 비교하기 조금 어렵게 느껴졌어요.\n제목과 설명 사이 간격을 조금 더 주거나 카드마다 제목 영역 높이를 맞추면 읽기 편할 것 같습니다. 작은 의견이지만 남겨봅니다!",
  },
  {
    name: "학습기록장", category: "other",
    title: "프로젝트 정리 방식을 참고해도 될까요?",
    content: "프로젝트의 배경, 구현 과정, 어려웠던 점을 나눠 정리한 방식이 보기 좋아서 문의드립니다. 저도 학교 프로젝트 포트폴리오를 만들고 있는데 이런 항목 구성을 참고해도 괜찮을까요?\n글과 이미지는 직접 작성하고, 어떤 내용을 담을지 정하는 데 참고하고 싶습니다.",
    answer: "네, 항목 구성을 참고하셔도 괜찮습니다. 직접 경험한 문제와 해결 과정을 본인의 말로 정리하면 더 좋은 기록이 될 것 같습니다. 프로젝트 정리 응원합니다!",
  },
];

try {
  if (!process.env.MONGODB_URI) throw new Error("MissingDatabaseConfiguration");
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  const passwordHash = await hash(randomBytes(32).toString("hex"), 12);
  const collection = mongoose.connection.collection("contacts");
  let inserted = 0;
  for (const [index, inquiry] of inquiries.entries()) {
    const now = new Date();
    const result = await collection.updateOne(
      { _id: new mongoose.Types.ObjectId(`dec07000000000000000000${index + 1}`) },
      { $setOnInsert: {
        ...inquiry, email: `portfolio-inquiry-${index + 1}@example.com`,
        authorType: "guest", isPrivate: false, passwordHash,
        status: inquiry.answer ? "answered" : "pending",
        ...(inquiry.answer ? { answeredAt: now, answerUpdatedAt: now } : {}),
        createdAt: now, updatedAt: now,
      } },
      { upsert: true },
    );
    inserted += result.upsertedCount;
  }
  console.log(`문의 ${inserted}개 추가 완료 (총 준비 항목 ${inquiries.length}개).`);
} catch (error) {
  console.error(`Contact setup failed (${error instanceof Error ? error.name : "UnknownError"}).`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
