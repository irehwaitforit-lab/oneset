import type { Level, TypeName } from "../types.js";
import { TYPE_NAMES, LEVELS } from "../types.js";

// Lily쌤 변형문제 42문항 견본 (드라이브 AI작업 폴더) 요약본.
// 지문을 매번 다시 싣지 않으려고, 지문 A를 한 번 싣고 문항마다 '바꾼 곳'만 적었어요.
// 학교 기출이나 이레님이 고친 문항이 생기면 여기에 덧붙이면 돼요.

export const PASSAGE_A =
  "Many people believe that creativity is a rare gift that only a few are born with. However, research on creative professionals suggests a different picture. Most of them did not wait for inspiration to arrive; instead, they built daily routines that made creative work possible. A novelist might write five hundred words every morning, whether she feels inspired or not. A composer might sit at the piano at the same hour each day. Over time, these small habits produce a large body of work, and among that work, some pieces turn out to be remarkable. In other words, quality often comes from quantity. The person who produces more ideas has more chances to find a good one. This does not mean that talent is meaningless, but it does mean that talent without practice rarely shows itself. So if you want to be more creative, the first step is not to search for a brilliant idea. It is to start making things regularly, even when the results seem ordinary.";

export const PASSAGE_B =
  "Mina wanted to become a writer, but she always waited for the perfect idea. Her teacher, Ms. Kang, noticed this and gave her a small notebook. “Write one page in it every day,” she said. At first, Mina thought the task was boring, and she often wrote about nothing special. Ms. Kang never criticized her pages; she only asked Mina to keep going. After three months, Mina read the notebook again and found a few lines she really liked. She ran to her teacher’s office and showed her the page. Ms. Kang smiled, as if she had expected this moment from the beginning.";

// [유형, 난이도] 순서대로 1번~42번
const E: string[] = [
  // 어법
  `다음 글의 밑줄 친 부분 중, 어법상 틀린 것은? 밑줄: ① believe ② is ③ built ④ produces(원문 produce) ⑤ shows. 정답 ④. 해설: 주어 these small habits가 복수이므로 produces → produce. (단어 단위 밑줄, 수일치)`,
  `다음 글의 밑줄 친 부분 중, 어법상 틀린 것은? 밑줄: ① did not wait ② that made creative work possibly(원문 possible) ③ whether she feels inspired or not ④ some pieces turn out to be remarkable ⑤ talent without practice rarely shows itself. 정답 ②. 해설: make + 목적어 + 목적격보어(형용사)이므로 possibly → possible.`,
  `다음 글의 밑줄 친 ⓐ~ⓖ 중, 어법상 틀린 것의 개수는? 밑줄: ⓐ that only a few are born with ⓑ suggesting a different picture(원문 suggests) ⓒ they built daily routines which made creative work possible(which는 that 대신 써도 맞음) ⓓ whether she feels inspiring or not(원문 inspired) ⓔ some pieces turn out to be remarkable ⓕ The person who produce more ideas(원문 produces) ⓖ It is to start making things regularly. 선지 ① 1개 ② 2개 ③ 3개 ④ 4개 ⑤ 5개. 정답 ③. 해설: ⓑ 동사 없음 suggesting → suggests, ⓓ 영감을 '받는' 것 inspiring → inspired, ⓕ 선행사 단수 produce → produces.`,
  // 어휘
  `다음 영영풀이에 해당하는 단어를 글에서 찾으면? 영영풀이: a sudden good idea or feeling that makes you want to create something. 선지 ① creativity ② inspiration ③ routine ④ quantity ⑤ talent (모두 지문 속 단어). 정답 ②.`,
  `다음 글의 밑줄 친 부분 중, 문맥상 낱말의 쓰임이 적절하지 않은 것은? 밑줄: ① rare ② daily ③ large ④ more ⑤ often(원문 rarely). 정답 ⑤. 해설: 재능은 연습 없이 '좀처럼' 드러나지 않는다는 흐름이므로 often → rarely. (반의어 교체)`,
  `다음 글의 밑줄 친 부분 중, 문맥상 낱말의 쓰임이 적절하지 않은 것을 모두 고르시오. 밑줄: ① rare ② similar(원문 different) ③ daily ④ remarkable ⑤ excellent(원문 ordinary). 정답 ②, ⑤. 해설: ② However로 통념을 반박하므로 different. ⑤ even when과 어울리려면 결과가 '평범해' 보여야 하므로 ordinary.`,
  // 내용 일치·불일치
  `글의 내용과 일치하는 것은? 선지(우리말) ① 창의성은 소수만 타고난다는 것이 연구로 증명되었다. ② 창작자 대부분은 영감이 올 때까지 기다렸다. ③ 소설가는 영감이 있을 때만 글을 쓴다. ④ 아이디어를 더 많이 내는 사람이 좋은 아이디어를 찾을 기회가 더 많다. ⑤ 글쓴이는 재능이 전혀 의미가 없다고 주장한다. 정답 ④.`,
  `According to the passage, which is NOT true? ① Many people think only a few people are born creative. ② A novelist may write every morning even without inspiration. ③ Making more ideas gives you more chances to find a good one. ④ The writer does not say that talent is meaningless. ⑤ Most creative professionals waited for inspiration before working. 정답 ⑤. (쉬운 단어로만)`,
  `Which of the following are true according to the passage? Choose ALL. ① According to research, most creative professionals relied on daily routines rather than inspiration. ② The composer is mentioned as an example of someone who works only when inspired. ③ The passage suggests that a large amount of work increases the chance of producing excellent pieces. ④ The writer argues that practice can completely replace talent. ⑤ The writer advises readers to begin by searching for a brilliant idea. 정답 ①, ③. (지문을 바꿔 쓴 선지)`,
  // 순서 배열
  `주어진 글 다음에 이어질 글의 순서로 가장 적절한 것은? 주어진 글 = 1번 문장. (A) = 4~7번 문장, (B) = 8~11번 문장, (C) = 2~3번 문장. 선지 ① (A)-(C)-(B) ② (B)-(A)-(C) ③ (B)-(C)-(A) ④ (C)-(A)-(B) ⑤ (C)-(B)-(A). 정답 ④. 해설: 통념 → (C) However로 반박 → (A) 루틴 예시와 these small habits → (B) 결론.`,
  `주어진 글 다음에 이어질 글의 순서로 가장 적절한 것은? 주어진 글 = 1번 문장. (A) = 4~5번, (B) = 8~11번, (C) = 2~3번, (D) = 6~7번. 정답 (C)-(A)-(D)-(B). 해설: However 반박 → 소설가·작곡가 예시 → these small habits, In other words → 결론.`,
  `주어진 글 다음에 이어질 문장의 순서로 가장 적절한 것은? 주어진 글 = 1~5번 문장. 나머지 6문장을 (A)~(F)로 섞음. 정답 (C)-(E)-(A)-(F)-(B)-(D). 오답 선지는 정답과 앞부분이 비슷한 순서들. 해설: these small habits가 앞 예시를 받음 → In other words로 정리 → ... → It is to가 the first step을 이어 받음.`,
  // 문장 삽입
  `글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 적절한 곳은? 주어진 문장 = 2번 문장(However, research ... different picture.). 정답 ①(1번 문장 뒤). 해설: However가 통념을 반박하고, 다음 문장의 Most of them이 creative professionals를 가리킴.`,
  `글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 적절한 곳은? 주어진 문장 = 5번 문장(A composer might sit ...). 연결어 단서 없이 흐름으로 판단. 해설: 소설가 예시 뒤에 작곡가 예시, 그다음 these small habits가 두 예시를 함께 받음.`,
  `글의 흐름으로 보아, 주어진 두 문장 (A), (B)가 들어가기에 가장 적절한 곳을 바르게 짝지은 것은? (A) = 7번 문장(In other words ...), (B) = 11번 문장(It is to start ...). 위치 ( a )~( e ). 선지 예: ① (A)-(b) (B)-(d) ② (A)-(c) (B)-(e) ... 해설: In other words는 '작은 습관이 많은 작품을 만든다'를 정리, It is to ~는 the first step is not ~을 이어 받음.`,
  // 빈칸 추론
  `다음 빈칸에 들어갈 말로 가장 적절한 것은? 빈칸: quality often comes from ________ (원문 quantity). 선지 ① talent ② quantity ③ inspiration ④ luck ⑤ silence. 정답 ②.`,
  `다음 빈칸에 들어갈 말로 가장 적절한 것은? 빈칸: It is to ________, even when the results seem ordinary (원문 start making things regularly). 선지 ① wait patiently for inspiration ② study the lives of famous artists ③ find the one idea worth pursuing ④ start making things regularly ⑤ rely on the talent you were born with. 정답 ④. 해설: ③은 바로 앞 문장과 반대라 매력적 오답.`,
  `다음 빈칸 (A), (B)에 들어갈 말로 가장 적절한 것은? (A) did not wait for ___(A)___ to arrive (원문 inspiration), (B) talent without ___(B)___ rarely shows itself (원문 practice). 선지 ① talent – practice ② inspiration – luck ③ success – support ④ talent – luck ⑤ inspiration – practice. 정답 ⑤.`,
  // 주제·제목·요지
  `다음 글의 요지로 가장 적절한 것은? ① 창의성은 타고난 재능이 있어야만 발휘된다. ② 꾸준히 많이 만드는 습관이 창의성을 키운다. ③ 좋은 아이디어는 영감이 올 때까지 기다려야 얻는다. ④ 작품의 양보다 질에 집중해야 한다. ⑤ 창작자는 매일 다른 시간에 일해야 한다. 정답 ②.`,
  `What is the topic of the passage? ① the importance of natural talent in art ② why inspiration is hard to find ③ how regular practice leads to creativity ④ the daily lives of famous novelists ⑤ ways to judge the quality of creative work. 정답 ③. 해설: ④는 예시 일부만, ①은 글이 반박하는 통념.`,
  `Which is the best title for the passage? ① Don’t Wait for the Muse: Make Your Way to Creativity ② A Day in the Life of a Novelist ③ Talent Is All You Need ④ Why Quality Matters More Than Quantity ⑤ The Piano Hour: Secrets of Great Composers. 정답 ①. 해설: the Muse = 영감의 비유. ②⑤ 예시 일부만, ③④ 글과 반대.`,
  // 요약문 완성
  `다음 글의 내용을 요약할 때, 빈칸 (A), (B)에 들어갈 말로 가장 적절한 것은? <요약문> Creativity is less a matter of ___(A)___ gifts than of ___(B)___ practice that produces a large amount of work. 선지 ① rare – daily ② rare – occasional ③ brilliant – careless ④ ordinary – daily ⑤ ordinary – occasional. 정답 ①. (지문 단어 그대로: a rare gift, daily routines)`,
  `(같은 요약문) 선지 ① acquired – persistent ② innate – sporadic ③ latent – meticulous ④ innate – persistent ⑤ acquired – sporadic. 정답 ④. 해설: born with → innate, daily/regularly → persistent. acquired, sporadic은 반대 개념이라 매력적 오답.`,
  `<요약문> Instead of relying on a(n) ___(A)___ spark of genius, people who reach creative excellence tend to ___(B)___ their output, trusting that brilliance will emerge from sheer volume. 선지 ① constant – limit ② predictable – maximize ③ occasional – maximize ④ occasional – polish ⑤ constant – maximize. 정답 ③. (요약문 자체를 본문 표현 없이 바꿔 씀)`,
  // 무관한 문장
  `다음 글에서 전체 흐름과 관계 없는 문장은? 5번 문장 뒤에 'Pianos were first built in Italy in the early 1700s.'를 끼워 넣고 3번 문장부터 5문장에 ①~⑤. 정답 ④. 해설: 피아노의 역사는 주제에서 확실히 벗어남.`,
  `다음 글에서 전체 흐름과 관계 없는 문장은? 3번 문장 뒤에 'Some critics argue that creative work should never be rushed or forced.'를 끼워 넣음. 정답 ②. 해설: 같은 소재(창작)지만 다른 관점으로 흐름을 끊음.`,
  `다음 글에서 전체 흐름과 관계 없는 문장은? 8번 문장 뒤에 'Talented people, in fact, usually find good ideas faster than others.'를 끼워 넣음. 정답 ③. 해설: talent, ideas 등 키워드는 겹치지만 '양이 기회를 만든다'는 논리를 뒤집음.`,
  // 지칭 추론 (지문 B)
  `[지문 B] 밑줄 친 it이 가리키는 것으로 가장 적절한 것은? 밑줄: Write one page in <it> every day. 선지 ① a small notebook ② the perfect idea ③ the task ④ a page ⑤ the teacher’s office. 정답 ①. 해설: 바로 앞 문장의 a small notebook.`,
  `[지문 B] 밑줄 친 부분이 가리키는 대상이 나머지 넷과 다른 것은? 밑줄: ① she(Mina) ② her(Mina) ③ she(Mina) ④ her(Mina) ⑤ she(Ms. Kang). 정답 ⑤. 해설: 두 인물이 모두 she/her로 나와 대상이 섞임.`,
  `[지문 B] 밑줄 친 this가 가리키는 내용으로 가장 적절한 것은? 밑줄: noticed <this>. 선지 ① Mina’s dream of becoming a writer someday ② Mina’s habit of writing a page every day ③ Mina’s tendency to hold off until an ideal idea came to her ④ Mina’s boredom with the writing task ⑤ Mina’s refusal to follow her teacher’s advice. 정답 ③. 해설: this = she always waited for the perfect idea. 선지는 영어로 바꿔 씀.`,
  // 조건 영작
  `다음 우리말을 <조건>에 맞게 영작하시오. 우리말: 그들은 창작을 가능하게 하는 매일의 일과를 만들었다. <조건> 1) 관계대명사 that을 사용할 것 2) 보기: they / built / daily routines / made / creative work / possible. 모범답: They built daily routines that made creative work possible. 감점: make + 목적어 + 형용사 구조 오류, 시제 오류.`,
  `다음 우리말을 <조건>에 맞게 영작하시오. 우리말: 그녀는 영감을 받든 받지 않든 매일 아침 글을 쓴다. <조건> 1) whether ~ or not을 사용할 것 2) feel, inspire를 알맞은 형태로 바꿔 쓸 것 3) 10단어로 쓸 것. 모범답: She writes every morning whether she feels inspired or not. 감점: feel inspiring(×), 3인칭 단수 누락, 단어 수 불일치.`,
  `윗글의 요지를 <조건>에 맞게 한 문장으로 쓰시오. <조건> 1) creativity를 주어로 할 것 2) not A but B 구문을 쓸 것 3) 동명사를 1개 이상 쓸 것 4) 12~16단어로 쓸 것. 모범답: Creativity comes not from waiting for inspiration but from making things regularly. 감점: 병렬 구조 불일치, 동명사 미사용, 요지와 다른 내용, 단어 수.`,
  // 배열 영작
  `다음 우리말과 뜻이 같도록 주어진 단어를 배열하시오. 우리말: 아이디어를 더 많이 내는 사람이 기회를 더 많이 갖는다. 보기: who / more ideas / the person / produces / has / more chances. 모범답: The person who produces more ideas has more chances.`,
  `다음 우리말과 뜻이 같도록 <보기>의 단어를 배열하시오. (필요하면 형태를 바꿀 것) 우리말: 재능은 연습 없이는 좀처럼 드러나지 않는다. 보기: talent / practice / rarely / without / show / itself. 모범답: Talent without practice rarely shows itself. (show → shows)`,
  `다음 우리말과 뜻이 같도록 <보기>의 단어를 배열하시오. 우리말: 그것은 결과가 평범해 보일 때조차 꾸준히 무언가를 만들기 시작하는 것이다. 보기: it / is / start / make / things / regularly / even / when / the results / seem / ordinary / although. <조건> 필요 없는 단어 1개를 뺄 것, 1개 단어의 형태를 바꾸고 1개 단어를 추가할 것. 모범답: It is to start making things regularly even when the results seem ordinary. (although 불필요, make → making, to 추가)`,
  // 어법 고쳐 쓰기
  `밑줄 친 부분 중 어법상 틀린 것을 하나 찾아 바르게 고치시오. 밑줄: ⓐ believe ⓑ built ⓒ sits(원문 sit) ⓓ remarkable ⓔ seem. 정답: ⓒ sits → sit (조동사 might 뒤 동사원형).`,
  `다음 글에서 어법상 틀린 곳 2개를 찾아 바르게 고치시오. (2~7번 문장만 싣고 밑줄 없음) 바꾼 곳: that → what, produce → produces. 정답: what → that(which) / produces → produce. 해설: 선행사가 있으므로 what 불가, 주어 these small habits가 복수.`,
  `다음 글에서 어법상 틀린 곳을 모두 찾아 바르게 고치고, 고친 이유를 쓰시오. (6~11번 문장만 실음) 바꾼 곳: produces → produce, It is to start → It is start, seem → seems. 정답 3곳 + 이유. 채점: 위치·수정·이유 각각 부분 점수.`,
  // 요약문 빈칸 쓰기
  `윗글의 내용을 요약할 때, 빈칸에 알맞은 말을 주어진 첫 글자로 시작하여 쓰시오. <요약문> Creative people do not (A) w________ for inspiration; instead, they build daily (B) r________. 정답 (A) wait (B) routines.`,
  `윗글의 내용을 요약할 때, 빈칸 (A), (B)에 알맞은 말을 글에서 찾아 쓰시오. <요약문> According to the passage, ___(A)___ often comes from quantity, and talent without ___(B)___ rarely appears. 정답 (A) quality (B) practice.`,
  `윗글의 내용을 요약할 때, 빈칸 (A)~(C)에 들어갈 말을 글에서 찾아 알맞은 형태로 바꾸어 쓰시오. <요약문> Creativity is not only for ___(A)___ people who wait to be ___(B)___; it grows through ___(C)___ effort to make things. 정답 (A) talented(← talent) (B) inspired(← inspiration) (C) regular(← regularly).`,
];

export function exampleNumber(type: TypeName, level: Level): number {
  return TYPE_NAMES.indexOf(type) * 3 + LEVELS.indexOf(level) + 1;
}

export function exampleFor(type: TypeName, level: Level): string {
  return E[exampleNumber(type, level) - 1];
}

export function allExamples(): string {
  let n = 0;
  return TYPE_NAMES.map((t) =>
    LEVELS.map((l) => `견본 ${++n}번 [${t} · ${l}] ${E[n - 1]}`).join("\n"),
  ).join("\n");
}
