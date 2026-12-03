// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import BasesWorkoutTrackerPlugin from '../src/main';
import { buildWorkoutReport } from '../src/engine';
import { renderWorkoutBoard } from '../src/modal';
import { normalizeSettings } from '../src/settings';
import { MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL, PRO_UI, SPONSORS } from '../src/pro';
import { whatProFeatures } from '../src/what-pro';

const MANIFEST: PluginManifest = {
	id: 'bases-workout-tracker',
	name: 'Bases Workout Tracker',
	version: '1.0.0',
	minAppVersion: '1.13.4',
	description: 'Bases Workout Tracker',
	author: 'Michael Lip',
	isDesktopOnly: false,
};

describe('BasesWorkoutTrackerPlugin', () => {
	it('aligns Pro thresholds and native tier URLs from Day 1', () => {
		expect(SPONSORS.minMonthlyUsd).toBe(9);
		expect(SPONSORS.oneTimeUsd).toBe(29);
		expect(PRO_UI.priceText).toBe('$29 once or $9 a month');
		expect(ONE_TIME_SPONSOR_URL).toContain('tier_id=690565');
		expect(MONTHLY_SPONSOR_URL).toContain('tier_id=690564');
	});

	it('normalizes workout settings safely', () => {
		const s = normalizeSettings({
			scopeFolder: ' Workouts ',
			scopeTag: '#workout',
			defaultProgram: '',
			formula: 'brzycki',
			defaultUnit: 'lb',
			exportFolder: '',
		});
		expect(s.scopeFolder).toBe('Workouts');
		expect(s.scopeTag).toBe('workout');
		expect(s.defaultProgram).toBe('Strength Block');
		expect(s.formula).toBe('brzycki');
		expect(s.defaultUnit).toBe('lb');
		expect(s.exportFolder).toBe('Workout-Reports');
	});

	it('loads and unloads commands and code block processor cleanly', async () => {
		const app = new App();
		const plugin = new BasesWorkoutTrackerPlugin(app, MANIFEST);
		const cmdSpy = vi.spyOn(plugin, 'addCommand');
		const cbSpy = vi.spyOn(plugin, 'registerMarkdownCodeBlockProcessor');
		await plugin.onload();
		expect(cmdSpy).toHaveBeenCalled();
		expect(cbSpy).toHaveBeenCalledWith('bases-workout-tracker', expect.any(Function));
		plugin.onunload();
		expect(plugin.pro).toBeNull();
	});

	it('renders KPI cards, PR badges, and exercise rows into the DOM', () => {
		const report = buildWorkoutReport({
			notes: [
				{
					path: 'Workouts/2026-12-01.md',
					title: '2026-12-01',
					properties: { type: 'workout', date: '2026-12-01' },
					body: '- Bench Press: 3x5 @ 95kg',
				},
				{
					path: 'Workouts/2026-12-03.md',
					title: '2026-12-03',
					properties: { type: 'workout', date: '2026-12-03' },
					body: '- Bench Press: 3x5 @ 100kg',
				},
			],
			referenceDate: '2026-12-03',
		});
		const host = document.createElement('div');
		renderWorkoutBoard(host, report);
		expect(host.querySelectorAll('.bwt-kpi-card').length).toBe(4);
		expect(host.querySelectorAll('.bwt-badge-pr').length).toBe(1);
		expect(host.querySelectorAll('.bwt-exercise-row').length).toBe(1);
	});

	it('renders empty state cleanly when no workouts match', () => {
		const report = buildWorkoutReport({ notes: [], referenceDate: '2026-12-03' });
		const host = document.createElement('div');
		renderWorkoutBoard(host, report);
		expect(host.querySelector('.bwt-empty')).not.toBeNull();
	});

	it('renders What Pro adds demo panels without throwing', () => {
		const features = whatProFeatures();
		expect(features.length).toBe(3);
		for (const f of features) {
			const el = document.createElement('div');
			f.demo(el);
			expect(el.textContent?.length).toBeGreaterThan(10);
		}
	});
});
