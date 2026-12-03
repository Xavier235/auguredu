import { EXAM_BANK } from "@/lib/exam-bank.data";
import type { ExamQuestion } from "@/lib/academics.functions";

type BankBoard = "jamb" | "waec" | "neco";

type BankPaperRequest = {
  board: BankBoard;
  subject: string;
  count: number;
  difficulty: "easy" | "standard" | "hard";
  randomise: boolean;
};

function normalized(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = result[i];
    const swap = result[j];
    if (current !== undefined && swap !== undefined) {
      result[i] = swap;
      result[j] = current;
    }
  }
  return result;
}

export function buildBankPaper(request: BankPaperRequest): { questions: ExamQuestion[]; title: string } | null {
  const paper = EXAM_BANK.find(
    (set) => set.board === request.board && normalized(set.subject) === normalized(request.subject),
  );
  if (!paper || paper.questions.length < request.count) return null;

  const byDifficulty = paper.questions.filter((question) => question.difficulty === request.difficulty);
  const pool = byDifficulty.length >= request.count ? byDifficulty : paper.questions;
  const selected = (request.randomise ? shuffled(pool) : [...pool]).slice(0, request.count);

  const questions = selected.map((question) => {
    const optionOrder = request.randomise
      ? shuffled(question.options.map((_, index) => index))
      : question.options.map((_, index) => index);
    const options = optionOrder.map((index) => question.options[index] ?? "");
    const shuffledAnswer = optionOrder.indexOf(question.answer);

    return {
      q: question.q.replace(/<\/?u>/gi, ""),
      options,
      answer: shuffledAnswer >= 0 ? shuffledAnswer : question.answer,
      explanation: question.explanation,
      topic: question.topic,
    };
  });

  return { questions, title: `${request.board.toUpperCase()} ${request.subject} practice paper` };
}