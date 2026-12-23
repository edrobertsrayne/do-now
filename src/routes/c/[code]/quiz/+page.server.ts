import { getBank, openClass } from '#lib/server/app.ts';
import { quizOrder, quizQuestions } from '#lib/quiz.ts';

export function load({ params, url }: { params: { code: string }; url: URL }) {
	const { code, doc } = openClass(params.code);
	const bank = getBank(doc.course);
	const questions = quizQuestions(bank, doc.state, url.searchParams.getAll('topic'));
	return { code, questions: quizOrder(questions) };
}
