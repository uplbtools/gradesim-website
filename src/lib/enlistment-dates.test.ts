import { expect, test } from 'vitest';
import { upcomingEnlistmentDates } from './enlistment-dates.ts';

const labels = (now: string) => upcomingEnlistmentDates(new Date(now)).map(({ label }) => label);

test('drops each date once it ends in Manila', () => {
	expect(labels('2027-01-08T23:00:00+08:00')[0]).toBe('Preregistration');
	expect(labels('2027-01-09T00:00:00+08:00')[0]).toBe('General registration');
	expect(labels('2027-01-23T00:00:00+08:00')).toEqual([]);
});
