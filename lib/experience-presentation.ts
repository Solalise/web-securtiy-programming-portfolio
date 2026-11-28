import type { Experience, ExperienceDetailSection } from "@/types/experience";

const section = (title: string, subtitle: string, content: string): ExperienceDetailSection => ({ title, subtitle, content });

/** Presentation only: never writes back to the stored learning record. */
export function experienceSections(experience: Experience): ExperienceDetailSection[] {
  const original = experience.detailSections ?? [
    section("Overview", "실습 개요 및 목적", experience.overview),
    section("Learning Objectives", "학습 목표", experience.roleAndObjectives ?? ""),
    section("Implementation & Process", "구현 및 실습 과정", experience.process ?? ""),
    section("Analysis & Results", "분석 및 실습 결과", experience.results || experience.resultsAndLearnings || ""),
    section("Troubleshooting", "문제 해결 과정", experience.problemsAndSolutions ?? ""),
    section("Learnings & Applications", "배운 점", experience.learnings ?? ""),
  ];
  const tools = original.find(item => item.title === "Environment & Tools");
  const details = original.filter(item => item.title !== "Environment & Tools" && item.content).map(item => ({
    ...item,
    title: item.title === "Results" ? "Analysis & Results" : item.title === "Learnings" ? "Learnings & Applications" : item.title,
    content: item.title === "Implementation & Process" && tools ? `${tools.content}\n\n${item.content}` : item.content,
  }));
  if (tools && !details.some(item => item.title === "Implementation & Process")) details.push(section("Implementation & Process", "기술별 활용", tools.content));
  const overviewIndex = details.findIndex(item => item.title === "Overview");
  if (overviewIndex >= 0 && !details.some(item => item.title === "Learning Objectives")) {
    const blocks = details[overviewIndex].content.split("\n\n");
    const goals = blocks.filter(block => block.split("\n").every(line => /^[-*] /.test(line)));
    if (goals.length) {
      details[overviewIndex] = { ...details[overviewIndex], content: blocks.filter(block => !goals.includes(block)).join("\n\n") };
      details.splice(overviewIndex + 1, 0, section("Learning Objectives", "학습 목표", goals.join("\n\n")));
    }
  }
  if (experience.title !== "알고리즘 구현 및 복잡도 분석") return details;

  // These are theoretical explanations of topics already present in the authored record,
  // not new claims about submitted source code or measured execution results.
  const concepts = section("Core Concepts", "핵심 개념", "### 점근적 표기법\nBig-O는 점근적 상한, Big-Ω는 하한, Big-Θ는 상한과 하한이 일치하는 증가율을 표현합니다.\n\n### 비교와 교환\n정렬 결과가 같아도 원소를 비교하고 이동하는 방식에 따라 필요한 연산이 달라집니다.\n\n### 재귀와 분할 정복\n문제를 나누고 부분 문제를 해결한 뒤 결합하는 구조를 점화식으로 분석합니다.\n\n### 공간 복잡도\n입력 배열과 별개로 필요한 보조 배열과 재귀 호출 스택을 고려합니다.");
  const theory = section("Complexity Analysis", "이론 분석 · 실행 시간 측정 아님", "| 알고리즘 | 최선 | 평균 | 최악 | 추가 공간 |\n| --- | --- | --- | --- | --- |\n| 선택 정렬 | Θ(n²) | Θ(n²) | Θ(n²) | O(1) |\n| 버블 정렬 | Θ(n) | Θ(n²) | Θ(n²) | O(1) |\n| 삽입 정렬 | Θ(n) | Θ(n²) | Θ(n²) | O(1) |\n| 병합 정렬 | Θ(n log n) | Θ(n log n) | Θ(n log n) | O(n) |\n| 퀵 정렬 | Θ(n log n) | Θ(n log n) | Θ(n²) | 평균 O(log n), 최악 O(n) |\n| 힙 정렬 | Θ(n log n) | Θ(n log n) | Θ(n log n) | O(1) |\n| 계수 정렬 | Θ(n+k) | Θ(n+k) | Θ(n+k) | O(n+k) |\n\n일반적인 배열 기반 구현 기준입니다. 버블 정렬의 최선은 조기 종료를 적용한 경우이며, 퀵 정렬의 평균은 피벗·입력에 대한 통상적인 평균 분석 조건을 가정합니다. k는 값의 범위입니다. 실제 제출 코드의 실행 시간이나 측정 결과가 아닙니다.\n\n### 선택 정렬의 비교 횟수\n최솟값을 찾기 위해 남은 구간 전체를 비교하는 구현에서는 (n−1)+(n−2)+…+1 = n(n−1)/2번 비교합니다. 이미 정렬된 입력도 같은 비교를 수행하므로 Θ(n²)입니다.\n\n### 재귀 수행 시간\n병합 정렬의 일반적인 점화식 T(n)=2T(n/2)+Θ(n)은 Θ(n log n)으로 분석됩니다. 이는 이론적 증가율이며 실측 시간이 아닙니다.");
  const objectives = section("Learning Objectives", "학습 목표", "- C 배열과 반복문을 이용한 선택 정렬 구현 이해\n- 비교·교환·이동 과정과 시간·공간 복잡도 분석\n- 정렬 방식별 차이와 재귀 점화식 분석");
  const output = [...details];
  const implementationIndex = output.findIndex(item => item.title === "Implementation & Process");
  if (implementationIndex >= 0 && !output[implementationIndex].content.includes("###")) {
    output[implementationIndex] = { ...output[implementationIndex], content: output[implementationIndex].content.split(/\n\n/).map((block, index) => `### LAB ${String(index + 1).padStart(2, "0")} · 구현과 분석 기록\n${block}`).join("\n\n") };
  }
  output.splice(1, 0, ...(details.some(item => item.title === "Learning Objectives") ? [] : [objectives]), concepts);
  const resultsIndex = output.findIndex(item => item.title === "Analysis & Results");
  output.splice(resultsIndex < 0 ? output.length : resultsIndex, 0, theory);
  const learningsIndex = output.findIndex(item => item.title === "Learnings & Applications");
  if (learningsIndex >= 0) output[learningsIndex] = { ...output[learningsIndex], content: `${output[learningsIndex].content}\n\n### 향후 활용 방향\n정렬·탐색 방식의 선택과 데이터 처리 비용 분석에 활용할 수 있습니다. 재귀와 공간 복잡도 개념은 트리·코드 관계 탐색을 설계할 때도 연결할 수 있으며, 이 문단은 해당 과제에서 구현한 추가 기능이 아닌 향후 응용 방향입니다.` };
  return output;
}

/** Keep fenced code intact even when it contains blank lines. Raw HTML remains plain text. */
export function learningBlocks(content: string): string[] {
  return content.split(/(```[^\n]*\n[\s\S]*?\n```)/g).flatMap(block => block.startsWith("```") ? [block] : block.split(/\n\s*\n/)).filter(block => block.trim());
}
