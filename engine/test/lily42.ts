// Lily쌤 42문항 견본을 'AI가 이렇게 답했다면' 모양으로 옮긴 것.
// 테스트에서 조립·검사 코드가 견본과 같은 문항을 만들어 내는지 확인하고,
// 가짜 AI(MockLLM)의 답으로도 쓴다.
const t = (sentence: number, original: string, occurrence = 1) => ({ sentence, original, occurrence });
const u = (sentence: number, original: string, shown = original, occurrence = 1) => ({ sentence, original, occurrence, shown, is_error: shown !== original });

export const LILY: Record<string, { passage: "A" | "B"; slot: number; out: any; answer?: string }> = {
  "어법|하": { passage: "A", slot: 3, answer: "④", out: { targets: [u(1, "believe"), u(1, "is"), u(3, "built"), u(6, "produce", "produces"), u(9, "shows")], explanation: "주어 these small habits가 복수이므로 produces → produce." } },
  "어법|중": {
    passage: "A", slot: 1, answer: "②",
    out: { targets: [u(3, "did not wait"), u(3, "that made creative work possible", "that made creative work possibly"), u(4, "whether she feels inspired or not"), u(6, "some pieces turn out to be remarkable"), u(9, "talent without practice rarely shows itself")], explanation: "make + 목적어 + 형용사이므로 possibly → possible." },
  },
  "어법|상": {
    passage: "A", slot: 2, answer: "③",
    out: {
      targets: [
        u(1, "that only a few are born with"),
        u(2, "suggests a different picture", "suggesting a different picture"),
        { ...u(3, "they built daily routines that made creative work possible", "they built daily routines which made creative work possible"), is_error: false },
        u(4, "whether she feels inspired or not", "whether she feels inspiring or not"),
        u(6, "some pieces turn out to be remarkable"),
        u(8, "The person who produces more ideas", "The person who produce more ideas"),
        u(11, "It is to start making things regularly"),
      ],
      explanation: "ⓑ suggesting → suggests, ⓓ inspiring → inspired, ⓕ produce → produces.",
    },
  },
  "어휘|하": { passage: "A", slot: 1, answer: "②", out: { definition: "a sudden good idea or feeling that makes you want to create something", correct: "inspiration", distractors: ["creativity", "routine", "quantity", "talent"], explanation: "inspiration = 영감." } },
  "어휘|중": { passage: "A", slot: 4, answer: "⑤", out: { targets: [u(1, "rare"), u(3, "daily"), u(6, "large"), u(8, "more", "more", 2), u(9, "rarely", "often")], explanation: "often → rarely." } },
  "어휘|상": { passage: "A", slot: 0, answer: "②, ⑤", out: { targets: [u(1, "rare"), u(2, "different", "similar"), u(3, "daily"), u(6, "remarkable"), u(11, "ordinary", "excellent")], explanation: "similar → different, excellent → ordinary." } },
  "내용 일치·불일치|하": {
    passage: "A", slot: 3, answer: "④",
    out: { correct: "아이디어를 더 많이 내는 사람이 좋은 아이디어를 찾을 기회가 더 많다.", distractors: ["창의성은 소수만 타고난다는 것이 연구로 증명되었다.", "창작자 대부분은 영감이 올 때까지 기다렸다.", "소설가는 영감이 있을 때만 글을 쓴다.", "글쓴이는 재능이 전혀 의미가 없다고 주장한다."], explanation: "8번 문장." },
  },
  "내용 일치·불일치|중": {
    passage: "A", slot: 4, answer: "⑤",
    out: { correct: "Most creative professionals waited for inspiration before working.", distractors: ["Many people think only a few people are born creative.", "A novelist may write every morning even without inspiration.", "Making more ideas gives you more chances to find a good one.", "The writer does not say that talent is meaningless."], explanation: "did not wait for inspiration." },
  },
  "내용 일치·불일치|상": {
    passage: "A", slot: 0,
    out: {
      true_statements: ["According to research, most creative professionals relied on daily routines rather than inspiration.", "The passage suggests that a large amount of work increases the chance of producing excellent pieces."],
      false_statements: ["The composer is mentioned as an example of someone who works only when inspired.", "The writer argues that practice can completely replace talent.", "The writer advises readers to begin by searching for a brilliant idea."],
      explanation: "①③ 일치.",
    },
  },
  "순서 배열|하": { passage: "A", slot: 3, out: { given_end: 1, part_starts: [2, 4, 8], explanation: "However → these small habits → 결론." } },
  "순서 배열|중": { passage: "A", slot: 2, out: { given_end: 1, part_starts: [2, 4, 6, 8], explanation: "However → 예시 → these small habits → 결론." } },
  "순서 배열|상": { passage: "A", slot: 1, out: { given_end: 5, part_starts: [6, 7, 8, 9, 10, 11], explanation: "these small habits → In other words → ... → It is to." } },
  "문장 삽입|하": { passage: "A", slot: 0, answer: "①", out: { remove: [2], explanation: "However가 통념을 반박." } },
  "문장 삽입|중": { passage: "A", slot: 2, out: { remove: [5], explanation: "소설가 예시 뒤 작곡가 예시." } },
  "문장 삽입|상": { passage: "A", slot: 1, out: { remove: [7, 11], explanation: "In other words / It is to." } },
  "빈칸 추론|하": { passage: "A", slot: 1, answer: "②", out: { targets: [t(7, "quantity")], distractors: [["talent"], ["inspiration"], ["luck"], ["silence"]], explanation: "질은 양에서." } },
  "빈칸 추론|중": {
    passage: "A", slot: 3, answer: "④",
    out: { targets: [t(11, "start making things regularly")], distractors: [["wait patiently for inspiration"], ["study the lives of famous artists"], ["find the one idea worth pursuing"], ["rely on the talent you were born with"]], explanation: "even when ~ ordinary." },
  },
  "빈칸 추론|상": { passage: "A", slot: 4, answer: "⑤", out: { targets: [t(3, "inspiration"), t(9, "practice")], distractors: [["talent", "practice"], ["inspiration", "luck"], ["success", "support"], ["talent", "luck"]], explanation: "루틴과 연습." } },
  "주제·제목·요지|하": { passage: "A", slot: 1, answer: "②", out: { correct: "꾸준히 많이 만드는 습관이 창의성을 키운다.", distractors: ["창의성은 타고난 재능이 있어야만 발휘된다.", "좋은 아이디어는 영감이 올 때까지 기다려야 얻는다.", "작품의 양보다 질에 집중해야 한다.", "창작자는 매일 다른 시간에 일해야 한다."], explanation: "양이 질을 만든다." } },
  "주제·제목·요지|중": { passage: "A", slot: 2, answer: "③", out: { correct: "how regular practice leads to creativity", distractors: ["the importance of natural talent in art", "why inspiration is hard to find", "the daily lives of famous novelists", "ways to judge the quality of creative work"], explanation: "④는 예시 일부." } },
  "주제·제목·요지|상": { passage: "A", slot: 0, answer: "①", out: { correct: "Don’t Wait for the Muse: Make Your Way to Creativity", distractors: ["A Day in the Life of a Novelist", "Talent Is All You Need", "Why Quality Matters More Than Quantity", "The Piano Hour: Secrets of Great Composers"], explanation: "the Muse = 영감." } },
  "요약문 완성|하": { passage: "A", slot: 0, answer: "①", out: { summary: "Creativity is less a matter of (A) gifts than of (B) practice that produces a large amount of work.", correct: ["rare", "daily"], distractors: [["rare", "occasional"], ["brilliant", "careless"], ["ordinary", "daily"], ["ordinary", "occasional"]], explanation: "a rare gift, daily routines." } },
  "요약문 완성|중": { passage: "A", slot: 3, answer: "④", out: { summary: "Creativity is less a matter of ___(A)___ gifts than of ___(B)___ practice that produces a large amount of work.", correct: ["innate", "persistent"], distractors: [["acquired", "persistent"], ["innate", "sporadic"], ["latent", "meticulous"], ["acquired", "sporadic"]], explanation: "born with → innate." } },
  "요약문 완성|상": {
    passage: "A", slot: 2, answer: "③",
    out: { summary: "Instead of relying on a(n) (A) spark of genius, people who reach creative excellence tend to (B) their output, trusting that brilliance will emerge from sheer volume.", correct: ["occasional", "maximize"], distractors: [["constant", "limit"], ["predictable", "maximize"], ["occasional", "polish"], ["constant", "maximize"]], explanation: "영감은 가끔, 양을 최대로." },
  },
  "무관한 문장|하": { passage: "A", slot: 3, answer: "④", out: { insert_after: 5, sentence: "Pianos were first built in Italy in the early 1700s.", explanation: "피아노의 역사." } },
  "무관한 문장|중": { passage: "A", slot: 1, answer: "②", out: { insert_after: 3, sentence: "Some critics argue that creative work should never be rushed or forced.", explanation: "다른 관점." } },
  "무관한 문장|상": { passage: "A", slot: 2, answer: "③", out: { insert_after: 8, sentence: "Talented people, in fact, usually find good ideas faster than others.", explanation: "논리를 뒤집음." } },
  "지칭 추론|하": { passage: "B", slot: 0, answer: "①", out: { unsuitable_reason: "", target: t(3, "it"), correct: "a small notebook", distractors: ["the perfect idea", "the task", "a page", "the teacher’s office"], explanation: "바로 앞 문장의 a small notebook." } },
  "지칭 추론|중": {
    passage: "B", slot: 4, answer: "⑤",
    out: { unsuitable_reason: "", targets: [{ ...t(1, "she"), referent: "Mina" }, { ...t(2, "her"), referent: "Mina" }, { ...t(4, "she"), referent: "Mina" }, { ...t(5, "her"), referent: "Mina" }, { ...t(8, "she"), referent: "Ms. Kang" }], explanation: "⑤만 Ms. Kang." },
  },
  "지칭 추론|상": {
    passage: "B", slot: 2, answer: "③",
    out: { unsuitable_reason: "", target: t(2, "this"), correct: "Mina’s tendency to hold off until an ideal idea came to her", distractors: ["Mina’s dream of becoming a writer someday", "Mina’s habit of writing a page every day", "Mina’s boredom with the writing task", "Mina’s refusal to follow her teacher’s advice"], explanation: "this = she always waited for the perfect idea." },
  },
  "조건 영작|하": {
    passage: "A", slot: 0,
    out: { source_sentence: 3, korean: "그들은 창작을 가능하게 하는 매일의 일과를 만들었다.", conditions: ["관계대명사 that을 사용할 것"], given_words: ["they", "built", "daily routines", "made", "creative work", "possible"], word_count_min: 0, word_count_max: 0, model_answer: "They built daily routines that made creative work possible.", scoring: "make + 목적어 + 형용사 구조 오류 감점." },
  },
  "조건 영작|중": {
    passage: "A", slot: 0,
    out: { source_sentence: 4, korean: "그녀는 영감을 받든 받지 않든 매일 아침 글을 쓴다.", conditions: ["whether ~ or not을 사용할 것", "feel, inspire를 알맞은 형태로 바꿔 쓸 것", "10단어로 쓸 것"], given_words: [], word_count_min: 10, word_count_max: 10, model_answer: "She writes every morning whether she feels inspired or not.", scoring: "feel inspiring(×) 감점." },
  },
  "조건 영작|상": {
    passage: "A", slot: 0,
    out: { source_sentence: 0, korean: "", conditions: ["creativity를 주어로 할 것", "not A but B 구문을 쓸 것", "동명사를 1개 이상 쓸 것", "12~16단어로 쓸 것"], given_words: [], word_count_min: 12, word_count_max: 16, model_answer: "Creativity comes not from waiting for inspiration but from making things regularly.", scoring: "병렬 구조 불일치 감점." },
  },
  "배열 영작|하": { passage: "A", slot: 0, out: { source_sentence: 8, korean: "아이디어를 더 많이 내는 사람이 기회를 더 많이 갖는다.", words: ["who", "more ideas", "the person", "produces", "has", "more chances"], transforms: [], extra_word: "", added_word: "", model_answer: "The person who produces more ideas has more chances.", explanation: "주격 관계대명사 who." } },
  "배열 영작|중": { passage: "A", slot: 0, out: { source_sentence: 9, korean: "재능은 연습 없이는 좀처럼 드러나지 않는다.", words: ["talent", "practice", "rarely", "without", "show", "itself"], transforms: [{ from: "show", to: "shows" }], extra_word: "", added_word: "", model_answer: "Talent without practice rarely shows itself.", explanation: "3인칭 단수." } },
  "배열 영작|상": {
    passage: "A", slot: 0,
    out: { source_sentence: 11, korean: "그것은 결과가 평범해 보일 때조차 꾸준히 무언가를 만들기 시작하는 것이다.", words: ["it", "is", "start", "make", "things", "regularly", "even", "when", "the results", "seem", "ordinary", "although"], transforms: [{ from: "make", to: "making" }], extra_word: "although", added_word: "to", model_answer: "It is to start making things regularly even when the results seem ordinary.", explanation: "be to 부정사, start + 동명사." },
  },
  "어법 고쳐 쓰기|하": { passage: "A", slot: 2, answer: "ⓒ sits → sit", out: { targets: [u(1, "believe"), u(3, "built"), u(5, "sit", "sits"), u(6, "remarkable"), u(11, "seem")], explanation: "조동사 뒤 동사원형." } },
  "어법 고쳐 쓰기|중": { passage: "A", slot: 0, answer: "what → that / produces → produce", out: { from: 2, to: 7, errors: [{ ...t(3, "that"), wrong: "what", reason: "선행사가 있음" }, { ...t(6, "produce"), wrong: "produces", reason: "주어가 복수" }], explanation: "위치·수정 부분 점수." } },
  "어법 고쳐 쓰기|상": {
    passage: "A", slot: 0, answer: "produce → produces / It is start → It is to start / seems → seem",
    out: { from: 6, to: 11, errors: [{ ...t(8, "produces"), wrong: "produce", reason: "선행사 단수" }, { ...t(11, "It is to start"), wrong: "It is start", reason: "be to 부정사" }, { ...t(11, "seem"), wrong: "seems", reason: "주어 복수" }], explanation: "위치·수정·이유 부분 점수." },
  },
  "요약문 빈칸 쓰기|하": { passage: "A", slot: 0, answer: "(A) wait (B) routines", out: { summary: "Creative people do not (A) for inspiration; instead, they build daily (B).", answers: [{ answer: "wait", source_word: "wait" }, { answer: "routines", source_word: "routines" }], explanation: "did not wait, daily routines." } },
  "요약문 빈칸 쓰기|중": { passage: "A", slot: 0, answer: "(A) quality (B) practice", out: { summary: "According to the passage, (A) often comes from quantity, and talent without (B) rarely appears.", answers: [{ answer: "quality", source_word: "quality" }, { answer: "practice", source_word: "practice" }], explanation: "7번, 9번 문장." } },
  "요약문 빈칸 쓰기|상": {
    passage: "A", slot: 0, answer: "(A) talented (B) inspired (C) regular",
    out: { summary: "Creativity is not only for (A) people who wait to be (B); it grows through (C) effort to make things.", answers: [{ answer: "talented", source_word: "talent" }, { answer: "inspired", source_word: "inspiration" }, { answer: "regular", source_word: "regularly" }], explanation: "품사 변형." },
  },
};
