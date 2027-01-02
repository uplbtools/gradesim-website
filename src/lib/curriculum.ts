// UPLB curriculum data and helpers, ported from the GradeSim extension
// (extension/src/curriculum.js). The extension kept a "current program" global;
// here every helper takes the program explicitly.

import programsJson from './data/programs.json';
import type { ChecklistCourse } from './scheduler.ts';

export interface Track {
	name: string;
	code: string;
	freeElectiveUnits: number;
	majorElectiveUnits?: number;
}

/** Courses from one pool of a specialization fill these MAJ slots, one each. */
export interface SpecializationPool {
	name: string;
	slots: string[];
	courses: string[];
}

/** A field of specialization or track the catalog lists for a program. */
export interface Specialization {
	name: string;
	source: string;
	note?: string;
	pools?: SpecializationPool[];
	/** Full checklist rows the specialization adds. A row with a slot replaces that MAJ slot. */
	courses?: (ChecklistCourse & { slot?: string })[];
	/** A major's whole checklist, in place of the program's. */
	majorCourses?: ChecklistCourse[];
}

export type SpecializationLabel = 'Major' | 'Specialization' | 'Track' | 'Stream';

export interface Program {
	code: string;
	name: string;
	college: string;
	collegeName: string;
	available: boolean;
	totalUnitsRequired?: number;
	geCoursesRequired?: number;
	hkCoursesRequired?: number;
	nstpCoursesRequired?: number;
	specializationLabel?: SpecializationLabel;
	specializationWhen?: string;
	tracks?: Record<string, Track> | null;
	defaultTrack?: string;
	specializations?: Record<string, Specialization>;
	majorCourses: ChecklistCourse[];
	requiredCodes?: string[];
}

export const UPLB_PROGRAMS = programsJson as unknown as Record<string, Program>;
export const DEFAULT_PROGRAM = 'BSCS';

export const COLLEGES: Record<string, string> = {
	CAS: 'College of Arts and Sciences',
	CAFS: 'College of Agriculture and Food Science',
	CDC: 'College of Development Communication',
	CEAT: 'College of Engineering and Agro-Industrial Technology',
	CEM: 'College of Economics and Management',
	CFNR: 'College of Forestry and Natural Resources',
	CHE: 'College of Human Ecology',
	CVM: 'College of Veterinary Medicine'
};

/** Programs grouped by college, names sorted, for the program picker. Programs with available false show as coming soon. */
export function programsByCollege(): { college: string; name: string; programs: Program[] }[] {
	return Object.entries(COLLEGES)
		.map(([college, name]) => ({
			college,
			name,
			programs: Object.values(UPLB_PROGRAMS)
				.filter((p) => p.college === college)
				.sort((a, b) => a.name.localeCompare(b.name))
		}))
		.filter((g) => g.programs.length);
}

const NON_GWA_PREFIXES = ['NSTP', 'HK', 'PE'];
export const KNOWN_GE_CODES = new Set([
	'ARTS 1',
	'COMM 10',
	'ETHICS 1',
	'HIST 1',
	'HUM 3',
	'KAS 1',
	'KAS 1/HIST 1',
	'KAS 4',
	'MATH 10',
	'PHILARTS 1',
	'PHLO 1',
	'PI 10',
	'PS 21',
	'SAS 1',
	'SCIENCE 10',
	'SCIENCE 11',
	'SOSC 3',
	'STS 1',
	'WIKA 1'
]);

export function normalizeCourseCode(code: unknown): string {
	return String(code ?? '')
		.toUpperCase()
		.replace(/\s+/g, ' ')
		.trim();
}

/** Map each normalized course code to the checklist courses that list it as a prerequisite. */
export function unlockedBy(courses: Pick<ChecklistCourse, 'code' | 'prereqs'>[]): Map<string, string[]> {
	const map = new Map<string, string[]>();
	for (const course of courses) {
		for (const raw of course.prereqs ?? []) {
			const pre = normalizeCourseCode(raw);
			if (!pre) continue;
			const list = map.get(pre) ?? [];
			if (!list.includes(course.code)) list.push(course.code);
			map.set(pre, list);
		}
	}
	return map;
}

export function isNonGwaCourseCode(courseCode: string): boolean {
	const code = normalizeCourseCode(courseCode);
	// Word boundary so PEd and similar majors aren't caught by PE.
	return NON_GWA_PREFIXES.some((prefix) => new RegExp(`^${prefix}\\b`).test(code));
}

export function isGECourse(courseCode: string, courseTitle?: string): boolean {
	if (courseTitle === undefined) {
		courseTitle = courseCode;
		courseCode = '';
	}
	const code = normalizeCourseCode(courseCode);
	const title = String(courseTitle || '').toUpperCase();
	return (
		KNOWN_GE_CODES.has(code) ||
		code === 'GE' ||
		/^GE\s*\d*$/.test(code) ||
		code.includes('GE ELECTIVE') ||
		title.trim().startsWith('(GE)') ||
		/\bGE\s*(ELECTIVE|COURSE|\d)\b/.test(title) ||
		/\bGENERAL EDUCATION\b/.test(title)
	);
}

function defaultSlot(index: number) {
	return { year: Math.floor(index / 2) + 1, sem: index % 2 === 0 ? '1' : '2' };
}

type Slim = Pick<Program, 'majorCourses' | 'geCoursesRequired' | 'hkCoursesRequired' | 'nstpCoursesRequired'>;

export function genericRequirementCourses(program: Partial<Slim> | null | undefined): ChecklistCourse[] {
	const existing = program?.majorCourses || [];
	const countExisting = (predicate: (c: ChecklistCourse) => boolean) => existing.filter(predicate).length;
	const courses: ChecklistCourse[] = [];
	const slots = (
		kind: 'ge' | 'nstp',
		have: number,
		need: number,
		code: string,
		title: string,
		units: number
	) => {
		for (let i = have; i < need; i++) {
			courses.push({ code: `${code} ${i + 1}`, title, units, ...defaultSlot(i), prereqs: [], genericRequirement: kind });
		}
	};
	slots(
		'ge',
		countExisting((c) => isGECourse(c.code, c.title)),
		program?.geCoursesRequired == null ? 9 : program.geCoursesRequired,
		'GE',
		'General Education',
		3
	);
	// HK 11 comes first, then HK 12 once per activity.
	const hkRequired = program?.hkCoursesRequired == null ? 2 : program.hkCoursesRequired;
	for (let i = countExisting((c) => /^(HK|PE)\b/.test(normalizeCourseCode(c.code))); i < hkRequired; i++) {
		courses.push({
			code: i === 0 ? 'HK 11' : i === 1 ? 'HK 12' : `HK 12 (${i})`,
			title: i === 0 ? 'Wellness and Basic Injury Management' : 'Human Kinetics Activities',
			units: 2,
			...defaultSlot(i),
			prereqs: [],
			genericRequirement: 'hk',
			...(i === 0 && { allow: ['HK 11', 'PE 1'] })
		});
	}
	slots(
		'nstp',
		countExisting((c) => normalizeCourseCode(c.code).startsWith('NSTP')),
		program?.nstpCoursesRequired == null ? 2 : program.nstpCoursesRequired,
		'NSTP',
		'National Service Training Program',
		3
	);
	return courses;
}

type WithTracks = Partial<Slim> & Pick<Program, 'tracks' | 'defaultTrack'>;

/** A known track key, else the program's default, else its first track. */
export function resolveTrack(program: WithTracks | null | undefined, track?: string | null): string | null {
	const tracks = program?.tracks;
	if (!tracks) return null;
	if (track && tracks[track]) return track;
	return program.defaultTrack || Object.keys(tracks)[0];
}

/**
 * Required courses for one track. Students take the SP course (CMSC 190) or the
 * thesis course (CMSC 200), never both, so the other track's course is dropped
 * whether or not the checklist row carries a track tag.
 */
export function trackCourses(program: WithTracks | null | undefined, track?: string | null): ChecklistCourse[] {
	const chosen = resolveTrack(program, track);
	const otherCodes = new Set(
		Object.entries(program?.tracks || {})
			.filter(([key]) => key !== chosen)
			.map(([, t]) => normalizeCourseCode(t.code))
	);
	return (program?.majorCourses || []).filter(
		(c) => !(c.track && chosen && c.track !== chosen) && !otherCodes.has(normalizeCourseCode(c.code))
	);
}

/** Free elective slots for the track (CMSC 190 is 18 units, CMSC 200 is 15), 3 units each, hinted into 3rd and 4th year. */
export function freeElectiveCourses(program: WithTracks | null | undefined, track?: string | null): ChecklistCourse[] {
	if (!program?.tracks) return [];
	const courses: ChecklistCourse[] = [];
	for (let left = getFreeElectiveUnits(program, track), i = 0; left > 0; left -= 3, i++) {
		courses.push({
			code: `FE ${i + 1}`,
			title: 'Free Elective',
			units: Math.min(3, left),
			...defaultSlot(4 + (i % 4)),
			prereqs: [],
			genericRequirement: 'elective'
		});
	}
	return courses;
}

/** A known specialization key for the program, else null. */
export function resolveSpecialization(program: Pick<Program, 'specializations'> | null | undefined, key?: string | null): string | null {
	return key && program?.specializations?.[key] ? key : null;
}

export function specializationLabel(program: Pick<Program, 'specializationLabel'> | null | undefined): string {
	return program?.specializationLabel || 'Specialization';
}

export function activeProgramCourses(
	program: Pick<Program, 'majorCourses' | 'specializations'> | null | undefined,
	key?: string | null
): ChecklistCourse[] {
	return applySpecialization(program?.majorCourses || [], program, key);
}

export function detectSpecialization(
	program: Pick<Program, 'majorCourses' | 'specializations'> | null | undefined,
	rows: { code?: string; result?: string }[] | null | undefined
): string | null {
	const specs = program?.specializations;
	if (!specs) return null;
	const base = new Set((program.majorCourses || []).map((c) => normalizeCourseCode(c.code)));
	const counts = new Map<string, number>();
	const byKey: [string, Set<string>][] = [];
	for (const [key, spec] of Object.entries(specs)) {
		const codes = new Set(
			[
				...(spec.pools || []).flatMap((p) => p.courses),
				...(spec.courses || []).map((c) => c.code),
				...(spec.majorCourses || []).map((c) => c.code).filter((c) => !base.has(normalizeCourseCode(c)))
			].map(normalizeCourseCode)
		);
		for (const c of codes) counts.set(c, (counts.get(c) || 0) + 1);
		byKey.push([key, codes]);
	}
	const taken = new Set(
		(rows || [])
			.filter((r) => r && r.code && r.result !== 'failed' && r.result !== 'dropped')
			.map((r) => normalizeCourseCode(r.code!))
	);
	let bestKey: string | null = null;
	let bestScore = 0;
	let tied = false;
	for (const [key, codes] of byKey) {
		let score = 0;
		for (const c of codes) {
			if (counts.get(c) === 1 && taken.has(c)) score++;
		}
		if (score > bestScore) {
			bestKey = key;
			bestScore = score;
			tied = false;
		} else if (score > 0 && score === bestScore) {
			tied = true;
		}
	}
	return bestScore > 0 && !tied ? bestKey : null;
}

/**
 * A specialization fills the program's MAJ slots from its pools. A pool with
 * one course per slot puts those courses in the slots. A pool with more
 * courses than slots keeps the slots and lists the courses as options.
 * Its courses are full rows it adds, or puts in a slot when the row names one.
 * A major with its own majorCourses replaces the checklist.
 */
export function applySpecialization(
	rows: ChecklistCourse[],
	program: Pick<Program, 'specializations'> | null | undefined,
	key?: string | null
): ChecklistCourse[] {
	const spec = key ? program?.specializations?.[key] : undefined;
	if (!spec) return rows;
	if (spec.majorCourses) return spec.majorCourses;
	const bySlot = new Map<string, { pool: SpecializationPool; i: number }>();
	(spec.pools || []).forEach((pool) => pool.slots.forEach((slot, i) => bySlot.set(slot, { pool, i })));
	const toRow = (c: ChecklistCourse & { slot?: string }): ChecklistCourse => {
		const course = { prereqs: [], ...c };
		delete course.slot;
		return course;
	};
	const fixed = new Map((spec.courses || []).filter((c) => c.slot).map((c) => [c.slot!, toRow(c)]));
	return rows
		.map((row) => {
			if (fixed.has(row.code)) return fixed.get(row.code)!;
			const hit = bySlot.get(row.code);
			if (!hit) return row;
			const { pool, i } = hit;
			// Title, prerequisites and offerings come from the catalog.
			if (pool.courses.length === pool.slots.length) {
				return { code: pool.courses[i], title: '', units: row.units, year: row.year, sem: row.sem, prereqs: [] };
			}
			return { ...row, title: `${pool.name}, ${spec.name}`, options: pool.courses };
		})
		.concat((spec.courses || []).filter((c) => !c.slot).map(toRow));
}

export function getPlannerCourses(
	program: (WithTracks & Pick<Program, 'specializations'>) | null | undefined,
	track?: string | null,
	specialization?: string | null
): ChecklistCourse[] {
	return [
		...applySpecialization(trackCourses(program, track), program, specialization),
		...genericRequirementCourses(program),
		...freeElectiveCourses(program, track)
	];
}

type Done = { code?: string; courseCode?: string; title?: string; courseTitle?: string };

export function getCompletedRequirementSlotCodes(
	completedCourses: Done[] | null | undefined,
	program: Partial<Slim> | null | undefined
): Set<string> {
	const slots = genericRequirementCourses(program);
	const done = new Set<string>();
	type Kind = 'ge' | 'hk' | 'nstp';
	const counts: Record<Kind, number> = { ge: 0, hk: 0, nstp: 0 };
	const existingDone: Record<Kind, number> = { ge: 0, hk: 0, nstp: 0 };
	const existing: Record<Kind, Set<string>> = { ge: new Set(), hk: new Set(), nstp: new Set() };

	(program?.majorCourses || []).forEach((course) => {
		const code = normalizeCourseCode(course.code);
		if (isGECourse(code, course.title)) existing.ge.add(code);
		else if (/^(HK|PE)\b/.test(code)) existing.hk.add(code);
		else if (code.startsWith('NSTP')) existing.nstp.add(code);
	});

	(completedCourses || []).forEach((course) => {
		const code = normalizeCourseCode(course.code || course.courseCode);
		const title = course.title || course.courseTitle || '';
		let kind: Kind | null = null;
		if (isGECourse(code, title)) kind = 'ge';
		else if (/^(HK|PE)\b/.test(code)) kind = 'hk';
		else if (code.startsWith('NSTP')) kind = 'nstp';
		if (!kind) return;
		counts[kind]++;
		if (existing[kind].has(code)) existingDone[kind]++;
	});

	(['ge', 'hk', 'nstp'] as Kind[]).forEach((type) => {
		slots
			.filter((course) => course.genericRequirement === type)
			.slice(0, Math.max(0, counts[type] - existingDone[type]))
			.forEach((course) => done.add(normalizeCourseCode(course.code)));
	});

	return done;
}

/**
 * The student's track (SP or thesis) from AMIS rows. Any enrollment counts,
 * including the course being taken now (no grade yet) and a failed attempt.
 * Only a drop or withdrawal doesn't.
 */
export function detectTrack(
	program: Pick<Program, 'tracks'> | null | undefined,
	courses: { code?: string; courseCode?: string; grade?: unknown }[]
): string | null {
	if (!program?.tracks) return null;
	const codes = (courses || [])
		.filter((c) => !['DRP', 'W'].includes(String(c.grade ?? '').toUpperCase().trim()))
		.map((c) => normalizeCourseCode(c.code || c.courseCode));
	// Longest code first, so AAE 200A isn't mistaken for AAE 200.
	const tracks = Object.entries(program.tracks).sort(([, a], [, b]) => b.code.length - a.code.length);
	for (const [key, track] of tracks) {
		const trackCode = normalizeCourseCode(track.code);
		if (codes.some((code) => code.startsWith(trackCode))) return key;
	}
	return null;
}

export function getFreeElectiveUnits(program: WithTracks | null | undefined, track?: string | null): number {
	if (!program?.tracks) return 15;
	return program.tracks[resolveTrack(program, track)!]?.freeElectiveUnits ?? 15;
}

export function countCompletedGE(completedCourses: Done[]): number {
	return completedCourses.filter((c) => isGECourse(c.code || c.courseCode || '', c.title || c.courseTitle || ''))
		.length;
}

/** Whether the planner can trust a program's data, for a rough guide notice. */
export function getProgramDataQuality(programCode: string) {
	const program = UPLB_PROGRAMS[programCode];
	if (!program) return { confident: false, reasons: ["This program isn't in GradeSim yet."] };
	const reasons = program.available ? [] : ['The checklist for this program is incomplete, so the plan may miss courses.'];
	return { confident: reasons.length === 0, reasons };
}

/** Curriculum checklist image slugs (static/curricula) to program codes. */
/**
 * Each program's course codes for other UPLB Tools apps, served at
 * /program-courses.json. An elective entry is a course code or a subject
 * such as MATH, which stands for every course of that subject.
 */
export function programCourses() {
	const base = (code: string) => normalizeCourseCode(code).replace(/ \(\d+\)$/, '');
	const uniq = (codes: string[]) => [...new Set(codes.map(base))].sort();
	return Object.fromEntries(
		Object.values(UPLB_PROGRAMS).map((p) => [
			p.code,
			{
				name: p.name,
				courses: uniq(p.majorCourses.filter((c) => !c.genericRequirement).flatMap((c) => [c.code, ...(c.alt ?? [])])),
				electives: uniq(p.majorCourses.flatMap((c) => c.allow ?? [])),
				specializations: Object.fromEntries(
					Object.entries(p.specializations ?? {}).map(([key, s]) => [
						key,
						{ name: s.name, courses: uniq([...(s.pools ?? []).flatMap((pool) => pool.courses), ...(s.courses ?? []).map((c) => c.code), ...(s.majorCourses ?? []).filter((c) => !p.majorCourses.some((r) => r.code === c.code)).map((c) => c.code)]) }
					])
				)
			}
		])
	);
}

export const CHECKLIST_PROGRAM: Record<string, string> = {
	'BS-Chemistry': 'BSCHEM',
	'BS-Biology': 'BSBIO',
	'BS-Applied-Mathematics': 'BSAPMATH',
	'BS-Applied-Physics': 'BSAPPHY',
	'BS-Mathematics': 'BSMATH',
	'BS-Mathematics-and-Science-Teaching': 'BSMST',
	'BS-Statistics': 'BSSTAT',
	'BA-Communication-Arts': 'BACOMM',
	'BA-Philosophy': 'BAPHILO',
	'BA-Sociology': 'BASOCIO',
	'BS-Agriculture': 'BSAGRI',
	'BS-Agricultural-Biotechnology': 'BSABIO',
	'BS-Food-Science-and-Technology': 'BSFST',
	'BS-Agricultural-and-Applied-Economics': 'BSAAE',
	'BS-Agribusiness-Management-Entrepreneurship': 'BSABME',
	'BS-Economics': 'BSECON',
	'BS-Chemical-Engineering': 'BSCHE',
	'BS-Civil-Engineering': 'BSCE',
	'BS-Electrical-Engineering': 'BSEE',
	'BS-Industrial-Engineering': 'BSIE',
	'BS-Mechanical-Engineering': 'BSME',
	'BS-Forestry': 'BSFOR',
	'BS-Human-Ecology': 'BSHE',
	'BS-Nutrition': 'BSNUTRI',
	'Doctor-of-Veterinary-Medicine': 'DVM',
	'BS-Development-Communication': 'BSDC',
	'BS-Agricultural-Chemistry': 'BSACHEM',
	'BS-Computer-Science': 'BSCS',
	'BS-Accountancy': 'BSACCT',
	'BS-Agricultural-and-Biosystems-Engineering': 'BSABE',
	'BS-Materials-Engineering': 'BSMATE',
	'AA-Sports-Studies': 'AASS',
	'AA-Entrepreneurship': 'AAENTREP',
	'Associate-in-Forestry': 'AAFOR',
	'AS-Development-Communication': 'ASDC'
};

// Checklist images in static/curricula/<college>/<slug>-<page>.png
export const CHECKLISTS: Record<string, [name: string, slug: string, pages: number][]> = {
	CAS: [
		['Associate in Arts (Sports Studies)', 'AA-Sports-Studies', 1],
		['BA Communication Arts', 'BA-Communication-Arts', 2],
		['BA Philosophy', 'BA-Philosophy', 2],
		['BA Sociology', 'BA-Sociology', 2],
		['BS Agricultural Chemistry', 'BS-Agricultural-Chemistry', 2],
		['BS Applied Mathematics', 'BS-Applied-Mathematics', 2],
		['BS Applied Physics', 'BS-Applied-Physics', 2],
		['BS Biology', 'BS-Biology', 2],
		['BS Chemistry', 'BS-Chemistry', 2],
		['BS Computer Science', 'BS-Computer-Science', 1],
		['BS Mathematics', 'BS-Mathematics', 2],
		['BS Mathematics and Science Teaching', 'BS-Mathematics-and-Science-Teaching', 4],
		['BS Statistics', 'BS-Statistics', 2]
	],
	CAFS: [
		['BS Agricultural Biotechnology', 'BS-Agricultural-Biotechnology', 2],
		['BS Agriculture', 'BS-Agriculture', 1],
		['BS Food Science and Technology', 'BS-Food-Science-and-Technology', 2]
	],
	CDC: [
		['Associate of Science in Development Communication', 'AS-Development-Communication', 1],
		['BS Development Communication', 'BS-Development-Communication', 2]
	],
	CEM: [
		['Associate in Arts in Entrepreneurship', 'AA-Entrepreneurship', 1],
		['BS Accountancy', 'BS-Accountancy', 1],
		['BS Agribusiness Management and Entrepreneurship', 'BS-Agribusiness-Management-Entrepreneurship', 2],
		['BS Agricultural and Applied Economics', 'BS-Agricultural-and-Applied-Economics', 2],
		['BS Economics', 'BS-Economics', 2]
	],
	CEAT: [
		['BS Agricultural and Biosystems Engineering', 'BS-Agricultural-and-Biosystems-Engineering', 1],
		['BS Chemical Engineering', 'BS-Chemical-Engineering', 2],
		['BS Civil Engineering', 'BS-Civil-Engineering', 2],
		['BS Electrical Engineering', 'BS-Electrical-Engineering', 1],
		['BS Industrial Engineering', 'BS-Industrial-Engineering', 1],
		['BS Materials Engineering', 'BS-Materials-Engineering', 1],
		['BS Mechanical Engineering', 'BS-Mechanical-Engineering', 1]
	],
	CFNR: [
		['Associate of Science in Forestry', 'Associate-in-Forestry', 1],
		['BS Forestry', 'BS-Forestry', 1]
	],
	CHE: [
		['BS Human Ecology', 'BS-Human-Ecology', 2],
		['BS Nutrition', 'BS-Nutrition', 1]
	],
	CVM: [['Doctor of Veterinary Medicine', 'Doctor-of-Veterinary-Medicine', 1]]
};
