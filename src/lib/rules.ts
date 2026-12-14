// Shared UPLB academic rules module (synced with extension/src/rules.js).
// Single source of truth for GWA, honors GWA, scholar status, Latin honors,
// scholastic standing, and separated academic vs HK/NSTP units.
//
// Sources:
// - UPLB Academic Catalogue, Graduation with Honors (Summa <= 1.20, Magna <= 1.45,
//   Cum Laude <= 1.75; minimum 15 academic units per regular semester).
// - UPLB Academic Catalogue, University & College Scholars (US <= 1.45, CS <= 1.75;
//   minimum 15 academic units, no 4.00, 5.00, or INC).
// - UPLB Academic Catalogue, Scholastic Standing (Warning >= 25%, Probation >= 50%,
//   Dismissal > 75% or two consecutive probations, Permanent Disqualification = 100%).
// - Honor Roll (<= 2.00): college-level practice; unverified university-wide.

export const NON_NUMERIC_GRADES = ['S', 'U', 'INC', 'DRP', 'W', 'P', 'DFG'] as const;
export const SCHOLAR_MIN_UNITS = 15;
export const HONOR_MIN_SEM_UNITS = 15;

export const HONORS = [
	{ key: 'summa', name: 'Summa cum laude', max: 1.2 },
	{ key: 'magna', name: 'Magna cum laude', max: 1.45 },
	{ key: 'cum', name: 'Cum laude', max: 1.75 }
] as const;

export type HonorKey = (typeof HONORS)[number]['key'];
export type HonorInfo = (typeof HONORS)[number];

export const SCHOLAR_TIERS = [
	{ key: 'university', name: 'University Scholar', max: 1.45 },
	{ key: 'college', name: 'College Scholar', max: 1.75 },
	// Unverified university-wide; used by several UPLB colleges.
	{ key: 'honor', name: 'Honor Roll', max: 2.0 }
] as const;

export type ScholarKey = (typeof SCHOLAR_TIERS)[number]['key'];

export interface ScholarResult {
	key: ScholarKey;
	name: string;
	/** Official title when totalUnits >= 15, otherwise "<name> GWA". */
	label: string;
	/** True only when totalUnits >= 15 and there is no fail, 4.00, INC, or hold. */
	qualified: boolean;
}

export type StandingLevel = 'good' | 'warning' | 'probation' | 'dropped' | 'barred';
export type DelinquencyLevel = Exclude<StandingLevel, 'good'>;

export const STANDING_NAMES: Record<StandingLevel, string> = {
	good: 'Good Standing',
	warning: 'Warning',
	probation: 'Probation',
	dropped: 'Dismissal',
	barred: 'Permanent Disqualification'
};

export const STANDING_MESSAGES: Record<DelinquencyLevel, string> = {
	warning: "Under UPLB's rules on scholastic standing, that gets a warning from your Dean.",
	probation: 'That puts you on probation next sem, and your Dean may limit your load. Passing more than half your units next sem lifts it.',
	dropped: "Under UPLB's rules that can drop you from your college. Talk to your College Secretary about readmission.",
	barred: "Under UPLB's rules that can bar you from readmission. Talk to your College Secretary soon."
};

export interface StandingResult {
	label: string;
	abs: number;
	units: number;
	low: number;
	level: StandingLevel;
	name: string;
}

export interface DelinquencyStanding extends StandingResult {
	level: DelinquencyLevel;
}

export interface RuleCourse {
	id?: string | number;
	termKey?: string;
	termId?: string | number;
	termLabel?: string;
	term?: string;
	code?: string;
	courseCode?: string;
	title?: string;
	courseTitle?: string;
	units?: number;
	grade?: string | number | null;
}

export interface CompletedCourse {
	code: string;
	title: string;
	units: number;
	grade: number | 'S';
}

export interface GwaCalculation {
	gwa: number;
	totalUnits: number;
	/** Academic units with a passing grade (1.00 to 3.00). A 4.00 or 5.00 is in the GWA but not passed. */
	passedUnits: number;
	totalCourses: number;
	completedCourses: CompletedCourse[];
	excludedUnits: number;
	excludedCount: number;
}

export interface GroupGwaResult {
	gwa: number;
	totalUnits: number;
	hasFailOrInc: boolean;
	creditedCourses: number;
}

export interface UnitsProgramSpec {
	totalUnitsRequired?: number;
	hkCoursesRequired?: number;
	nstpCoursesRequired?: number;
}

export interface UnitsBreakdown {
	academic: number;
	academicRequired: number;
	hk: number;
	hkRequired: number;
	nstp: number;
	nstpRequired: number;
}

export interface SimpleStandingResult {
	key: string;
	label: string;
	filled: number;
	highlighted: boolean;
}

const NON_GWA_PREFIX = /^(NSTP|HK|PE)\b/i;
const HK_PREFIX = /^(HK|PE)\b/i;
const NSTP_PREFIX = /^NSTP\b/i;

export function normalizeCode(code: unknown): string {
	return String(code ?? '')
		.toUpperCase()
		.replace(/\s+/g, ' ')
		.trim();
}

export function gradeText(g: unknown): string {
	return String(g ?? '').toUpperCase().trim();
}

export function isNonGwaCode(code: unknown): boolean {
	return NON_GWA_PREFIX.test(normalizeCode(code));
}

export function isHkCode(code: unknown): boolean {
	return HK_PREFIX.test(normalizeCode(code));
}

export function isNstpCode(code: unknown): boolean {
	return NSTP_PREFIX.test(normalizeCode(code));
}

/** Numeric grade between 1 and 5, or null. */
export function numericGrade(g: unknown): number | null {
	const s = gradeText(g);
	if ((NON_NUMERIC_GRADES as readonly string[]).includes(s)) return null;
	const n = parseFloat(s);
	return Number.isNaN(n) || n < 1 || n > 5 ? null : n;
}

/**
 * Absolute term number: academic year start * 3 + (0 = 1st sem, 1 = 2nd,
 * 2 = midyear). Handles AMIS term ids (1251 -> AY 2025-26 1st sem) and
 * legacy manual keys ("2019-1").
 */
export function termKeyToAbs(key: string | number | undefined | null): number | null {
	if (key == null) return null;
	let m = String(key).match(/^1(\d\d)([123])$/);
	if (m) return (2000 + Number(m[1])) * 3 + Number(m[2]) - 1;
	m = String(key).match(/^(\d{4})-([123])$/);
	if (m) return Number(m[1]) * 3 + Number(m[2]) - 1;
	return null;
}

const codeOf = (c: RuleCourse) => c.code ?? c.courseCode ?? '';
const titleOf = (c: RuleCourse) => c.title ?? c.courseTitle ?? '';
const termKeyOf = (c: RuleCourse) => String(c.termKey ?? c.termId ?? '');
const termLabelOf = (c: RuleCourse) => c.termLabel ?? c.term ?? termKeyOf(c);
const idOf = (c: RuleCourse) => String(c.id || `${codeOf(c) || 'Unknown'}-${termKeyOf(c)}`);

/**
 * A special problem (190) or thesis (200) is enlisted in parts. The early units
 * get an S, and the final passing grade counts for all of them.
 */
export function carriedGrade(course: RuleCourse, courses: RuleCourse[]): number | null {
	const code = normalizeCode(codeOf(course));
	if (gradeText(course.grade) !== 'S' || !/ (190|200[A-Z]?)$/.test(code)) return null;
	let best: { grade: number; abs: number; idx: number } | null = null;
	courses.forEach((c, idx) => {
		if (normalizeCode(codeOf(c)) !== code) return;
		const g = numericGrade(c.grade);
		if (g == null || g > 3) return;
		const abs = termKeyToAbs(termKeyOf(c)) ?? -1;
		if (!best || abs > best.abs || (abs === best.abs && idx > best.idx)) {
			best = { grade: g, abs, idx };
		}
	});
	return best ? (best as { grade: number }).grade : null;
}

/**
 * Weighted GWA. NSTP, HK and PE never count. Non-numeric grades are skipped
 * (S still counts as completed). Excluded courses are tallied separately.
 */
export function calculateGWA(courses: RuleCourse[], excludedIds: Set<string> = new Set()): GwaCalculation {
	let weighted = 0;
	let totalUnits = 0;
	let passedUnits = 0;
	let totalCourses = 0;
	let excludedUnits = 0;
	let excludedCount = 0;
	const completedCourses: CompletedCourse[] = [];

	courses.forEach((course) => {
		const rawCode = codeOf(course);
		if (isNonGwaCode(rawCode)) return;
		const norm = normalizeCode(rawCode);
		// A 1-unit thesis sem extends the work and adds no credit.
		const rawUnits = Number(course.units) || 0;
		const units = rawUnits === 1 && / 200[A-Z]?$/.test(norm) ? 0 : rawUnits;
		const gText = gradeText(course.grade);
		const carried = carriedGrade(course, courses);
		if (carried == null && (NON_NUMERIC_GRADES as readonly string[]).includes(gText)) {
			if (gText === 'S') completedCourses.push({ code: rawCode, title: titleOf(course), units, grade: 'S' });
			return;
		}
		const grade = carried ?? numericGrade(course.grade);
		if (grade == null || units === 0) return;
		if (excludedIds.has(idOf(course))) {
			excludedUnits += units;
			excludedCount++;
			return;
		}
		weighted += grade * units;
		totalUnits += units;
		totalCourses++;
		// A 4.00 or 5.00 counts in the GWA but doesn't complete the course.
		if (grade <= 3) {
			passedUnits += units;
			completedCourses.push({ code: rawCode, title: titleOf(course), units, grade });
		}
	});

	return {
		gwa: totalUnits > 0 ? weighted / totalUnits : 0,
		totalUnits,
		passedUnits,
		totalCourses,
		completedCourses,
		excludedUnits,
		excludedCount
	};
}

/** Honors GWA: overall GWA with surplus elective rows excluded. */
export function calculateHonorsGWA(
	courses: RuleCourse[],
	surplusRows: { termId?: string; termKey?: string; code: string }[],
	excludedIds: Set<string> = new Set()
): GwaCalculation {
	if (!surplusRows.length) return calculateGWA(courses, excludedIds);
	const skip = new Set(surplusRows.map((r) => `${r.termId ?? r.termKey ?? ''}:${normalizeCode(r.code)}`));
	return calculateGWA(
		courses.filter((c) => !skip.has(`${termKeyOf(c)}:${normalizeCode(codeOf(c))}`)),
		excludedIds
	);
}

/** GWA of one term or year, skipping excluded and non-GWA courses, and whether it has a 5.00, 4.00 or INC. */
export function groupGWA(courses: RuleCourse[], excludedIds: Set<string> = new Set()): GroupGwaResult {
	let weighted = 0;
	let totalUnits = 0;
	let hasFailOrInc = false;
	let creditedCourses = 0;
	courses.forEach((c) => {
		if (excludedIds.has(idOf(c)) || isNonGwaCode(codeOf(c))) return;
		const gText = gradeText(c.grade);
		if (gText === 'INC') hasFailOrInc = true;
		const g = numericGrade(c.grade);
		if (g == null) return;
		if (g > 3) hasFailOrInc = true;
		const units = Number(c.units) || 0;
		if (!units) return;
		weighted += g * units;
		totalUnits += units;
		creditedCourses++;
	});
	return { gwa: totalUnits > 0 ? weighted / totalUnits : 0, totalUnits, hasFailOrInc, creditedCourses };
}

/** Term keys with a failing, 4.00, or INC grade in HK, PE, or NSTP. */
export function scholarHolds(courses: RuleCourse[]): Set<string> {
	return new Set(
		courses
			.filter((c) => {
				if (!isNonGwaCode(codeOf(c))) return false;
				const gText = gradeText(c.grade);
				const n = numericGrade(c.grade);
				return gText === 'INC' || (n != null && n > 3);
			})
			.map((c) => termKeyOf(c))
	);
}

/**
 * Scholar status for one term. University Scholar (<= 1.45), College Scholar
 * (<= 1.75), and Honor Roll (<= 2.00) require >= 15 counted academic units
 * (no prescribed-load logic) and no 4.00, 5.00, INC, or HK/NSTP hold.
 * Below 15 academic units returns a low-unit "<Title> GWA" label with qualified: false.
 */
export function scholarStatus(input: {
	gwa: number;
	totalUnits: number;
	hasFailOrInc?: boolean;
	hasHold?: boolean;
}): ScholarResult | null {
	if (!(input.gwa > 0) || input.hasFailOrInc || input.hasHold) return null;
	const tier = SCHOLAR_TIERS.find((t) => input.gwa <= t.max);
	if (!tier) return null;
	const qualified = input.totalUnits >= SCHOLAR_MIN_UNITS;
	return {
		key: tier.key,
		name: tier.name,
		label: qualified ? tier.name : `${tier.name} GWA`,
		qualified
	};
}

/** Display label for term scholar status, or null. */
export function scholarFor(group: {
	gwa: number;
	totalUnits: number;
	hasFailOrInc?: boolean;
	hasHold?: boolean;
}): string | null {
	return scholarStatus(group)?.label ?? null;
}

/** Latin honor bracket for a GWA (using honors GWA when surplus electives exist). None with zero graded units. */
export function honorFor(gwa: number, totalUnits: number): HonorInfo | null {
	if (!totalUnits || !(gwa > 0)) return null;
	return HONORS.find((h) => gwa <= h.max) ?? null;
}

/** Regular sems before the latest with under 15 academic units (midyears left out). */
export function lightSems(courses: RuleCourse[]): { label: string; abs: number; units: number }[] {
	const sems = new Map<number, { label: string; abs: number; units: number }>();
	courses.forEach((c) => {
		const abs = termKeyToAbs(termKeyOf(c));
		if (abs == null || abs % 3 === 2 || isNonGwaCode(codeOf(c)) || ['DRP', 'W'].includes(gradeText(c.grade))) return;
		const sem = sems.get(abs) ?? { label: termLabelOf(c), abs, units: 0 };
		sem.units += Number(c.units) || 0;
		sems.set(abs, sem);
	});
	return [...sems.values()].sort((a, b) => a.abs - b.abs).slice(0, -1).filter((s) => s.units < HONOR_MIN_SEM_UNITS);
}

/**
 * Full scholastic standing after the latest regular sem (Good Standing, Warning,
 * Probation, Dismissal, or Permanent Disqualification), from the share of academic
 * units with final grades below 3.00 (UPLB Academic Catalogue, Scholastic Standing).
 * Midyears, 4.00, INC, DRP, W, and non-GWA courses are left out.
 * Returns null only when there are no graded academic units in any regular sem.
 */
export function scholasticStanding(courses: RuleCourse[]): StandingResult | null {
	const sems = new Map<number, { label: string; abs: number; units: number; low: number }>();
	courses.forEach((c) => {
		const abs = termKeyToAbs(termKeyOf(c));
		const n = numericGrade(c.grade);
		if (abs == null || abs % 3 === 2 || isNonGwaCode(codeOf(c)) || n == null || n === 4) return;
		const sem = sems.get(abs) ?? { label: termLabelOf(c), abs, units: 0, low: 0 };
		sem.units += Number(c.units) || 0;
		if (n > 3) sem.low += Number(c.units) || 0;
		sems.set(abs, sem);
	});
	const [last, prev] = [...sems.values()].filter((s) => s.units > 0).sort((a, b) => b.abs - a.abs);
	if (!last) return null;
	const share = (s: typeof last) => s.low / s.units;
	const onProbation = !!prev && share(prev) >= 0.5 && share(prev) <= 0.75;
	const p = share(last);
	const level: StandingLevel =
		p === 1
			? 'barred'
			: p > 0.75 || (onProbation && p >= 0.5)
				? 'dropped'
				: p >= 0.5
					? 'probation'
					: p >= 0.25
						? 'warning'
						: 'good';
	return { ...last, level, name: STANDING_NAMES[level] };
}

/** Delinquency standing only (Warning, Probation, Dismissal, Permanent Disqualification), or null when in Good Standing. */
export function standingFor(courses: RuleCourse[]): DelinquencyStanding | null {
	const s = scholasticStanding(courses);
	return s && s.level !== 'good' ? (s as DelinquencyStanding) : null;
}

/**
 * Separate academic units passed/required from HK (2 units/course) and NSTP (3 units/course)
 * so academic requirement totals (e.g. BSABME 137) are never conflated with HK (8) + NSTP (6).
 */
export function unitsBreakdown(
	courses: RuleCourse[],
	program?: UnitsProgramSpec | null,
	excludedIds: Set<string> = new Set()
): UnitsBreakdown {
	const academic = calculateGWA(courses, excludedIds).passedUnits;
	let hk = 0;
	let nstp = 0;
	courses.forEach((c) => {
		const code = codeOf(c);
		const isHk = isHkCode(code);
		const isNstp = !isHk && isNstpCode(code);
		if (!isHk && !isNstp) return;
		const gText = gradeText(c.grade);
		const n = numericGrade(c.grade);
		const passed = gText === 'S' || gText === 'P' || (n != null && n <= 3);
		if (!passed) return;
		const u = Number(c.units) || 0;
		if (isHk) hk += u;
		else nstp += u;
	});
	return {
		academic,
		academicRequired: Number(program?.totalUnitsRequired) || 0,
		hk,
		hkRequired: (Number(program?.hkCoursesRequired) || 0) * 2,
		nstp,
		nstpRequired: (Number(program?.nstpCoursesRequired) || 0) * 3
	};
}

/** Standing label and 5-step bracket tier for a semester or cumulative GWA card. */
export function simpleStanding(
	mode: 'sem' | 'overall',
	gwa: number,
	opts?: { scholar?: string | null; units?: number; hasFailOrInc?: boolean; hasHold?: boolean }
): SimpleStandingResult {
	if (mode === 'sem') {
		const status =
			opts && 'scholar' in opts && opts.scholar === null && opts.hasFailOrInc === undefined && opts.hasHold === undefined
				? null
				: scholarStatus({
						gwa,
						totalUnits: opts?.units ?? 0,
						hasFailOrInc: opts?.hasFailOrInc,
						hasHold: opts?.hasHold
					});
		if (status?.key === 'university') return { key: 'university', label: status.label, filled: 5, highlighted: true };
		if (status?.key === 'college') return { key: 'college', label: status.label, filled: 4, highlighted: true };
		if (status?.key === 'honor') return { key: 'honor', label: status.label, filled: 3, highlighted: true };
		return gwa > 0 && gwa <= 3
			? { key: 'good', label: 'Good Standing', filled: 2, highlighted: false }
			: { key: 'needs-improvement', label: 'Needs Improvement', filled: 1, highlighted: false };
	}
	const honor = honorFor(gwa, opts?.units ?? 1);
	if (honor?.key === 'summa') return { key: 'summa', label: 'Summa cum laude track', filled: 5, highlighted: true };
	if (honor?.key === 'magna') return { key: 'magna', label: 'Magna cum laude track', filled: 4, highlighted: true };
	if (honor?.key === 'cum') return { key: 'cum', label: 'Cum laude track', filled: 3, highlighted: true };
	return gwa > 0 && gwa <= 3.0
		? { key: 'good', label: 'Good standing', filled: 2, highlighted: false }
		: { key: 'keep-going', label: 'Keep going', filled: 1, highlighted: false };
}

/** Active tier key for the academic standing guide scale, from a semester GWA. */
export function standingGuideTier(gwa: number): 'university' | 'college' | 'honor' | 'good' | 'needs-improvement' | null {
	if (!(gwa > 0)) return null;
	const tier = SCHOLAR_TIERS.find((t) => gwa <= t.max);
	if (tier) return tier.key;
	return gwa <= 3 ? 'good' : 'needs-improvement';
}
