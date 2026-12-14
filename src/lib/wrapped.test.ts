import { expect, test } from 'vitest';
import type { Course } from './grades.ts';
import { simpleStanding, wrappedData, wrappedPanels } from './wrapped.ts';

function course(over: Partial<Course> & Pick<Course, 'id' | 'code' | 'grade'>): Course {
	return {
		title: over.code,
		units: 3,
		termKey: '2025-1',
		termLabel: '1st Sem AY 2025-2026',
		ay: 'AY 2025-2026',
		...over
	};
}

test('simpleStanding maps semester scholars, Honor Roll, and overall tracks', () => {
	expect(simpleStanding('sem', 1.35, { scholar: 'University Scholar', units: 15 })).toMatchObject({
		label: 'University Scholar',
		filled: 5,
		highlighted: true
	});
	expect(simpleStanding('sem', 1.65, { scholar: 'College Scholar', units: 15 })).toMatchObject({
		label: 'College Scholar',
		filled: 4,
		highlighted: true
	});
	expect(simpleStanding('sem', 1.9, { scholar: 'Honor Roll', units: 15 })).toMatchObject({
		label: 'Honor Roll',
		filled: 3,
		highlighted: true
	});
	// Below 15 academic units returns low-unit GWA-range label without declaring scholar status.
	expect(simpleStanding('sem', 1.35, { units: 12 })).toMatchObject({
		label: 'University Scholar GWA',
		filled: 5,
		highlighted: true
	});
	// A disqualified semester (fail/INC/hold) has no scholar award.
	expect(simpleStanding('sem', 1.35, { scholar: null, units: 15 })).toMatchObject({
		label: 'Good Standing',
		filled: 2,
		highlighted: false
	});
	expect(simpleStanding('sem', 3.25, { scholar: null, units: 15 })).toMatchObject({
		label: 'Needs Improvement',
		filled: 1,
		highlighted: false
	});

	expect(simpleStanding('overall', 1.15, { units: 30 }).label).toBe('Summa cum laude track');
	expect(simpleStanding('overall', 1.4, { units: 30 }).label).toBe('Magna cum laude track');
	expect(simpleStanding('overall', 1.7, { units: 30 }).label).toBe('Cum laude track');
	expect(simpleStanding('overall', 1.95, { units: 30 }).label).toBe('Good standing');
	expect(simpleStanding('overall', 3.1, { units: 30 }).label).toBe('Keep going');
});

test('wrappedPanels tracks Honor Roll, course counts, and units on sem and overall panels', () => {
	const courses: Course[] = [
		course({ id: '1', code: 'CMSC 11', grade: '1.75' }),
		course({ id: '2', code: 'MATH 27', grade: '2.00' }),
		course({ id: '3', code: 'STS 1', grade: '1.75' }),
		course({ id: '4', code: 'ARTS 1', grade: '2.00' }),
		course({ id: '5', code: 'ENG 10', grade: '2.00' }),
		course({ id: '6', code: 'HK 12', grade: '1.00', units: 2 })
	];
	const d = wrappedData(courses);
	expect(d.totalUnits).toBe(15);
	expect(d.totalCourses).toBe(5);

	const [sem, gwa] = wrappedPanels(courses);
	expect(sem.title).toBe('Honor Roll');
	expect(sem.standing).toBe('Honor Roll');
	expect(sem.filled).toBe(3);
	expect(sem.highlighted).toBe(true);
	expect(sem.units).toBe(15);
	expect(sem.courses).toBe(5);

	expect(gwa.standing).toBe('Good standing');
	expect(gwa.units).toBe(15);
	expect(gwa.courses).toBe(5);
});
