import { describe, expect, it } from 'vitest';
import {
	buildTrainingCycleCsv,
	buildWorkoutReport,
	computeEstimated1RM,
	computePaceMinPerKm,
	computeSetVolume,
	formatPaceMinPerKm,
	FREE_MAX_EXERCISES,
	FREE_MAX_WORKOUTS,
	generateWorkoutTemplate,
	parseBaseWorkoutConfig,
	parseWorkoutSets,
	toKg,
	type WorkoutSourceNote,
} from '../src/engine';

function makeWorkout(
	date: string,
	body: string,
	props: Record<string, unknown> = {},
	folder = 'Workouts',
	tags: string[] = ['workout'],
): WorkoutSourceNote {
	return {
		path: `${folder}/${date}-Session.md`,
		title: `${date} Session`,
		folder,
		tags,
		properties: { type: 'workout', date, program: 'Strength Block', modality: 'Strength', ...props },
		body,
	};
}

describe('parseBaseWorkoutConfig', () => {
	it('returns defaults for empty yaml', () => {
		const cfg = parseBaseWorkoutConfig('');
		expect(cfg.viewName).toBe('Workout Tracker Board');
		expect(cfg.folder).toBe('');
		expect(cfg.program).toBe('');
	});

	it('extracts view name, folder, tag, program, and modality', () => {
		const cfg = parseBaseWorkoutConfig(`
views:
  - name: "Strength Block"
    filters:
      and:
        - file.inFolder("Workouts/Strength")
        - file.hasTag("workout")
        - program == "Strength Block"
        - modality == "Strength"
`);
		expect(cfg.viewName).toBe('Strength Block');
		expect(cfg.folder).toBe('Workouts/Strength');
		expect(cfg.tag).toBe('workout');
		expect(cfg.program).toBe('Strength Block');
		expect(cfg.modality).toBe('Strength');
	});
});

describe('1RM, volume, unit conversion, and pace helpers', () => {
	it('converts pounds to kilograms accurately', () => {
		expect(toKg(100, 'kg')).toBe(100);
		expect(toKg(220.462, 'lb')).toBeCloseTo(100, 1);
		expect(toKg(0, 'kg')).toBe(0);
	});

	it('computes Epley 1RM for single and multi-rep sets', () => {
		expect(computeEstimated1RM(100, 1, 'epley')).toBe(100);
		expect(computeEstimated1RM(100, 5, 'epley')).toBe(116.7);
		expect(computeEstimated1RM(100, 10, 'epley')).toBe(133.3);
	});

	it('computes Brzycki 1RM and handles invalid inputs', () => {
		expect(computeEstimated1RM(100, 1, 'brzycki')).toBe(100);
		expect(computeEstimated1RM(100, 5, 'brzycki')).toBe(112.5);
		expect(computeEstimated1RM(-10, 5, 'brzycki')).toBe(0);
	});

	it('computes set volume and endurance pace', () => {
		expect(computeSetVolume(3, 5, 100)).toBe(1500);
		expect(computeSetVolume(0, 5, 100)).toBe(0);
		expect(computePaceMinPerKm(45, 10)).toBe(4.5);
		expect(computePaceMinPerKm(30, 0)).toBeNull();
		expect(formatPaceMinPerKm(4.5)).toBe('4:30 min/km');
		expect(formatPaceMinPerKm(4.999)).toBe('5:00 min/km');
		expect(formatPaceMinPerKm(null)).toBeNull();
	});
});

describe('parseWorkoutSets', () => {
	it('parses strength bullets with kg, lb, and RPE', () => {
		const sets = parseWorkoutSets(`
- Bench Press: 3x5 @ 100kg (RPE 8.5)
- Squat 4x6 @ 220 lb
- Non-matching bullet
`);
		expect(sets.length).toBe(2);
		expect(sets[0]?.exercise).toBe('Bench Press');
		expect(sets[0]?.volumeKg).toBe(1500);
		expect(sets[0]?.rpe).toBe(8.5);
		expect(sets[1]?.exercise).toBe('Squat');
		expect(sets[1]?.unit).toBe('lb');
		expect(sets[1]?.weightKg).toBeCloseTo(99.79, 1);
	});

	it('parses completed checklist sets, skips unchecked tasks, and normalizes exercise spacing', () => {
		const sets = parseWorkoutSets(`
- [x] Bench   Press: 4x8 @ 80kgs (RPE: 8)
- [ ] Overhead Press: 3x8 @ 50kg
* [X] Barbell Row 3x10 @ 70 kg
`);
		expect(sets.length).toBe(2);
		expect(sets[0]?.exercise).toBe('Bench Press');
		expect(sets[0]?.rpe).toBe(8);
		expect(sets[1]?.exercise).toBe('Barbell Row');
	});

	it('respects default unit when omitted on a set line', () => {
		const sets = parseWorkoutSets('- Deadlift: 1x5 @ 315', 'epley', 'lb');
		expect(sets[0]?.unit).toBe('lb');
		expect(sets[0]?.weightKg).toBeCloseTo(142.88, 1);
	});
});

describe('buildWorkoutReport', () => {
	it('computes session totals and exercise summaries', () => {
		const report = buildWorkoutReport({
			notes: [makeWorkout('2026-12-03', '- Bench Press: 3x5 @ 100kg\n- Row: 3x8 @ 70kg')],
			referenceDate: '2026-12-03',
		});
		expect(report.sessionCount).toBe(1);
		expect(report.exerciseCount).toBe(2);
		expect(report.totalVolumeKg).toBe(3180);
		expect(report.exercises[0]?.exercise).toBe('Bench Press');
		expect(report.exercises[0]?.bestEst1RmKg).toBe(116.7);
	});

	it('detects PRs chronologically when estimated 1RM improves', () => {
		const report = buildWorkoutReport({
			notes: [
				makeWorkout('2026-12-01', '- Bench Press: 3x5 @ 95kg'),
				makeWorkout('2026-12-03', '- Bench Press: 3x5 @ 100kg'),
				makeWorkout('2026-12-05', '- Bench Press: 3x5 @ 97.5kg'),
			],
			referenceDate: '2026-12-05',
		});
		expect(report.totalPrs).toBe(1);
		expect(report.exercises[0]?.prCount).toBe(1);
		expect(report.exercises[0]?.bestDate).toBe('2026-12-03');
		const prSession = report.sessions.find((s) => s.date === '2026-12-03');
		expect(prSession?.prCount).toBe(1);
	});

	it('tracks endurance sessions with distance and pace', () => {
		const report = buildWorkoutReport({
			notes: [
				makeWorkout('2026-12-02', 'Steady aerobic run', {
					modality: 'Endurance',
					distance_km: 10,
					duration_min: 48,
				}),
			],
			referenceDate: '2026-12-03',
		});
		expect(report.sessionCount).toBe(1);
		expect(report.totalDistanceKm).toBe(10);
		expect(report.sessions[0]?.paceMinPerKm).toBe(4.8);
	});

	it('filters by .base YAML folder, tag, and program', () => {
		const report = buildWorkoutReport({
			notes: [
				makeWorkout('2026-12-01', '- Squat: 3x5 @ 120kg', { program: 'Power' }, 'Workouts/Power', ['workout']),
				makeWorkout('2026-12-02', '- Squat: 3x5 @ 110kg', { program: 'Hypertrophy' }, 'Workouts/Hyper', ['workout']),
			],
			baseYaml: 'views:\n  - name: "Power"\n    filters:\n      and:\n        - file.inFolder("Workouts/Power")\n        - program == "Power"',
			referenceDate: '2026-12-03',
		});
		expect(report.viewName).toBe('Power');
		expect(report.sessionCount).toBe(1);
		expect(report.totalVolumeKg).toBe(1800);
	});

	it('enforces Free session cap and hides Pro exports for Free users', () => {
		const notes: WorkoutSourceNote[] = [];
		for (let i = 1; i <= FREE_MAX_WORKOUTS + 5; i++) {
			const day = String(i).padStart(2, '0');
			notes.push(makeWorkout(`2026-11-${day}`, '- Squat: 3x5 @ 100kg'));
		}
		const report = buildWorkoutReport({ notes, referenceDate: '2026-12-03', isPro: false });
		expect(report.truncated).toBe(true);
		expect(report.sessionCount).toBe(FREE_MAX_WORKOUTS);
		expect(report.trainingCycleCsv).toBe('');
		expect(report.cycleReportMarkdown).toBe('');
	});

	it('enforces Free exercise cap when more than 15 distinct exercises exist', () => {
		const lines = Array.from({ length: FREE_MAX_EXERCISES + 4 }, (_, i) => `- Lift ${i + 1}: 3x5 @ 50kg`).join('\n');
		const report = buildWorkoutReport({
			notes: [makeWorkout('2026-12-03', lines)],
			referenceDate: '2026-12-03',
			isPro: false,
		});
		expect(report.truncated).toBe(true);
		expect(report.exerciseCount).toBe(FREE_MAX_EXERCISES);
	});

	it('produces RFC-4180 CSV and cycle review Markdown for Pro users', () => {
		const report = buildWorkoutReport({
			notes: [
				makeWorkout('2026-12-01', '- Bench Press: 3x5 @ 95kg'),
				makeWorkout('2026-12-03', '- Bench Press: 3x5 @ 100kg'),
			],
			referenceDate: '2026-12-03',
			isPro: true,
		});
		expect(report.trainingCycleCsv).toContain('Date,Session,Program,Modality,Exercise');
		expect(report.trainingCycleCsv).toContain('Bench Press,3,5,100,1500,116.7,yes');
		expect(report.cycleReportMarkdown).toContain('# Workout Tracker Board Training Cycle Review');
		expect(report.cycleReportMarkdown).toContain('| Bench Press | 2 | 6 |');
	});

	it('escapes commas in CSV output properly', () => {
		const csv = buildTrainingCycleCsv([
			{
				path: 'Workouts/a.md',
				title: 'Upper, Heavy',
				date: '2026-12-03',
				program: 'Block A',
				modality: 'Strength',
				durationMin: 45,
				distanceKm: 0,
				paceMinPerKm: null,
				totalSets: 3,
				totalReps: 15,
				totalVolumeKg: 1500,
				prCount: 0,
				sets: [],
			},
		]);
		expect(csv).toContain('"Upper, Heavy"');
	});

	it('generates a clean workout template', () => {
		const tpl = generateWorkoutTemplate({
			date: '2026-12-03',
			program: 'Strength Block',
			modality: 'Strength',
			unit: 'kg',
		});
		expect(tpl).toContain('type: workout');
		expect(tpl).toContain('date: 2026-12-03');
		expect(tpl).toContain('- Squat: 3x5 @ 100kg');
	});
});
