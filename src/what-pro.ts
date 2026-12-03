import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { buildWorkoutReport, type WorkoutSourceNote } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_WORKOUTS: WorkoutSourceNote[] = [
	{
		path: 'Workouts/2026-12-01-Upper.md',
		title: '2026-12-01 Upper',
		folder: 'Workouts',
		tags: ['workout'],
		properties: { type: 'workout', date: '2026-12-01', program: 'Strength Block', modality: 'Strength' },
		body: '- Bench Press: 3x5 @ 95kg (RPE 8)\n- Barbell Row: 3x8 @ 70kg',
	},
	{
		path: 'Workouts/2026-12-03-Upper.md',
		title: '2026-12-03 Upper',
		folder: 'Workouts',
		tags: ['workout'],
		properties: { type: 'workout', date: '2026-12-03', program: 'Strength Block', modality: 'Strength' },
		body: '- Bench Press: 3x5 @ 100kg (RPE 8.5)\n- Barbell Row: 3x8 @ 75kg',
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'workout-scale': (el) => {
		demoText(
			el,
			'Track up to 2,000 workout sessions and 250 exercises across multi-year training logs.',
			'Free cap: 30 sessions / 15 exercises | Pro cap: 2,000 sessions / 250 exercises',
		);
	},
	'cycle-csv': (el) => {
		const report = buildWorkoutReport({
			notes: SAMPLE_WORKOUTS,
			referenceDate: '2026-12-03',
			isPro: true,
		});
		demoText(el, 'RFC-4180 training-cycle tonnage and 1RM CSV.', report.trainingCycleCsv);
	},
	'cycle-export': (el) => {
		const report = buildWorkoutReport({
			notes: SAMPLE_WORKOUTS,
			referenceDate: '2026-12-03',
			isPro: true,
		});
		demoText(
			el,
			'Training-cycle Markdown review written directly into your vault.',
			report.cycleReportMarkdown.slice(0, 420),
		);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
