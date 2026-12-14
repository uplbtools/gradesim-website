import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { UPLB_CATALOG } from './catalog.ts';
import { UPLB_PROGRAMS } from './curriculum.ts';
import { groupCourses, parseAMISData, type GradesData } from './grades.ts';
import { amisCourses, plannerCourseList, surplusElectives } from './requirements.ts';
import * as webRules from './rules.ts';

const require = createRequire(import.meta.url);

// Locate the extension rules module in the sibling worktree or main checkout.
const EXT_CANDIDATES = [
	resolve(process.cwd(), '../gs-web-first-popup/extension/src/rules.js'),
	resolve(process.cwd(), '../gradesim/extension/src/rules.js')
];
const extPath = EXT_CANDIDATES.find((p) => existsSync(p));
const extRules = extPath ? (require(extPath) as typeof webRules) : null;

const v = (id: string, code: string, title: string, units: number, grade: string | null) => ({
	id,
	course: { course_code: code, title },
	unit_taken: String(units),
	grade
});

interface TranscriptCase {
	name: string;
	programCode: string;
	track: string | null;
	excludedIds: string[];
	data: GradesData;
}

const TRANSCRIPTS: TranscriptCase[] = [
	{
		name: '1. first-year student (BSABME, <15 academic units, HK + NSTP)',
		programCode: 'BSABME',
		track: null,
		excludedIds: [],
		data: {
			student_grades: {
				'1251': {
					values: [
						v('fy-1', 'ABME 10', 'Intro to Agribusiness', 3, '1.25'),
						v('fy-2', 'ECON 11', 'General Economics', 3, '1.25'),
						v('fy-3', 'COMM 10', 'Critical Perspectives in Communication', 3, '1.25'),
						v('fy-4', 'MATH 25', 'Elementary Analysis I', 3, '1.25'),
						v('fy-5', 'HK 11', 'Wellness', 2, '1.00'),
						v('fy-6', 'NSTP 1', 'National Service Training Program 1', 3, 'P')
					]
				}
			}
		}
	},
	{
		name: '2. returning student (BSCS, multi-term, midyear, SP 190 carried S, surplus electives, light sem)',
		programCode: 'BSCS',
		track: 'sp',
		excludedIds: [],
		data: {
			student_grades: {
				'1231': {
					values: [
						v('r-1', 'CMSC 12', 'Foundations of Computer Science', 3, '1.00'),
						v('r-2', 'CMSC 56', 'Discrete Mathematical Structures I', 3, '1.25'),
						v('r-3', 'MATH 27', 'Analytic Geometry and Calculus II', 3, '1.25'),
						v('r-4', 'ETHICS 1', 'Ethics and Moral Reasoning', 3, '1.25'),
						v('r-5', 'STS 1', 'Science, Technology and Society', 3, '1.25'),
						v('r-6', 'HK 11', 'Wellness', 2, '1.00'),
						v('r-7', 'NSTP 1', 'NSTP 1', 3, 'P')
					]
				},
				'1232': {
					values: [
						v('r-8', 'CMSC 21', 'Fundamentals of Programming', 3, '1.50'),
						v('r-9', 'CMSC 22', 'Object-Oriented Programming', 3, '1.75'),
						v('r-10', 'MATH 28', 'Analytic Geometry and Calculus III', 3, '1.50'),
						v('r-11', 'ARTS 1', 'Critical Perspectives in the Arts', 3, '1.75'),
						v('r-12', 'HK 12', 'Swimming', 2, '1.00')
					]
				},
				'1233': {
					values: [v('r-13', 'CMSC 198', 'Practicum', 3, '1.00')]
				},
				'1241': {
					values: [
						v('r-14', 'CMSC 190', 'Special Problem', 1, 'S'),
						v('r-15', 'SOC 101', 'Elective 1', 3, '1.25'),
						v('r-16', 'SOC 102', 'Elective 2', 3, '1.25'),
						v('r-17', 'SOC 103', 'Elective 3', 3, '1.25'),
						v('r-18', 'SOC 104', 'Elective 4', 3, '1.25'),
						v('r-19', 'SOC 105', 'Elective 5', 3, '1.25'),
						v('r-20', 'SOC 106', 'Elective 6', 3, '1.25'),
						v('r-21', 'SOC 107', 'Surplus Elective', 3, '2.75')
					]
				},
				'1242': {
					values: [
						v('r-22', 'CMSC 190', 'Special Problem', 2, '1.25'),
						v('r-23', 'CMSC 123', 'Data Structures', 3, '1.00'),
						v('r-24', 'CMSC 124', 'Design and Implementation of Programming Languages', 3, '1.25'),
						v('r-25', 'CMSC 125', 'Operating Systems', 3, '1.25'),
						v('r-26', 'CMSC 127', 'File Processing and Database Systems', 3, '1.25')
					]
				}
			}
		}
	},
	{
		name: '3. shifting student (BSABME with excluded prior-program courses)',
		programCode: 'BSABME',
		track: null,
		excludedIds: ['sh-1', 'sh-2'],
		data: {
			student_grades: {
				'1231': {
					values: [
						v('sh-1', 'CE 10', 'Civil Engineering Orientation', 3, '2.75'),
						v('sh-2', 'ENSC 11', 'Statics of Rigid Bodies', 3, '3.00'),
						v('sh-3', 'MATH 25', 'Elementary Analysis I', 3, '1.50'),
						v('sh-4', 'COMM 10', 'Communication', 3, '1.50'),
						v('sh-5', 'KAS 1', 'Kasaysayan ng Pilipinas', 3, '1.75'),
						v('sh-6', 'HK 11', 'Wellness', 2, '1.00'),
						v('sh-7', 'NSTP 1', 'NSTP 1', 3, 'S')
					]
				},
				'1232': {
					values: [
						v('sh-8', 'ABME 10', 'Intro to Agribusiness', 3, '1.25'),
						v('sh-9', 'ECON 11', 'General Economics', 3, '1.25'),
						v('sh-10', 'MGT 101', 'Concepts and Dynamics of Management', 3, '1.50'),
						v('sh-11', 'STAT 101', 'Statistical Methods', 3, '1.25'),
						v('sh-12', 'STS 1', 'STS', 3, '1.50'),
						v('sh-13', 'HK 12', 'Badminton', 2, '1.00'),
						v('sh-14', 'NSTP 2', 'NSTP 2', 3, 'P')
					]
				}
			}
		}
	},
	{
		name: '4. student with failed/incomplete grades (probation -> dismissal + HK hold)',
		programCode: 'BSCS',
		track: 'sp',
		excludedIds: [],
		data: {
			student_grades: {
				'1241': {
					values: [
						v('f-1', 'CMSC 12', 'Foundations', 3, '5.00'),
						v('f-2', 'CMSC 56', 'Discrete Math', 3, '5.00'),
						v('f-3', 'MATH 27', 'Calculus II', 3, '5.00'),
						v('f-4', 'ETHICS 1', 'Ethics', 3, '2.00'),
						v('f-5', 'STS 1', 'STS', 3, '2.00')
					]
				},
				'1242': {
					values: [
						v('f-6', 'CMSC 21', 'Programming', 3, '5.00'),
						v('f-7', 'CMSC 22', 'OOP', 3, '5.00'),
						v('f-8', 'MATH 28', 'Calculus III', 3, '5.00'),
						v('f-9', 'ARTS 1', 'Arts', 3, 'INC'),
						v('f-10', 'ENG 10', 'Writing', 3, '4.00'),
						v('f-11', 'KAS 1', 'Kasaysayan', 3, '2.00'),
						v('f-12', 'HK 12', 'Basketball', 2, 'INC')
					]
				}
			}
		}
	},
	{
		name: '5. empty transcript',
		programCode: 'BSABME',
		track: null,
		excludedIds: [],
		data: { student_grades: {} }
	}
];

function evaluate(rules: typeof webRules, tc: TranscriptCase) {
	const courses = parseAMISData(tc.data);
	const excluded = new Set(tc.excludedIds);
	const program = UPLB_PROGRAMS[tc.programCode];
	const planCourses = plannerCourseList(program, tc.track, UPLB_CATALOG);
	const passedRows = amisCourses(tc.data).filter((r) => r.result === 'passed');
	const surplus = surplusElectives(planCourses, passedRows);

	const gwa = rules.calculateGWA(courses, excluded);
	const honorsGwa = rules.calculateHonorsGWA(courses, surplus, excluded);
	const holds = rules.scholarHolds(courses);
	const terms = groupCourses(courses, 'term').map((g) => {
		const stats = rules.groupGWA(g.courses, excluded);
		const hasHold = holds.has(g.key);
		return {
			key: g.key,
			gwa: Number(stats.gwa.toFixed(8)),
			totalUnits: stats.totalUnits,
			hasFailOrInc: stats.hasFailOrInc,
			creditedCourses: stats.creditedCourses,
			hasHold,
			scholar: rules.scholarStatus({ ...stats, hasHold }),
			simple: rules.simpleStanding('sem', stats.gwa, {
				units: stats.totalUnits,
				hasFailOrInc: stats.hasFailOrInc,
				hasHold
			})
		};
	});

	return {
		gwa: {
			gwa: Number(gwa.gwa.toFixed(8)),
			totalUnits: gwa.totalUnits,
			passedUnits: gwa.passedUnits,
			totalCourses: gwa.totalCourses,
			excludedUnits: gwa.excludedUnits,
			excludedCount: gwa.excludedCount
		},
		honorsGwa: {
			gwa: Number(honorsGwa.gwa.toFixed(8)),
			totalUnits: honorsGwa.totalUnits
		},
		honor: rules.honorFor(honorsGwa.gwa, honorsGwa.totalUnits),
		lightSems: rules.lightSems(courses),
		scholasticStanding: rules.scholasticStanding(courses),
		standingFor: rules.standingFor(courses),
		units: rules.unitsBreakdown(courses, program, excluded),
		terms
	};
}

describe('shared rules module and 5-transcript parity', () => {
	test('BSABME separates 137 academic units from 8 HK and 6 NSTP units (Daniela fix)', () => {
		const res = evaluate(webRules, TRANSCRIPTS[0]);
		expect(res.units).toEqual({
			academic: 12,
			academicRequired: 137,
			hk: 2,
			hkRequired: 8,
			nstp: 3,
			nstpRequired: 6
		});
		expect(res.terms[0].scholar).toEqual({
			key: 'university',
			name: 'University Scholar',
			label: 'University Scholar GWA',
			qualified: false
		});
		expect(res.terms[0].simple.label).toBe('University Scholar GWA');
		expect(res.scholasticStanding?.level).toBe('good');
		expect(res.scholasticStanding?.name).toBe('Good Standing');
		expect(res.standingFor).toBeNull();
	});

	test('all 5 scholastic standing levels are classified accurately', () => {
		const mk = (termKey: string, fails: number) =>
			Array.from({ length: 5 }, (_, i) => ({
				id: `${termKey}-${i}`,
				termKey,
				termLabel: termKey,
				code: `CS ${i}`,
				units: 3,
				grade: i < fails ? '5.00' : '2.00'
			}));
		expect(webRules.scholasticStanding(mk('1251', 0))).toMatchObject({ level: 'good', name: 'Good Standing' });
		expect(webRules.scholasticStanding(mk('1251', 2))).toMatchObject({ level: 'warning', name: 'Warning' });
		expect(webRules.scholasticStanding(mk('1251', 3))).toMatchObject({ level: 'probation', name: 'Probation' });
		expect(webRules.scholasticStanding(mk('1251', 4))).toMatchObject({ level: 'dropped', name: 'Dismissal' });
		expect(webRules.scholasticStanding(mk('1251', 5))).toMatchObject({ level: 'barred', name: 'Permanent Disqualification' });
		expect(webRules.scholasticStanding([...mk('1242', 3), ...mk('1251', 3)])).toMatchObject({ level: 'dropped', name: 'Dismissal' });
	});

	test('surplus electives are excluded from honors GWA for returning student', () => {
		const res = evaluate(webRules, TRANSCRIPTS[1]);
		expect(res.honorsGwa.gwa).toBeLessThan(res.gwa.gwa);
		expect(res.honor?.key).toBe('magna');
		expect(res.lightSems.map((s) => s.units)).toEqual([12]);
	});

	test('failed/incomplete transcript triggers dismissal and HK hold', () => {
		const res = evaluate(webRules, TRANSCRIPTS[3]);
		expect(res.scholasticStanding).toMatchObject({ level: 'dropped', name: 'Dismissal' });
		expect(res.standingFor).toMatchObject({ level: 'dropped', name: 'Dismissal' });
		expect(res.terms[0].hasHold).toBe(true);
		expect(res.terms[0].scholar).toBeNull();
	});

	test('empty transcript returns clean zero/null defaults', () => {
		const res = evaluate(webRules, TRANSCRIPTS[4]);
		expect(res.gwa).toEqual({ gwa: 0, totalUnits: 0, passedUnits: 0, totalCourses: 0, excludedUnits: 0, excludedCount: 0 });
		expect(res.honor).toBeNull();
		expect(res.scholasticStanding).toBeNull();
		expect(res.standingFor).toBeNull();
		expect(res.lightSems).toEqual([]);
		expect(res.units).toEqual({ academic: 0, academicRequired: 137, hk: 0, hkRequired: 8, nstp: 0, nstpRequired: 6 });
	});

	test.each(TRANSCRIPTS)('website and extension rules agree 100% on $name', (tc) => {
		expect(extRules, `Extension rules.js not found in ${EXT_CANDIDATES.join(', ')}`).not.toBeNull();
		const webOut = evaluate(webRules, tc);
		const extOut = evaluate(extRules!, tc);
		expect(extOut).toEqual(webOut);
	});
});
