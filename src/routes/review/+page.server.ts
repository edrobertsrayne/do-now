import { findQuestion } from '#lib/mute.ts';
import { getLibrary, getStore } from '#lib/server/app.ts';
import { formString } from '#lib/server/form.ts';

export function load() {
	const { courses } = getLibrary();
	return {
		flagged: getStore()
			.flagged()
			.map((f) => {
				const course = courses.find((c) => c.id === f.course);
				const found = course && findQuestion(course.bank, f.questionId);
				return {
					...f,
					courseName: course?.name ?? f.course,
					topic: found?.skill.topic ?? '',
					skill: found?.skill.title ?? '',
					question: found?.question ?? null
				};
			})
	};
}

export const actions = {
	reviewed: async ({ request }: { request: Request }) => {
		const form = await request.formData();
		getStore().clearFlags(formString(form, 'course'), formString(form, 'question'));
	}
};
