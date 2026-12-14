import { expect, test } from 'vitest';
import backup from './fixtures/backup.json';
import { app } from './app.svelte.ts';

test('an extension import with nothing credited keeps the courses credited here', () => {
	const empty = { gradesData: { student_grades: {} }, substitutions: {}, excludedCourses: [] };
	app.s.substitutions = { 'MATH 27': 'MATH 37' };
	app.s.excludedCourses = ['HK 11'];

	app.applyGrades(empty, 'extension');
	expect(app.s.substitutions).toEqual({ 'MATH 27': 'MATH 37' });
	expect(app.s.excludedCourses).toEqual(['HK 11']);

	app.applyGrades({ ...empty, substitutions: { 'KAS 1': 'HIST 1' } }, 'extension');
	expect(app.s.substitutions).toEqual({ 'KAS 1': 'HIST 1' });

	app.applyGrades(empty, 'file');
	expect(app.s.substitutions).toEqual({});
	expect(app.s.excludedCourses).toEqual([]);
});

test('legacy gradesim:v1 storage migrates HK 1..4 and missing fields without data loss or duplication', () => {
	const legacy = {
		version: 1,
		gradesData: backup.gradesData,
		source: 'file',
		fetchedAt: null,
		handEdited: false,
		selectedProgram: 'BSCS',
		excludedCourses: ['3'],
		substitutions: { 'MATH 27': 'MATH 37' },
		removals: {},
		track: null,
		selectedSpecializations: {},
		customCourseStatus: { 'HK 1': 'passed', 'HK 2': 'passed' },
		plannerPins: { 'HK 3': 6080 },
		plannerPetitions: { 'HK 4': true },
		plannerOptions: null,
		checklistFixes: {}
	};
	app.syncFromStorage(JSON.stringify(legacy));
	expect(app.s.customCourseStatus).toEqual({ 'HK 11': 'passed', 'HK 12': 'passed' });
	expect(app.s.plannerPins).toEqual({ 'HK 12 (2)': 6080 });
	expect(app.s.plannerPetitions).toEqual({ 'HK 12 (3)': true });
	expect(app.s.excludedCourses).toEqual(['3']);
	expect(app.s.substitutions).toEqual({ 'MATH 27': 'MATH 37' });
	expect(app.s.programPicked).toBe(false);
	expect(app.s.semesterDraft.rows).toHaveLength(3);
	expect(app.courses).toHaveLength(15);
});
