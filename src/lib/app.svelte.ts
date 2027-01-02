// App state. Everything lives in this browser's localStorage under one
// versioned key; nothing is sent anywhere.

import type { ChecklistFix } from './fix.ts';
import { activeProgramCourses, DEFAULT_PROGRAM, detectSpecialization, resolveSpecialization, UPLB_PROGRAMS } from './curriculum.ts';
import { mergeTermKeys, parseAMISData, type GradesData, type SemNo } from './grades.ts';
import { calculateGWA, calculateHonorsGWA, unitsBreakdown } from './rules.ts';
import { moveTerm as moveSavedTerm, type GradesPatch } from './importers.ts';
import { amisCourses, applyRemovals, surplusElectives } from './requirements.ts';
import { calendarAbs, modelFor, planTrack, type CourseStatus, type PlannerOptions, type PlannerInput, type PlanFile } from './planner.ts';

export const STORAGE_KEY = 'gradesim:v1';
export const THEME_KEY = 'gradesim:theme';
const CLEARED_KEY = 'gradesim:cleared';

export interface SemesterDraft {
	ay: number;
	sem: 1 | 2 | 3;
	showCodes: boolean;
	hideUnits?: boolean;
	rows: { id: number; code: string; units: number | string | null; grade: string }[];
}

export function emptySemester(): SemesterDraft {
	const now = calendarAbs();
	return { ay: Math.floor(now / 3), sem: ((now % 3) + 1) as 1 | 2 | 3, showCodes: false, hideUnits: false,
		rows: [1, 2, 3].map((id) => ({ id, code: '', units: 3, grade: '' })) };
}

export interface Saved {
	semesterDraft: SemesterDraft;
	version: 1;
	gradesData: GradesData | null;
	/** Where the grades came from, for the status line. */
	source: 'extension' | 'file' | 'manual' | null;
	/** When the extension last read AMIS for these grades, in ms. */
	fetchedAt: number | null;
	/** A grade was added, changed or removed here since the last import. */
	handEdited: boolean;
	selectedProgram: string;
	/** True once the student, AMIS, a backup, or a deep link explicitly chose the program. */
	programPicked: boolean;
	excludedCourses: string[];
	substitutions: Record<string, string>;
	/** removalKey(termId, code) to pass or fail, for 4.00 grades. */
	removals: Record<string, string>;
	track: string | null;
	/** Program code to the specialization key the student picked. */
	selectedSpecializations: Record<string, string>;
	customCourseStatus: Record<string, CourseStatus>;
	plannerPins: Record<string, number>;
	plannerPetitions: Record<string, true>;
	/** null until the planner first opens and picks a default cap for the program. */
	plannerOptions: PlannerOptions | null;
	/** Program code to the student's own corrections to its checklist. */
	checklistFixes: Record<string, ChecklistFix[]>;
}

export const blank = (): Saved => ({
	semesterDraft: emptySemester(),
	version: 1,
	gradesData: null,
	source: null,
	fetchedAt: null,
	handEdited: false,
	selectedProgram: DEFAULT_PROGRAM,
	programPicked: false,
	excludedCourses: [],
	substitutions: {},
	removals: {},
	track: null,
	selectedSpecializations: {},
	customCourseStatus: {},
	plannerPins: {},
	plannerPetitions: {},
	plannerOptions: null,
	checklistFixes: {}
});

const OLD_HK: Record<string, string> = { 'HK 1': 'HK 11', 'HK 2': 'HK 12', 'HK 3': 'HK 12 (2)', 'HK 4': 'HK 12 (3)' };

function parseSaved(raw: string | null): Saved {
	try {
		const s = raw ? JSON.parse(raw) : null;
		if (s && s.version === 1) {
			const merged = { ...blank(), ...s };
			merged.gradesData = mergeTermKeys(merged.gradesData);
			const d = merged.semesterDraft;
			if (!d || !Number.isInteger(d.ay) || d.ay < 1900 || d.ay > 2200 || ![1, 2, 3].includes(d.sem) || typeof d.showCodes !== 'boolean' || (d.hideUnits !== undefined && typeof d.hideUnits !== 'boolean') || !Array.isArray(d.rows) || d.rows.length > 500 || !d.rows.every((v: SemesterDraft['rows'][number]) => v && Number.isFinite(v.id) && typeof v.code === 'string' && typeof v.grade === 'string' && (typeof v.units === 'number' || typeof v.units === 'string' || v.units === null)) || new Set(d.rows.map((v: SemesterDraft['rows'][number]) => v.id)).size !== d.rows.length) merged.semesterDraft = emptySemester();
			else d.hideUnits ??= false;
			if (!UPLB_PROGRAMS[merged.selectedProgram]) merged.selectedProgram = DEFAULT_PROGRAM;
			// Marks saved on the old HK 1 to HK 4 slots move to HK 11 and HK 12.
			for (const k of ['customCourseStatus', 'plannerPins', 'plannerPetitions'] as const) {
				merged[k] = Object.fromEntries(Object.entries(merged[k] ?? {}).map(([c, v]) => [OLD_HK[c] ?? c, v]));
			}
			return merged;
		}
	} catch {
		/* private mode or bad JSON: start fresh */
	}
	return blank();
}

function read(): Saved {
	try {
		return parseSaved(localStorage.getItem(STORAGE_KEY));
	} catch {
		return blank();
	}
}

class AppState {
	s = $state<Saved>(blank());
	/** False until the saved state has been read in the browser. */
	ready = $state(false);
	/** Planner what-if, not saved (a plan file can carry one). */
	whatif = $state<PlannerInput['whatif']>(null);
	/** Planning a program with no grades, from a ?program= link. Not saved. */
	blank = $state(false);
	/** The first sem of a plan opened from a link, or null. Nothing is saved while one is open. */
	shared = $state<number | null>(null);
	/** True after the user clicks Clear everything in this tab, so the extension doesn't immediately auto-reload. */
	wasCleared = $state(false);
	/** Last JSON string written or read from localStorage, to keep cross-tab sync loop-free. */
	private lastJson = '';

	/** The stored grades with removal exam results applied. */
	grades = $derived(applyRemovals(this.s.gradesData, this.s.removals));
	courses = $derived(parseAMISData(this.grades));
	excluded = $derived(new Set(this.s.excludedCourses));
	gwa = $derived(calculateGWA(this.courses, this.excluded));
	program = $derived(UPLB_PROGRAMS[this.s.selectedProgram] ?? UPLB_PROGRAMS[DEFAULT_PROGRAM]);
	hasData = $derived(this.courses.length > 0);
	detectedSpecialization = $derived(detectSpecialization(this.program, amisCourses(this.grades)));
	specializationAuto = $derived(!(this.program.code in this.s.selectedSpecializations) && !!this.detectedSpecialization);
	specialization = $derived.by(() => {
		const code = this.program.code;
		if (code in this.s.selectedSpecializations) {
			const stored = this.s.selectedSpecializations[code];
			return stored ? resolveSpecialization(this.program, stored) : null;
		}
		return this.detectedSpecialization;
	});
	programCourses = $derived(activeProgramCourses(this.program, this.specialization));
	fixes = $derived(this.s.checklistFixes[this.program.code] ?? []);
	// Saves from before programPicked count as picked when they hold another program.
	needsProgram = $derived(!this.s.programPicked && this.s.selectedProgram === DEFAULT_PROGRAM && this.shared == null);
	model = $derived(this.program.available && !this.needsProgram ? modelFor(this.program.code, planTrack(this.program, this.grades, this.s.track), this.specialization, this.fixes) : null);
	/** Extra electives stay in the GWA but not in the one for Latin honors. */
	surplus = $derived(this.model ? surplusElectives(this.model.courses, amisCourses(this.grades).filter((r) => r.result === 'passed'), this.s.substitutions) : []);
	honorsGwa = $derived(calculateHonorsGWA(this.courses, this.surplus, this.excluded));
	units = $derived(unitsBreakdown(this.courses, this.needsProgram ? null : this.program, this.excluded));

	load() {
		this.s = read();
		this.lastJson = JSON.stringify(this.s);
		try {
			this.wasCleared = sessionStorage.getItem(CLEARED_KEY) === '1';
		} catch {
			/* storage blocked */
		}
		this.ready = true;
	}

	/** Sync changes saved by another open GradeSim tab in real time. */
	syncFromStorage(raw: string | null) {
		if (this.shared != null) return;
		if (raw != null && raw === this.lastJson) return;
		const next = parseSaved(raw);
		this.lastJson = JSON.stringify(next);
		this.s = next;
	}

	persist() {
		if (this.shared != null) return;
		const json = JSON.stringify(this.s);
		if (json === this.lastJson) return;
		this.lastJson = json;
		try {
			localStorage.setItem(STORAGE_KEY, json);
		} catch {
			/* storage full or blocked: the session still works */
		}
	}

	applyGrades(patch: GradesPatch, source: Saved['source']) {
		this.wasCleared = false;
		try {
			sessionStorage.removeItem(CLEARED_KEY);
		} catch {
			/* storage blocked */
		}
		this.s.gradesData = mergeTermKeys(patch.gradesData);
		this.s.source = source;
		this.s.fetchedAt = patch.fetchedAt ?? null;
		this.s.handEdited = false;
		if (patch.selectedProgram) {
			this.s.selectedProgram = patch.selectedProgram;
			this.s.programPicked = true;
		}
		// The extension sends empty ones when it has none.
		const given = (v?: object): v is object => !!v && (source !== 'extension' || Object.keys(v).length > 0);
		if (given(patch.excludedCourses)) this.s.excludedCourses = patch.excludedCourses;
		if (given(patch.substitutions)) this.s.substitutions = patch.substitutions;
		if (given(patch.removals)) this.s.removals = patch.removals;
		if (given(patch.selectedSpecializations)) this.s.selectedSpecializations = patch.selectedSpecializations;
		// A backup file restores the track and the plan. The extension only fills them when they're empty here.
		const s = this.s;
		const empty = ![s.customCourseStatus, s.plannerPins, s.plannerPetitions].some((o) => Object.keys(o).length);
		if (patch.track && (source === 'file' || !s.track)) s.track = patch.track;
		if (patch.plan && (source === 'file' || empty)) Object.assign(s, patch.plan);
	}

	/** Newer grades from the extension. Everything the student chose here stays. */
	refreshGrades(patch: GradesPatch) {
		this.s.gradesData = patch.gradesData;
		this.s.fetchedAt = patch.fetchedAt ?? null;
	}

	/** A grade added, changed or removed by hand. */
	editGrades(data: GradesData) {
		this.wasCleared = false;
		try {
			sessionStorage.removeItem(CLEARED_KEY);
		} catch {
			/* storage blocked */
		}
		this.s.gradesData = data;
		this.s.handEdited = true;
	}

	/** Move a saved semester to a different academic year or semester, carrying exclusions and removal results along. */
	moveTerm(fromTermKey: string, ayStart: number, sem: SemNo) {
		if (!this.s.gradesData) return;
		const { gradesData, toTermKey, idMap } = moveSavedTerm(this.s.gradesData, fromTermKey, ayStart, sem);
		if (toTermKey === fromTermKey) return;
		this.editGrades(gradesData);
		if (Object.keys(idMap).length) {
			this.s.excludedCourses = [...new Set(this.s.excludedCourses.map((id) => idMap[id] ?? id))];
		}
		const prefix = `${fromTermKey}:`;
		if (Object.keys(this.s.removals).some((k) => k.startsWith(prefix))) {
			const nextRemovals: Record<string, string> = {};
			for (const [k, v] of Object.entries(this.s.removals)) {
				nextRemovals[k.startsWith(prefix) ? `${toTermKey}:${k.slice(prefix.length)}` : k] = v;
			}
			this.s.removals = nextRemovals;
		}
	}

	selectProgram(code: string) {
		if (!UPLB_PROGRAMS[code]) return;
		this.s.selectedProgram = code;
		this.s.programPicked = true;
	}

	/** Pick a specialization for the current program, or none with an empty key. */
	setSpecialization(key: string) {
		const all = { ...this.s.selectedSpecializations };
		const code = this.program.code;
		if (key) all[code] = key;
		else if (this.detectedSpecialization) all[code] = '';
		else delete all[code];
		this.s.selectedSpecializations = all;
	}

	/** Save a fix for the current program. It replaces an earlier fix to the same course. */
	setFix(fix: ChecklistFix) {
		this.setFixes([...this.fixes.filter((f) => f.code !== fix.code), fix]);
	}

	setFixes(fixes: ChecklistFix[]) {
		this.s.checklistFixes = { ...this.s.checklistFixes, [this.program.code]: fixes };
	}

	applyPlan(plan: PlanFile) {
		this.s.selectedProgram = plan.program;
		this.s.programPicked = true;
		this.s.customCourseStatus = plan.customCourseStatus;
		this.s.plannerPins = plan.plannerPins;
		this.s.plannerPetitions = plan.plannerPetitions;
		this.s.plannerOptions = plan.plannerOptions;
		this.s.substitutions = plan.substitutions;
		this.whatif = plan.whatif;
	}

	/** Show a plan from a link without touching what's saved here. */
	viewPlan(plan: PlanFile) {
		this.shared = plan.startAbs ?? 0;
		this.s = { ...blank(), track: plan.track ?? null, selectedSpecializations: plan.specialization ? { [plan.program]: plan.specialization } : {} };
		this.applyPlan(plan);
		this.blank = true;
	}

	closeShared() {
		this.whatif = null;
		this.blank = false;
		this.s = read();
		this.shared = null;
	}

	/** Record a removal exam result for a 4.00, or clear it with an empty result. */
	setRemoval(key: string, result: string) {
		const all = { ...this.s.removals };
		if (result) all[key] = result;
		else delete all[key];
		this.s.removals = all;
	}

	toggleExcluded(id: string) {
		const list = this.s.excludedCourses;
		this.s.excludedCourses = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
	}

	clear() {
		this.s = blank();
		this.whatif = null;
		this.wasCleared = true;
		try {
			localStorage.removeItem(STORAGE_KEY);
			sessionStorage.setItem(CLEARED_KEY, '1');
		} catch {
			/* nothing to clear */
		}
	}
}

export const app = new AppState();

/** Save a Blob as a file. Blob plus a download link: works offline, no permission needed. */
export function download(name: string, blob: Blob) {
	const a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.download = name;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
