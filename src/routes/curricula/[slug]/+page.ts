import { error } from '@sveltejs/kit';
import { CHECKLISTS } from '#lib/curriculum.ts';

const ALL = Object.entries(CHECKLISTS).flatMap(([college, list]) =>
	list.map(([name, slug, pages]) => ({ college, name, slug, pages }))
);

export const entries = () => ALL.map(({ slug }) => ({ slug }));

export const load = ({ params }: { params: { slug: string } }) => {
	const checklist = ALL.find((c) => c.slug === params.slug);
	if (!checklist) error(404, 'No checklist by that name');
	return checklist;
};
