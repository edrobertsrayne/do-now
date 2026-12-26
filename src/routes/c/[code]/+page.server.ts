import { fail } from '@sveltejs/kit';
import { getBank, getCourse, getStore, openClass } from '#lib/server/app.ts';
import { formString } from '#lib/server/form.ts';
import { mute, unmute } from '#lib/server/mute.ts';
import { findQuestion, withoutMuted } from '#lib/mute.ts';
import { chipColour, topicColours } from '#lib/palette.ts';
import {
	DEFAULT_CONFIG,
	generateDoNow,
	markTaught,
	replaceItem,
	unmarkTaught
} from '#lib/scheduler.ts';

type Event = { params: { code: string }; request: Request };

/** Tick or untick every skill in one topic, one skill at a time through the scheduler. */
async function setTopic({ params, request }: Event, taught: boolean) {
	const form = await request.formData();
	const { code, doc } = openClass(params.code);
	const topic = formString(form, 'topic');
	const bank = getBank(doc.course);
	const skills = bank.skills.filter((s) => s.topic === topic);
	if (skills.length === 0) return fail(400, { message: `Unknown topic: ${topic}` });
	let { state } = doc;
	for (const { id } of skills) {
		if (Object.hasOwn(state.skills, id) === taught) continue;
		state = taught ? markTaught(bank, state, id) : unmarkTaught(state, id);
	}
	getStore().save(code, { ...doc, state });
}

export function load({ params }: { params: { code: string } }) {
	const { code, doc } = openClass(params.code);
	const bank = getBank(doc.course);
	const colours = topicColours(bank.skills);
	const visible = withoutMuted(bank, doc.muted);
	return {
		code,
		course: getCourse(doc.course).name,
		lesson: doc.state.lesson,
		size: doc.size,
		doNowLesson: doc.doNow?.lesson ?? null,
		doNowTitle: doc.doNow?.title ?? '',
		canReplace: !!doc.doNow?.base,
		doNowItems: (doc.doNow?.items ?? []).map((it, i) => ({
			n: i + 1,
			id: it.question.id,
			prompt: it.question.prompt,
			chip: chipColour(i)
		})),
		topics: [...colours].map(([name, colour]) => ({ name, ...colour })),
		muted: (doc.muted ?? []).flatMap((id) => {
			const found = findQuestion(bank, id);
			return found ? [{ id, prompt: found.question.prompt }] : [];
		}),
		skills: visible.skills.map((s) => ({
			id: s.id,
			title: s.title,
			topic: s.topic,
			specRefs: s.specRefs,
			questions: s.questions.length,
			taught: Object.hasOwn(doc.state.skills, s.id),
			practices: doc.state.skills[s.id]?.practices ?? 0
		}))
	};
}

export const actions = {
	mute,
	unmute,
	// Each action reads the class only after awaiting the body, so concurrent posts
	// (e.g. ticking several skills quickly) cannot overwrite each other's changes.
	toggle: async ({ params, request }: Event) => {
		const form = await request.formData();
		const { code, doc } = openClass(params.code);
		const skillId = formString(form, 'skill');
		try {
			const state =
				form.get('taught') === '1'
					? markTaught(getBank(doc.course), doc.state, skillId)
					: unmarkTaught(doc.state, skillId);
			getStore().save(code, { ...doc, state });
		} catch {
			return fail(400, { message: `Unknown skill: ${skillId}` });
		}
	},
	tickAll: (event: Event) => setTopic(event, true),
	untickAll: (event: Event) => setTopic(event, false),
	size: async ({ params, request }: Event) => {
		const size = Number((await request.formData()).get('size'));
		const { code, doc } = openClass(params.code);
		if (!Number.isInteger(size) || size < 4 || size > 6)
			return fail(400, { message: 'A Do Now has 4 to 6 questions.' });
		getStore().save(code, { ...doc, size });
	},
	generate: async ({ params, request }: Event) => {
		const title = formString(await request.formData(), 'title')
			.trim()
			.slice(0, 120);
		const { code, doc } = openClass(params.code);
		if (Object.keys(doc.state.skills).length === 0) {
			return fail(400, { message: 'Tick at least one skill you have taught first.' });
		}
		const bank = withoutMuted(getBank(doc.course), doc.muted);
		const { state, doNow } = generateDoNow(bank, doc.state, {
			...DEFAULT_CONFIG,
			size: doc.size
		});
		if (doNow.items.length === 0 && doc.muted?.length) {
			return fail(400, { message: 'Every question for your ticked skills is muted.' });
		}
		getStore().save(code, { ...doc, state, doNow: { ...doNow, title } });
	},
	replace: async ({ params, request }: Event) => {
		const index = Number(formString(await request.formData(), 'index'));
		const { code, doc } = openClass(params.code);
		if (!doc.doNow || !Number.isInteger(index))
			return fail(400, { message: 'There is no question to replace.' });
		const result = replaceItem(
			withoutMuted(getBank(doc.course), doc.muted),
			doc.state,
			doc.doNow,
			index,
			{ ...DEFAULT_CONFIG, size: doc.size }
		);
		if (!result) return fail(400, { message: 'No other question is available to swap in.' });
		getStore().save(code, { ...doc, ...result });
	}
};
