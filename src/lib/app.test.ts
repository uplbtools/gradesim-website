import { expect, test } from 'vitest';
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
