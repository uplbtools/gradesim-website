import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const SRC_DIR = join(process.cwd(), 'src');
const CHECK_EXT = /\.(svelte|ts|js|css|html)$/;
const INTERPUNCT = /\u00b7|&middot;|&#183;/;

function walk(dir: string, out: string[] = []): string[] {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) walk(full, out);
		else if (CHECK_EXT.test(entry.name) && !entry.name.endsWith('.test.ts')) out.push(full);
	}
	return out;
}

describe('no interpuncts in UI source', () => {
	test('src/ contains zero middle dots', () => {
		const hits: string[] = [];
		for (const file of walk(SRC_DIR)) {
			const lines = readFileSync(file, 'utf8').split(/\r?\n/);
			lines.forEach((line, idx) => {
				if (INTERPUNCT.test(line)) hits.push(`${file}:${idx + 1}: ${line.trim()}`);
			});
		}
		expect(hits).toEqual([]);
	});
});
