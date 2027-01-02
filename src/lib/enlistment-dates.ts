// Replace these every term.
const DATES = [
	{
		label: 'Preregistration',
		when: 'Jan 5, 10 AM to Jan 8, 11:59 PM',
		ends: '2027-01-08T23:59:59+08:00',
	},
	{
		label: 'General registration',
		when: 'Jan 12 to 14',
		ends: '2027-01-14T23:59:59+08:00',
	},
	{ label: 'Payment', when: 'Jan 12 to 22', ends: '2027-01-22T23:59:59+08:00' },
	{ label: 'Classes start', when: 'Jan 18', ends: '2027-01-18T23:59:59+08:00' },
	{
		label: 'Change of matriculation',
		when: 'Jan 18 to 22',
		ends: '2027-01-22T23:59:59+08:00',
	},
];

export const upcomingEnlistmentDates = (now: Date) =>
	DATES.filter(({ ends }) => now.getTime() <= Date.parse(ends));
