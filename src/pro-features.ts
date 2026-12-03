import type { WhatProFeature } from './license/github-obsidian';

export const PRO_FEATURES: WhatProFeature[] = [
	{
		id: 'workout-scale',
		line: 'Track up to 2,000 workout sessions and 250 exercises instead of the 30-session / 15-exercise free cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (report.truncated && !isPro()) { proNotice(WORKOUT_SCALE_PRO_LEAD); }',
		},
	},
	{
		id: 'cycle-csv',
		line: 'Preview RFC-4180 training-cycle tonnage and 1RM progression tables inside the board.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.showCsvPreview && !isPro()) { proNotice(CSV_PREVIEW_PRO_LEAD); }',
		},
	},
	{
		id: 'cycle-export',
		line: 'Write training-cycle Markdown reviews and RFC-4180 workout CSV files directly into your vault.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(CYCLE_EXPORT_PRO_LEAD); return; }',
		},
	},
];
