import { Modal, type App } from 'obsidian';
import {
	formatPaceMinPerKm,
	FREE_MAX_EXERCISES,
	FREE_MAX_WORKOUTS,
	type WorkoutReport,
} from './engine';
import type BasesWorkoutTrackerPlugin from './main';
import {
	CSV_PREVIEW_PRO_LEAD,
	isPro,
	proNotice,
	WORKOUT_SCALE_PRO_LEAD,
} from './pro';

export function renderWorkoutBoard(container: HTMLElement, report: WorkoutReport): void {
	container.empty();
	const root = container.createDiv({ cls: 'bwt-root' });

	const header = root.createDiv({ cls: 'bwt-header' });
	header.createEl('h3', { text: report.viewName, cls: 'bwt-title' });
	header.createSpan({
		text: `Formula: ${report.formula} | ${report.referenceDate}`,
		cls: 'bwt-subtitle',
	});

	if (report.truncated) {
		root.createDiv({
			cls: 'bwt-banner',
			text: `Showing free cap (${FREE_MAX_WORKOUTS} sessions / ${FREE_MAX_EXERCISES} exercises) out of ${report.totalMatched} matched sessions.`,
		});
	}

	const kpiGrid = root.createDiv({ cls: 'bwt-kpi-grid' });
	const kpis: Array<[string, string]> = [
		['Sessions', String(report.sessionCount)],
		['Total volume', `${report.totalVolumeKg} kg`],
		['Personal records', String(report.totalPrs)],
		['Endurance', `${report.totalDistanceKm} km`],
	];
	for (const [label, value] of kpis) {
		const card = kpiGrid.createDiv({ cls: 'bwt-kpi-card' });
		card.createDiv({ cls: 'bwt-kpi-label', text: label });
		card.createDiv({ cls: 'bwt-kpi-value', text: value });
	}

	if (report.sessions.length === 0) {
		root.createDiv({
			cls: 'bwt-empty',
			text: 'No workout notes matched this view. Create a workout note or adjust your .base filter.',
		});
		return;
	}

	const sessionList = root.createDiv({ cls: 'bwt-session-list' });
	for (const session of report.sessions.slice(0, 12)) {
		const card = sessionList.createDiv({ cls: 'bwt-session-card' });
		const top = card.createDiv({ cls: 'bwt-card-top' });
		top.createEl('strong', { text: `${session.date} ${session.title}` });
		const badgeCls = session.prCount > 0 ? 'bwt-badge bwt-badge-pr' : 'bwt-badge bwt-badge-normal';
		top.createSpan({
			cls: badgeCls,
			text: session.prCount > 0 ? `${session.prCount} PR` : session.modality,
		});

		const metaParts = [
			`Program: ${session.program}`,
			`Volume: ${session.totalVolumeKg} kg`,
			`Sets: ${session.totalSets}`,
		];
		if (session.distanceKm > 0) {
			metaParts.push(`Distance: ${session.distanceKm} km`);
		}
		const formattedPace = formatPaceMinPerKm(session.paceMinPerKm);
		if (formattedPace !== null) {
			metaParts.push(`Pace: ${formattedPace}`);
		}
		card.createDiv({ cls: 'bwt-card-meta', text: metaParts.join(' | ') });
	}

	if (report.exercises.length > 0) {
		const exSection = root.createDiv({ cls: 'bwt-exercise-section' });
		exSection.createEl('h4', { text: 'Exercise 1RM leaderboard' });
		for (const ex of report.exercises.slice(0, 10)) {
			const row = exSection.createDiv({ cls: 'bwt-exercise-row' });
			row.createSpan({ text: `${ex.exercise} (${ex.sessions} sessions)` });
			row.createSpan({
				text: `1RM ${ex.bestEst1RmKg} kg | Best ${ex.bestWeightKg} kg | ${ex.prCount} PRs`,
			});
		}
	}
}

export class BasesWorkoutTrackerModal extends Modal {
	private plugin: BasesWorkoutTrackerPlugin;
	private showCsvPreview = false;
	private boardHost: HTMLElement | null = null;
	private csvHost: HTMLElement | null = null;

	constructor(app: App, plugin: BasesWorkoutTrackerPlugin) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		this.plugin.openModals.add(this);
		const { contentEl } = this;
		contentEl.empty();

		const toolbar = contentEl.createDiv({ cls: 'bwt-toolbar' });

		const newBtn = toolbar.createEl('button', { text: 'New workout note' });
		newBtn.addEventListener('click', () => {
			void this.plugin.createTodayWorkoutNote().then(() => this.refresh());
		});

		const copyBtn = toolbar.createEl('button', { text: 'Copy summary' });
		copyBtn.addEventListener('click', () => {
			void this.plugin.copyCurrentWorkoutMarkdown();
		});

		const csvBtn = toolbar.createEl('button', { text: 'Preview Pro CSV' });
		csvBtn.addEventListener('click', () => {
			this.showCsvPreview = !this.showCsvPreview;
			if (this.showCsvPreview && !isPro()) { proNotice(CSV_PREVIEW_PRO_LEAD); }
			void this.refresh();
		});

		const exportBtn = toolbar.createEl('button', { text: 'Export cycle report', cls: 'mod-cta' });
		exportBtn.addEventListener('click', () => {
			void this.plugin.exportTrainingCycleToVault();
		});

		this.boardHost = contentEl.createDiv();
		this.csvHost = contentEl.createDiv();
		void this.refresh();
	}

	async refresh(): Promise<void> {
		if (!this.boardHost || !this.csvHost) return;
		const report = await this.plugin.evaluateCurrentVault();
		if (report.truncated && !isPro()) { proNotice(WORKOUT_SCALE_PRO_LEAD); }
		renderWorkoutBoard(this.boardHost, report);

		this.csvHost.empty();
		if (this.showCsvPreview && isPro() && report.trainingCycleCsv) {
			this.csvHost.createEl('h4', { text: 'Training-cycle CSV preview' });
			this.csvHost.createEl('pre', { text: report.trainingCycleCsv });
		}
	}

	onClose(): void {
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
	}
}
