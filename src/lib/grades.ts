// Grades, GWA, honors and the what-if math, ported from the GradeSim extension
// popup (extension/src/popup.js). The popup mixed math with DOM writes; here the
// math is pure and the Svelte components render the results.

import { UPLB_CATALOG } from './catalog.ts';
import { isGECourse, isNonGwaCourseCode, type Program } from './curriculum.ts';
import {
	calculateGWA,
	calculateHonorsGWA,
	carriedGrade,
	gradeText,
	groupGWA,
	honorFor,
	HONORS,
	lightSems,
	NON_NUMERIC_GRADES,
	numericGrade,
	SCHOLAR_MIN_UNITS,
	SCHOLAR_TIERS,
	scholarFor,
	scholarHolds,
	scholarStatus,
	scholasticStanding,
	simpleStanding,
	STANDING_MESSAGES,
	STANDING_NAMES,
	standingFor,
	standingGuideTier,
	termKeyToAbs,
	unitsBreakdown,
	type CompletedCourse,
	type GwaCalculation
} from './rules.ts';

export {
	calculateGWA,
	calculateHonorsGWA,
	carriedGrade,
	gradeText,
	groupGWA,
	honorFor,
	HONORS,
	lightSems,
	NON_NUMERIC_GRADES,
	numericGrade,
	SCHOLAR_MIN_UNITS,
	SCHOLAR_TIERS,
	scholarFor,
	scholarHolds,
	scholarStatus,
	scholasticStanding,
	simpleStanding,
	STANDING_MESSAGES,
	STANDING_NAMES,
	standingFor,
	standingGuideTier,
	termKeyToAbs,
	unitsBreakdown
};

/* ---------- AMIS grades API shape ---------- */

export interface AmisGradeValue {
	id?: string | number;
	grade?: string | number | null;
	unit_taken?: string | number;
	section?: string;
	status?: string;
	course?: { course_code?: string; title?: string };
	grade_term?: { term?: string; ay?: string };
	/** The 4.00 a removal exam result replaced. */
	removalFrom?: string;
}

export interface AmisTerm {
	term?: string;
	values: AmisGradeValue[];
}

export interface GradesData {
	student_grades: Record<string, AmisTerm>;
}

/* ---------- Terms ---------- */

export type SemNo = 1 | 2 | 3;

export function manualTermKey(ayStart: number, sem: SemNo): string {
	return `1${String(ayStart % 100).padStart(2, '0')}${sem}`;
}

/** Re-keys hand-added "2026-1" terms to their AMIS id and merges them with the AMIS term of the same sem. */
export function mergeTermKeys(data: GradesData | null): GradesData | null {
	if (!data?.student_grades) return data;
	const student_grades: Record<string, AmisTerm> = {};
	for (const [k, t] of Object.entries(data.student_grades)) {
		const m = k.match(/^(\d{4})-([123])$/);
		const key = m ? manualTermKey(Number(m[1]), Number(m[2]) as SemNo) : k;
		const prev = student_grades[key];
		student_grades[key] = prev ? { ...(key === k ? t : prev), values: [...prev.values, ...t.values] } : t;
	}
	return { ...data, student_grades };
}

const SEM_NAMES = ['1st sem', '2nd sem', 'Midyear'];
export const ayOfAbs = (abs: number) => {
	const ay = Math.floor(abs / 3);
	return `AY ${ay}-${String(ay + 1).slice(2)}`;
};
export const termNameOfAbs = (abs: number) => `${SEM_NAMES[abs % 3]} ${ayOfAbs(abs)}`;

export function termName(key: string, termData?: AmisTerm): string {
	const abs = termKeyToAbs(key);
	if (abs != null) return termNameOfAbs(abs);
	return typeof termData?.term === 'string' && termData.term ? termData.term : `Term ${key}`;
}

/** Term keys, newest first. Unknown ids keep their stored order, after known ones. */
export function sortedTermKeys(data: GradesData | null | undefined): string[] {
	const keys = Object.keys(data?.student_grades || {});
	return keys
		.map((k, i) => ({ k, i, abs: termKeyToAbs(k) }))
		.sort((a, b) => (b.abs ?? -1) - (a.abs ?? -1) || b.i - a.i)
		.map((x) => x.k);
}

/* ---------- Parsed courses ---------- */

export interface Course {
	id: string;
	termKey: string;
	termLabel: string;
	ay: string;
	code: string;
	title: string;
	units: number;
	grade: string;
	removalFrom?: string;
}

/** NSTP, HK and PE aren't in the GWA. PEd and similar codes are. */
export const isPrefixExcluded = isNonGwaCourseCode;

/** Course id the way the extension builds it, so exclusions carry over between the two. */
export const valueId = (v: AmisGradeValue, termKey: string) =>
	String(v.id || `${v.course?.course_code || 'Unknown'}-${termKey}`);

/** Flatten the AMIS structure into one row per course attempt. */
export function parseAMISData(data: GradesData | null | undefined): Course[] {
	const courses: Course[] = [];
	if (!data || !data.student_grades) return courses;
	for (const termKey of sortedTermKeys(data)) {
		const termData = data.student_grades[termKey];
		if (!termData || !Array.isArray(termData.values)) continue;
		const abs = termKeyToAbs(termKey);
		for (const v of termData.values) {
			const code = v.course?.course_code || 'Unknown';
			courses.push({
				id: valueId(v, termKey),
				termKey,
				termLabel: termName(termKey, termData),
				ay: abs != null ? ayOfAbs(abs) : v.grade_term?.ay ? `AY ${v.grade_term.ay}` : 'Unknown year',
				code,
				title: v.course?.title || 'Unknown',
				units: parseInt(String(v.unit_taken ?? '')) || 0,
				grade: gradeText(v.grade),
				removalFrom: v.removalFrom
			});
		}
	}
	return courses;
}

export type Completed = CompletedCourse;
export type GwaResult = GwaCalculation;

export interface Group {
	key: string;
	label: string;
	courses: Course[];
}

/** Group by term or by academic year, newest first. NSTP, HK and PE are left out like the popup did. */
export function groupCourses(courses: Course[], by: 'term' | 'year'): Group[] {
	const groups = new Map<string, Group>();
	courses.forEach((c) => {
		if (isPrefixExcluded(c.code)) return;
		const key = by === 'term' ? c.termKey : c.ay;
		if (!groups.has(key)) groups.set(key, { key, label: by === 'term' ? c.termLabel : c.ay, courses: [] });
		groups.get(key)!.courses.push(c);
	});
	return Array.from(groups.values()); // courses arrive newest term first
}

export type GradeTone = 'excellent' | 'good' | 'passing' | 'failed' | 'satisfactory' | 'other';

export function gradeTone(grade: string): GradeTone {
	if (grade === 'S' || grade === 'P') return 'satisfactory';
	if (grade === 'U' || grade === 'F') return 'failed';
	const n = numericGrade(grade);
	if (n == null) return 'other';
	if (n <= 1.5) return 'excellent';
	if (n <= 2.0) return 'good';
	if (n >= 5) return 'failed';
	return n > 3 ? 'other' : 'passing';
}

export const formatGrade = (grade: string) => {
	const n = numericGrade(grade);
	return n == null ? grade || 'No grade' : n.toFixed(2);
};

/* ---------- Substitutions ---------- */

const up = (s: string) => s.toUpperCase().trim();

/** Passed courses that can stand in for a required course: not required, not a GE, not already used. */
export function substituteOptions(program: Program, completed: Completed[], substitutions: Record<string, string>): Completed[] {
	const unavailable = new Set([...(program.requiredCodes || []), ...Object.values(substitutions)].map(up));
	return completed
		.filter((c) => {
			const code = up(c.code);
			if (unavailable.has(code) || isGECourse(c.code, c.title)) return false;
			unavailable.add(code);
			return true;
		})
		.sort((a, b) => a.code.localeCompare(b.code));
}

/* ---------- Catalog lookups for manual entry ---------- */

export interface CourseOption {
	code: string;
	title: string;
	units: number;
}

/** Every course code we know, from the catalog plus the program checklists. */
export function courseOptions(programs: Program[]): CourseOption[] {
	const map = new Map<string, CourseOption>();
	Object.entries(UPLB_CATALOG).forEach(([code, c]) => map.set(code, { code, title: c.title, units: c.units }));
	programs.forEach((p) =>
		p.majorCourses.forEach((c) => {
			const code = up(c.code);
			if (!map.has(code) && /^[A-Z]{2,6} \d/.test(code)) map.set(code, { code, title: c.title || '', units: Number(c.units) || 3 });
		})
	);
	return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
}
