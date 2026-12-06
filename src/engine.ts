export type OneRmFormula = 'epley' | 'brzycki';
export type WeightUnit = 'kg' | 'lb';

export interface BaseWorkoutConfig {
	viewName: string;
	folder: string;
	tag: string;
	program: string;
	modality: string;
}

export interface WorkoutSourceNote {
	path: string;
	title: string;
	folder?: string;
	tags?: string[];
	properties?: Record<string, unknown>;
	body: string;
}

export interface WorkoutSetEntry {
	exercise: string;
	sets: number;
	reps: number;
	weight: number;
	unit: WeightUnit;
	weightKg: number;
	volumeKg: number;
	est1RmKg: number;
	rpe: number | null;
	isPr: boolean;
}

export interface WorkoutSessionRecord {
	path: string;
	title: string;
	date: string;
	program: string;
	modality: string;
	durationMin: number;
	distanceKm: number;
	paceMinPerKm: number | null;
	totalSets: number;
	totalReps: number;
	totalVolumeKg: number;
	prCount: number;
	sets: WorkoutSetEntry[];
}

export interface ExerciseSummary {
	exercise: string;
	sessions: number;
	totalSets: number;
	totalVolumeKg: number;
	bestWeightKg: number;
	bestEst1RmKg: number;
	bestDate: string;
	prCount: number;
}

export interface WorkoutReportInput {
	notes: WorkoutSourceNote[];
	baseYaml?: string;
	scopeFolder?: string;
	scopeTag?: string;
	formula?: OneRmFormula;
	defaultUnit?: WeightUnit;
	referenceDate?: string;
	isPro?: boolean;
}

export interface WorkoutReport {
	viewName: string;
	formula: OneRmFormula;
	referenceDate: string;
	isPro: boolean;
	truncated: boolean;
	totalMatched: number;
	sessionCount: number;
	exerciseCount: number;
	totalVolumeKg: number;
	totalDistanceKm: number;
	totalPrs: number;
	sessions: WorkoutSessionRecord[];
	exercises: ExerciseSummary[];
	summaryMarkdown: string;
	cycleReportMarkdown: string;
	trainingCycleCsv: string;
}

export const FREE_MAX_WORKOUTS = 30;
export const FREE_MAX_EXERCISES = 15;
export const PRO_MAX_WORKOUTS = 2000;
export const PRO_MAX_EXERCISES = 250;

const LB_TO_KG = 0.45359237;

function round1(n: number): number {
	return Math.round(n * 10) / 10;
}

function round2(n: number): number {
	return Math.round(n * 100) / 100;
}

export function toKg(weight: number, unit: WeightUnit): number {
	if (!Number.isFinite(weight) || weight <= 0) return 0;
	return unit === 'lb' ? round2(weight * LB_TO_KG) : round2(weight);
}

export function computeEstimated1RM(
	weightKg: number,
	reps: number,
	formula: OneRmFormula = 'epley',
): number {
	if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(reps) || reps <= 0) {
		return 0;
	}
	if (reps === 1) return round1(weightKg);
	if (formula === 'brzycki') {
		const capped = Math.min(reps, 36);
		return round1(weightKg * (36 / (37 - capped)));
	}
	return round1(weightKg * (1 + reps / 30));
}

export function computeSetVolume(sets: number, reps: number, weightKg: number): number {
	if (sets <= 0 || reps <= 0 || weightKg <= 0) return 0;
	return round1(sets * reps * weightKg);
}

export function computePaceMinPerKm(durationMin: number, distanceKm: number): number | null {
	if (!Number.isFinite(durationMin) || !Number.isFinite(distanceKm) || durationMin <= 0 || distanceKm <= 0) {
		return null;
	}
	return round2(durationMin / distanceKm);
}

export function formatPaceMinPerKm(paceMinPerKm: number | null): string | null {
	if (paceMinPerKm === null || !Number.isFinite(paceMinPerKm) || paceMinPerKm <= 0) {
		return null;
	}
	const totalSeconds = Math.round(paceMinPerKm * 60);
	const mins = Math.floor(totalSeconds / 60);
	const secs = totalSeconds % 60;
	return `${mins}:${String(secs).padStart(2, '0')} min/km`;
}

export function parseBaseWorkoutConfig(yaml: string | undefined): BaseWorkoutConfig {
	const cfg: BaseWorkoutConfig = {
		viewName: 'Workout Tracker Board',
		folder: '',
		tag: '',
		program: '',
		modality: '',
	};
	if (!yaml || !yaml.trim()) return cfg;

	const nameMatch = yaml.match(/^\s*-\s*name:\s*["']?([^"'\n]+)["']?/m);
	if (nameMatch?.[1]) cfg.viewName = nameMatch[1].trim();

	const folderMatch = yaml.match(/file\.inFolder\(\s*["']([^"']+)["']\s*\)/);
	if (folderMatch?.[1]) cfg.folder = folderMatch[1].trim();

	const tagMatch = yaml.match(/file\.hasTag\(\s*["']#?([^"']+)["']\s*\)/);
	if (tagMatch?.[1]) cfg.tag = tagMatch[1].trim();

	const progMatch = yaml.match(/program\s*==\s*["']([^"']+)["']/);
	if (progMatch?.[1]) cfg.program = progMatch[1].trim();

	const modMatch = yaml.match(/modality\s*==\s*["']([^"']+)["']/);
	if (modMatch?.[1]) cfg.modality = modMatch[1].trim();

	return cfg;
}

export function parseWorkoutSets(
	body: string,
	formula: OneRmFormula = 'epley',
	defaultUnit: WeightUnit = 'kg',
): WorkoutSetEntry[] {
	const results: WorkoutSetEntry[] = [];
	const lines = body.split(/\r?\n/);

	const uncheckedTaskRegex = /^\s*[-*]\s+\[\s\]\s+/;
	const setRegex =
		/^\s*[-*]\s+(?:\[[xX]\]\s+)?([^:@|]+?)(?::|\s+)\s*(\d+)\s*[xX×]\s*(\d+)\s*(?:@|at)\s*(\d+(?:\.\d+)?)\s*(kgs?|lbs?)?(?:\s*\(?RPE:?\s*(\d+(?:\.\d+)?)\)?)?/i;

	for (const line of lines) {
		if (uncheckedTaskRegex.test(line)) continue;
		const m = line.match(setRegex);
		if (!m) continue;
		const exercise = (m[1] ?? '').trim().replace(/\s+/g, ' ');
		const sets = Number(m[2] ?? 0);
		const reps = Number(m[3] ?? 0);
		const weight = Number(m[4] ?? 0);
		const rawUnit = (m[5] ?? defaultUnit).toLowerCase();
		const unit: WeightUnit = rawUnit.startsWith('lb') ? 'lb' : 'kg';
		const rpe = m[6] ? Number(m[6]) : null;
		if (!exercise || sets <= 0 || reps <= 0 || weight <= 0) continue;

		const weightKg = toKg(weight, unit);
		const volumeKg = computeSetVolume(sets, reps, weightKg);
		const est1RmKg = computeEstimated1RM(weightKg, reps, formula);

		results.push({
			exercise,
			sets,
			reps,
			weight,
			unit,
			weightKg,
			volumeKg,
			est1RmKg,
			rpe: rpe !== null && Number.isFinite(rpe) ? rpe : null,
			isPr: false,
		});
	}

	return results;
}

function csvEscape(val: string | number): string {
	const str = String(val);
	if (/[",\r\n]/.test(str)) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

export function buildTrainingCycleCsv(sessions: WorkoutSessionRecord[]): string {
	const header = [
		'Date',
		'Session',
		'Program',
		'Modality',
		'Exercise',
		'Sets',
		'Reps',
		'WeightKg',
		'VolumeKg',
		'Est1RMKg',
		'PR',
		'DistanceKm',
		'DurationMin',
	].join(',');

	const rows: string[] = [header];
	for (const s of sessions) {
		if (s.sets.length === 0) {
			rows.push(
				[
					s.date,
					s.title,
					s.program,
					s.modality,
					'',
					0,
					0,
					0,
					0,
					0,
					'no',
					s.distanceKm,
					s.durationMin,
				]
					.map(csvEscape)
					.join(','),
			);
			continue;
		}
		for (const st of s.sets) {
			rows.push(
				[
					s.date,
					s.title,
					s.program,
					s.modality,
					st.exercise,
					st.sets,
					st.reps,
					st.weightKg,
					st.volumeKg,
					st.est1RmKg,
					st.isPr ? 'yes' : 'no',
					s.distanceKm,
					s.durationMin,
				]
					.map(csvEscape)
					.join(','),
			);
		}
	}
	return rows.join('\r\n');
}

export function generateWorkoutTemplate(opts: {
	date: string;
	program: string;
	modality: string;
	unit: WeightUnit;
}): string {
	return [
		'---',
		'type: workout',
		`date: ${opts.date}`,
		`program: ${opts.program}`,
		`modality: ${opts.modality}`,
		'duration_min: 45',
		'distance_km: 0',
		'tags:',
		'  - workout',
		'---',
		'',
		'## Strength sets',
		'',
		`- Squat: 3x5 @ 100${opts.unit} (RPE 8)`,
		`- Bench Press: 3x5 @ 75${opts.unit} (RPE 7.5)`,
		`- Barbell Row: 3x8 @ 65${opts.unit}`,
		'',
		'## Notes',
		'',
		'- Warmup felt smooth and bar speed stayed consistent.',
		'',
	].join('\n');
}

function asString(v: unknown, fallback = ''): string {
	return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}

function asNumber(v: unknown, fallback = 0): number {
	const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
	return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function buildWorkoutReport(input: WorkoutReportInput): WorkoutReport {
	const cfg = parseBaseWorkoutConfig(input.baseYaml);
	const formula: OneRmFormula = input.formula ?? 'epley';
	const defaultUnit: WeightUnit = input.defaultUnit ?? 'kg';
	const referenceDate = input.referenceDate ?? new Date().toISOString().slice(0, 10);
	const isPro = Boolean(input.isPro);

	const folderScope = (cfg.folder || input.scopeFolder || '').replace(/^\/+|\/+$/g, '');
	const tagScope = (cfg.tag || input.scopeTag || '').replace(/^#/, '').toLowerCase();
	const programScope = cfg.program.toLowerCase();
	const modalityScope = cfg.modality.toLowerCase();

	const matched: WorkoutSessionRecord[] = [];
	for (const note of input.notes) {
		const props = note.properties ?? {};
		const noteType = asString(props.type).toLowerCase();
		const tags = (note.tags ?? []).map((t) => t.replace(/^#/, '').toLowerCase());
		const folder = (note.folder ?? '').replace(/^\/+|\/+$/g, '');

		if (folderScope && folder !== folderScope && !folder.startsWith(`${folderScope}/`)) {
			continue;
		}
		if (tagScope && !tags.includes(tagScope)) {
			continue;
		}

		const parsedSets = parseWorkoutSets(note.body, formula, defaultUnit);
		const distanceKm = asNumber(props.distance_km, 0);
		const durationMin = asNumber(props.duration_min, 0);

		const isWorkoutNote =
			noteType === 'workout' ||
			tags.includes('workout') ||
			parsedSets.length > 0 ||
			distanceKm > 0;
		if (!isWorkoutNote) continue;

		const program = asString(props.program, 'General');
		const modality = asString(props.modality, distanceKm > 0 && parsedSets.length === 0 ? 'Endurance' : 'Strength');
		if (programScope && program.toLowerCase() !== programScope) continue;
		if (modalityScope && modality.toLowerCase() !== modalityScope) continue;

		const dateMatch = note.title.match(/(\d{4}-\d{2}-\d{2})/) ?? note.path.match(/(\d{4}-\d{2}-\d{2})/);
		const date = asString(props.date, dateMatch?.[1] ?? referenceDate);

		const totalSets = parsedSets.reduce((acc, s) => acc + s.sets, 0);
		const totalReps = parsedSets.reduce((acc, s) => acc + s.sets * s.reps, 0);
		const totalVolumeKg = round1(parsedSets.reduce((acc, s) => acc + s.volumeKg, 0));
		const paceMinPerKm = computePaceMinPerKm(durationMin, distanceKm);

		matched.push({
			path: note.path,
			title: note.title,
			date,
			program,
			modality,
			durationMin,
			distanceKm: round2(distanceKm),
			paceMinPerKm,
			totalSets,
			totalReps,
			totalVolumeKg,
			prCount: 0,
			sets: parsedSets,
		});
	}

	matched.sort((a, b) => a.date.localeCompare(b.date) || a.path.localeCompare(b.path));

	const maxSessions = isPro ? PRO_MAX_WORKOUTS : FREE_MAX_WORKOUTS;
	const maxExercises = isPro ? PRO_MAX_EXERCISES : FREE_MAX_EXERCISES;

	const totalMatched = matched.length;
	let truncated = totalMatched > maxSessions;
	const cappedSessions = matched.slice(-maxSessions);

	const bestByExercise = new Map<string, number>();
	const exerciseMap = new Map<string, ExerciseSummary>();

	for (const session of cappedSessions) {
		let sessionPrs = 0;
		const seenInSession = new Set<string>();
		for (const st of session.sets) {
			const key = st.exercise.toLowerCase();
			if (!exerciseMap.has(key) && exerciseMap.size >= maxExercises) {
				truncated = true;
				continue;
			}
			const prevBest = bestByExercise.get(key);
			if (prevBest !== undefined && st.est1RmKg > prevBest) {
				st.isPr = true;
				sessionPrs += 1;
			}
			if (prevBest === undefined || st.est1RmKg > prevBest) {
				bestByExercise.set(key, st.est1RmKg);
			}

			let summary = exerciseMap.get(key);
			if (!summary) {
				summary = {
					exercise: st.exercise,
					sessions: 0,
					totalSets: 0,
					totalVolumeKg: 0,
					bestWeightKg: 0,
					bestEst1RmKg: 0,
					bestDate: session.date,
					prCount: 0,
				};
				exerciseMap.set(key, summary);
			}
			if (!seenInSession.has(key)) {
				summary.sessions += 1;
				seenInSession.add(key);
			}
			summary.totalSets += st.sets;
			summary.totalVolumeKg = round1(summary.totalVolumeKg + st.volumeKg);
			if (st.weightKg > summary.bestWeightKg) {
				summary.bestWeightKg = st.weightKg;
			}
			if (st.est1RmKg > summary.bestEst1RmKg) {
				summary.bestEst1RmKg = st.est1RmKg;
				summary.bestDate = session.date;
			}
			if (st.isPr) {
				summary.prCount += 1;
			}
		}
		session.prCount = sessionPrs;
	}

	const orderedSessions = [...cappedSessions].reverse();
	const exercises = [...exerciseMap.values()].sort(
		(a, b) => b.bestEst1RmKg - a.bestEst1RmKg || a.exercise.localeCompare(b.exercise),
	);

	const totalVolumeKg = round1(orderedSessions.reduce((acc, s) => acc + s.totalVolumeKg, 0));
	const totalDistanceKm = round2(orderedSessions.reduce((acc, s) => acc + s.distanceKm, 0));
	const totalPrs = orderedSessions.reduce((acc, s) => acc + s.prCount, 0);

	const summaryLines = [
		`# ${cfg.viewName}`,
		'',
		`Snapshot date: ${referenceDate} | Formula: ${formula} | Sessions: ${orderedSessions.length} | Exercises: ${exercises.length} | Volume: ${totalVolumeKg} kg | PRs: ${totalPrs} | Distance: ${totalDistanceKm} km`,
	];
	if (exercises.length > 0) {
		summaryLines.push('', '## Exercise 1RM leaderboard', '');
		for (const ex of exercises.slice(0, 10)) {
			summaryLines.push(
				`- ${ex.exercise}: est 1RM ${ex.bestEst1RmKg} kg, best load ${ex.bestWeightKg} kg, volume ${ex.totalVolumeKg} kg (${ex.prCount} PRs)`,
			);
		}
	}
	const summaryMarkdown = summaryLines.join('\n');

	let trainingCycleCsv = '';
	let cycleReportMarkdown = '';
	if (isPro) {
		trainingCycleCsv = buildTrainingCycleCsv(cappedSessions);
		const reportLines = [
			`# ${cfg.viewName} Training Cycle Review`,
			'',
			`Generated on ${referenceDate} using the ${formula} 1RM formula.`,
			'',
			`- Sessions logged: ${orderedSessions.length}`,
			`- Distinct exercises: ${exercises.length}`,
			`- Total strength tonnage: ${totalVolumeKg} kg`,
			`- Personal records hit: ${totalPrs}`,
			`- Endurance distance: ${totalDistanceKm} km`,
			'',
			'## Exercise progression',
			'',
			'| Exercise | Sessions | Total sets | Total volume (kg) | Best 1RM (kg) | PRs |',
			'| --- | ---: | ---: | ---: | ---: | ---: |',
		];
		for (const ex of exercises) {
			reportLines.push(
				`| ${ex.exercise} | ${ex.sessions} | ${ex.totalSets} | ${ex.totalVolumeKg} | ${ex.bestEst1RmKg} | ${ex.prCount} |`,
			);
		}
		cycleReportMarkdown = reportLines.join('\n');
	}

	return {
		viewName: cfg.viewName,
		formula,
		referenceDate,
		isPro,
		truncated,
		totalMatched,
		sessionCount: orderedSessions.length,
		exerciseCount: exercises.length,
		totalVolumeKg,
		totalDistanceKm,
		totalPrs,
		sessions: orderedSessions,
		exercises,
		summaryMarkdown,
		cycleReportMarkdown,
		trainingCycleCsv,
	};
}
