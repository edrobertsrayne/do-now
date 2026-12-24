import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadLibrary } from './bank.ts';

const skill = (id: string) => [
	{
		id,
		title: id,
		topic: 't',
		specRefs: ['1.1'],
		questions: [{ id: `${id}-1`, command: 'State', prompt: 'p', answer: 'a', status: 'draft' }]
	}
];

function course(root: string, id: string, name: string, files: Record<string, unknown>) {
	mkdirSync(join(root, id));
	writeFileSync(join(root, id, 'course.json'), JSON.stringify({ name }));
	for (const [f, data] of Object.entries(files))
		writeFileSync(join(root, id, f), JSON.stringify(data));
}

test('library loads each course directory separately, so ids may repeat across courses', () => {
	const root = mkdtempSync(join(tmpdir(), 'bank-'));
	course(root, 'b-course', 'B', { '1.json': skill('shared') });
	course(root, 'a-course', 'A', { '1.json': skill('shared'), '2.json': skill('other') });
	mkdirSync(join(root, 'not-a-course')); // no course.json: ignored
	const lib = loadLibrary(root);
	assert.deepEqual(
		lib.courses.map((c) => [c.id, c.name, c.bank.skills.map((s) => s.id)]),
		[
			['a-course', 'A', ['shared', 'other']],
			['b-course', 'B', ['shared']]
		]
	);
});

test('ids must still be unique within a course', () => {
	const root = mkdtempSync(join(tmpdir(), 'bank-'));
	course(root, 'c', 'C', { '1.json': skill('x'), '2.json': skill('x') });
	assert.throws(() => loadLibrary(root), /duplicate id "x"/);
});

const BANK_DIR = new URL('../../bank', import.meta.url).pathname;

test('the real bank library loads', () => {
	const lib = loadLibrary(BANK_DIR);
	const ids = lib.courses.map((c) => c.id);
	assert.ok(ids.includes('aqa-gcse-chemistry'), `courses: ${ids.join(', ')}`);
});

test('aqa-gcse-chemistry has the ten topics in order, with numbered question ids', () => {
	const course = loadLibrary(BANK_DIR).courses.find((c) => c.id === 'aqa-gcse-chemistry');
	assert.ok(course, 'aqa-gcse-chemistry is in the bank library');
	assert.equal(course.name, 'AQA GCSE Chemistry');
	assert.deepEqual(
		[...new Set(course.bank.skills.map((s) => s.topic))],
		[
			'Atomic structure and the periodic table',
			'Bonding, structure and the properties of matter',
			'Quantitative chemistry',
			'Chemical changes',
			'Energy changes',
			'The rate and extent of chemical change',
			'Organic chemistry',
			'Chemical analysis',
			'Chemistry of the atmosphere',
			'Using resources'
		]
	);
	for (const skill of course.bank.skills) {
		assert.ok(skill.questions.length > 0, skill.id);
		for (const q of skill.questions)
			assert.match(q.id, new RegExp(`^${skill.id}-[1-9]\\d*$`), `question id under ${skill.id}`);
	}
});

test('ocr-a-level-chemistry covers modules 2 to 6, with numbered question ids', () => {
	const course = loadLibrary(BANK_DIR).courses.find((c) => c.id === 'ocr-a-level-chemistry');
	assert.ok(course, 'ocr-a-level-chemistry is in the bank library');
	assert.equal(course.name, 'OCR A Level Chemistry (H432)');
	const modules = course.bank.skills.flatMap((s) => s.specRefs.map((r) => r.split('.')[0]));
	assert.deepEqual([...new Set(modules)].filter((m) => m !== '1').sort(), [
		'2',
		'3',
		'4',
		'5',
		'6'
	]);
	for (const skill of course.bank.skills) {
		assert.ok(skill.questions.length > 0, skill.id);
		for (const q of skill.questions)
			assert.match(q.id, new RegExp(`^${skill.id}-[1-9]\\d*$`), `question id under ${skill.id}`);
	}
});

test('ocr-a-level-biology has the 25 topics in order, with numbered question ids', () => {
	const course = loadLibrary(BANK_DIR).courses.find((c) => c.id === 'ocr-a-level-biology');
	assert.ok(course, 'ocr-a-level-biology is in the bank library');
	assert.equal(course.name, 'OCR A Level Biology (H420)');
	assert.deepEqual(
		[...new Set(course.bank.skills.map((s) => s.topic))],
		[
			'Cell structure',
			'Biological molecules',
			'Nucleotides and nucleic acids',
			'Enzymes',
			'Biological membranes',
			'Cell division, cell diversity and cellular organisation',
			'Exchange surfaces',
			'Transport in animals',
			'Transport in plants',
			'Communicable diseases, disease prevention and the immune system',
			'Biodiversity',
			'Classification and evolution',
			'Communication and homeostasis',
			'Excretion as an example of homeostatic control',
			'Neuronal communication',
			'Hormonal communication',
			'Plant and animal responses',
			'Photosynthesis',
			'Respiration',
			'Cellular control',
			'Patterns of inheritance',
			'Manipulating genomes',
			'Cloning and biotechnology',
			'Ecosystems',
			'Populations and sustainability'
		]
	);
	for (const skill of course.bank.skills) {
		assert.ok(skill.questions.length > 0, skill.id);
		for (const q of skill.questions)
			assert.match(q.id, new RegExp(`^${skill.id}-[1-9]\\d*$`), `question id under ${skill.id}`);
	}
});
