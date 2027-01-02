import { expect, test } from 'vitest';
import backup from './fixtures/backup.json';
import amisGrades from '../../e2e/fixtures/amis-grades.json';
import { addCourse, makeBackup, moveTerm, parseImport, removeCourse, setGrade } from './importers.ts';
import { groupCourses, mergeTermKeys, parseAMISData, type GradesData } from './grades.ts';
import { makePlanFile } from './planner.ts';

test('reads the extension JSON backup', () => {
	const r = parseImport(JSON.stringify(backup));
	expect(r.kind).toBe('grades');
	if (r.kind !== 'grades') return;
	expect(r.patch.selectedProgram).toBe('BSCS');
	expect(Object.keys(r.patch.gradesData.student_grades)).toHaveLength(3);
});

test('accepts a bare AMIS grades response', () => {
	const r = parseImport(JSON.stringify(backup.gradesData));
	expect(r.kind).toBe('grades');
});

test('round-trips its own backup', () => {
	const file = makeBackup({
		gradesData: backup.gradesData as GradesData,
		selectedProgram: 'BSBIO',
		excludedCourses: ['3'],
		substitutions: { 'MATH 27': 'STAT 101' },
		removals: { '1251:MATH 27': 'pass' },
		selectedSpecializations: { BSAAE: 'amp' }
	});
	const r = parseImport(JSON.stringify(file));
	expect(r).toMatchObject({
		kind: 'grades',
		patch: { selectedProgram: 'BSBIO', excludedCourses: ['3'], substitutions: { 'MATH 27': 'STAT 101' }, removals: { '1251:MATH 27': 'pass' }, selectedSpecializations: { BSAAE: 'amp' } }
	});
});

test('a backup carries the track, the plan and when AMIS was read', () => {
	const plan = {
		customCourseStatus: { 'CMSC 21': 'failed' as const },
		plannerPins: { 'CMSC 22': 4 },
		plannerPetitions: { 'CMSC 123': true as const },
		plannerOptions: { cap: 21, midyear: true, midyear9: false }
	};
	const file = makeBackup({ gradesData: backup.gradesData as GradesData, selectedProgram: 'BSCS', excludedCourses: [], substitutions: {}, fetchedAt: 1700000000000, track: 'thesis', ...plan });
	expect(parseImport(JSON.stringify(file))).toMatchObject({ kind: 'grades', patch: { fetchedAt: 1700000000000, track: 'thesis', plan } });
	// The extension has no planner options until its planner is opened.
	const bare = parseImport(JSON.stringify({ source: 'elbi-gradesim', selectedProgram: 'BSCS', gradesData: backup.gradesData, plannerPins: { 'CMSC 22': 4 } }));
	expect(bare.kind === 'grades' && bare.patch.plan).toBeUndefined();
});

test('rejects junk with a readable reason', () => {
	expect(parseImport('not json')).toMatchObject({ kind: 'error' });
	expect(parseImport('{"hello":1}')).toMatchObject({ kind: 'error', message: expect.stringContaining("isn't from GradeSim") });
	expect(parseImport('{"source":"elbi-gradesim","gradesData":null}')).toMatchObject({ kind: 'error', message: expect.stringContaining('no grades') });
	expect(parseImport('{"student_grades":{"1251":{"values":"x"}}}')).toMatchObject({ kind: 'error' });
});

test('reads a saved plan and refuses a damaged one', () => {
	const plan = makePlanFile('BSCS', {
		gradesData: null,
		substitutions: {},
		customCourseStatus: { 'CMSC 12': 'passed' },
		plannerPins: { 'CMSC 21': 6080 },
		plannerPetitions: {},
		plannerOptions: { cap: 18, midyear: false, midyear9: false },
		whatif: { code: 'CMSC 21', mode: 'fail' }
	});
	expect(parseImport(JSON.stringify(plan))).toMatchObject({ kind: 'plan', plan: { program: 'BSCS' } });
	expect(parseImport(JSON.stringify({ ...plan, plannerOptions: { cap: 30 } }))).toMatchObject({ kind: 'error', message: expect.stringContaining('damaged') });
	expect(parseImport(JSON.stringify({ ...plan, program: 'NOPE' }))).toMatchObject({ kind: 'error', message: expect.stringContaining("doesn't have yet") });
	expect(parseImport(JSON.stringify({ ...plan, version: 2 }))).toMatchObject({ kind: 'error', message: expect.stringContaining('newer') });
});

test('manual entry builds the same AMIS shape', () => {
	let d = addCourse(null, 2025, 1, { code: 'cmsc  12', title: '', units: 3, grade: '1.50' }, 'm-1');
	d = addCourse(d, 2025, 1, { code: 'MATH 27', title: 'Calculus', units: 3, grade: '' }, 'm-2');
	d = addCourse(d, 2024, 2, { code: 'ARTS 1', title: 'Arts', units: 3, grade: '2.00' }, 'm-3');
	expect(Object.keys(d.student_grades).sort()).toEqual(['1242', '1251']);
	const parsed = parseAMISData(d);
	expect(parsed[0]).toMatchObject({ code: 'CMSC 12', title: 'CMSC 12', grade: '1.50', termLabel: '1st sem AY 2025-26' });
	expect(parsed.find((c) => c.code === 'MATH 27')!.grade).toBe('');
	d = setGrade(d, '1251', 'm-2', '2.25');
	expect(parseAMISData(d).find((c) => c.code === 'MATH 27')!.grade).toBe('2.25');
	d = removeCourse(d, '1242', 'm-3');
	expect(d.student_grades['1242']).toBeUndefined();
});

test('a hand-added sem lands in the AMIS term, old keys merge on load', () => {
	const amis = { student_grades: { '1261': { term: '1st Semester', values: [{ id: 'a', grade: '2.25', unit_taken: '3', course: { course_code: 'CMSC 150', title: 'Numerical' } }] } } };
	const added = addCourse(amis, 2026, 1, { code: 'CMSC 100', title: '', units: 1, grade: '2.00' }, 'm-1');
	expect(Object.keys(added.student_grades)).toEqual(['1261']);
	const old = { student_grades: { '2026-1': { values: [{ id: 'm-1', grade: '2.00', unit_taken: '1', course: { course_code: 'CMSC 100', title: 'CMSC 100' } }] }, ...amis.student_grades } };
	const merged = mergeTermKeys(old)!;
	expect(Object.keys(merged.student_grades)).toEqual(['1261']);
	expect(merged.student_grades['1261'].term).toBe('1st Semester');
	expect(groupCourses(parseAMISData(merged), 'term')).toHaveLength(1);
});

test('blank course codes auto-label as Course 1, Course 2', () => {
	let d = addCourse(null, 2026, 1, { code: '', title: '', units: 3, grade: '1.50' }, 'm-1');
	d = addCourse(d, 2026, 1, { code: '   ', title: '', units: 3, grade: '1.25' }, 'm-2');
	const parsed = parseAMISData(d);
	expect(parsed.map((c) => c.code)).toEqual(['Course 1', 'Course 2']);
});

test('imports the realistic AMIS grades response fixture without losing terms or grades', () => {
	const r = parseImport(JSON.stringify(amisGrades));
	expect(r.kind).toBe('grades');
	if (r.kind !== 'grades') return;
	const parsed = parseAMISData(r.patch.gradesData);
	expect(parsed).toHaveLength(12);
	expect(groupCourses(parsed, 'term')).toHaveLength(4);
	expect(parsed.find((c) => c.code === 'CMSC 22')?.grade).toBe('');
	expect(parsed.find((c) => c.code === 'ETHICS 1')?.grade).toBe('DRP');
	expect(parsed.find((c) => c.code === 'CMSC 56')?.grade).toBe('4.00');
});

test('moveTerm moves a saved semester to a new year/sem and merges into existing terms', () => {
	let d = addCourse(null, 2025, 1, { code: 'CMSC 12', title: '', units: 3, grade: '1.50' }, 'm-1');
	d = addCourse(d, 2025, 2, { code: 'CMSC 21', title: '', units: 3, grade: '1.25' }, 'm-2');

	const moved = moveTerm(d, '1251', 2024, 2);
	expect(moved.toTermKey).toBe('1242');
	expect(Object.keys(moved.gradesData.student_grades).sort()).toEqual(['1242', '1252']);
	expect(parseAMISData(moved.gradesData).find((c) => c.code === 'CMSC 12')?.termLabel).toBe('2nd sem AY 2024-25');

	const merged = moveTerm(moved.gradesData, '1242', 2025, 2);
	expect(merged.toTermKey).toBe('1252');
	expect(Object.keys(merged.gradesData.student_grades)).toEqual(['1252']);
	expect(merged.gradesData.student_grades['1252'].values).toHaveLength(2);
});
