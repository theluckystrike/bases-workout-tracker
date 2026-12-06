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
	const root = container.createDiv({
		cls: 'bwt-root',
		attr: {
			role: 'region',
			'aria-label': `${report.viewName} workout tracker board`,
		},
	});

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
			attr: { role: 'status' },
		});
	}

	const kpiGrid = root.createDiv({
		cls: 'bwt-kpi-grid',
		attr: { role: 'list', 'aria-label': 'Workout summary metrics' },
	});
	const kpis: Array<[string, string]> = [
		['Sessions', String(report.sessionCount)],
		['Total volume', `${report.totalVolumeKg} kg`],
		['Personal records', String(report.totalPrs)],
		['Endurance', `${report.totalDistanceKm} km`],
	];
	for (const [label, value] of kpis) {
		const card = kpiGrid.createDiv({
			cls: 'bwt-kpi-card',
			attr: { role: 'listitem' },
		});
		card.createDiv({ cls: 'bwt-kpi-label', text: label });
		card.createDiv({ cls: 'bwt-kpi-value', text: value });
	}

	if (report.sessions.length === 0) {
		root.createDiv({
			cls: 'bwt-empty',
			text: 'No workout notes matched this view. Create a workout note or adjust your .base filter.',
			attr: { role: 'status' },
		});
		return;
	}

	const sessionList = root.createDiv({
		cls: 'bwt-session-list',
		attr: { role: 'list', 'aria-label': 'Recent workout sessions' },
	});
	for (const session of report.sessions.slice(0, 12)) {
		const card = sessionList.createDiv({
			cls: 'bwt-session-card',
			attr: { role: 'listitem' },
		});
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
		const exSection = root.createDiv({
			cls: 'bwt-exercise-section',
			attr: { role: 'region', 'aria-label': 'Exercise 1RM leaderboard' },
		});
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
	private isClosed = false;
	private boardHost: HTMLElement | null = null;
	private csvHost: HTMLElement | null = null;
	private statusEl: HTMLElement | null = null;
	private csvBtn: HTMLButtonElement | null = null;
	private keydownHandler: ((event: KeyboardEvent) => void) | null = null;

	constructor(app: App, plugin: BasesWorkoutTrackerPlugin) {
		super(app);
		this.plugin = plugin;
	}

	private announce(message: string): void {
		if (this.statusEl) {
			this.statusEl.textContent = message;
		}
	}

	onOpen(): void {
		this.isClosed = false;
		this.plugin.openModals.add(this);
		const { contentEl } = this;
		contentEl.empty();

		const toolbar = contentEl.createDiv({
			cls: 'bwt-toolbar',
			attr: { role: 'toolbar', 'aria-label': 'Workout tracker actions' },
		});

		const newBtn = toolbar.createEl('button', {
			text: 'New workout note',
			attr: { type: 'button', 'aria-label': 'Create today workout log note' },
		});
		newBtn.addEventListener('click', () => {
			void this.plugin.createTodayWorkoutNote().then(() => {
				this.announce('Created today workout log note.');
				return this.refresh();
			});
		});

		const refreshBtn = toolbar.createEl('button', {
			text: 'Refresh',
			attr: { type: 'button', 'aria-label': 'Refresh workout tracker board' },
		});
		refreshBtn.addEventListener('click', () => {
			void this.refresh();
		});

		const copyBtn = toolbar.createEl('button', {
			text: 'Copy summary',
			attr: { type: 'button', 'aria-label': 'Copy workout tracker Markdown summary' },
		});
		copyBtn.addEventListener('click', () => {
			void this.plugin.copyCurrentWorkoutMarkdown().then(() => {
				this.announce('Copied workout summary to clipboard.');
			});
		});

		this.csvBtn = toolbar.createEl('button', {
			text: 'Preview Pro CSV',
			attr: {
				type: 'button',
				'aria-label': 'Toggle training-cycle CSV preview',
				'aria-pressed': String(this.showCsvPreview),
			},
		});
		this.csvBtn.addEventListener('click', () => {
			this.toggleCsvPreview();
		});

		const exportBtn = toolbar.createEl('button', {
			text: 'Export cycle report',
			cls: 'mod-cta',
			attr: { type: 'button', 'aria-label': 'Export training-cycle Markdown and CSV to vault' },
		});
		exportBtn.addEventListener('click', () => {
			void this.plugin.exportTrainingCycleToVault().then(() => {
				this.announce('Training-cycle export finished.');
			});
		});

		const buttons = [newBtn, refreshBtn, copyBtn, this.csvBtn, exportBtn];
		toolbar.addEventListener('keydown', (event: KeyboardEvent) => {
			if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
			const currentIdx = buttons.indexOf(event.target as HTMLButtonElement);
			if (currentIdx === -1) return;
			event.preventDefault();
			const delta = event.key === 'ArrowRight' ? 1 : -1;
			const nextIdx = (currentIdx + delta + buttons.length) % buttons.length;
			buttons[nextIdx]?.focus();
		});

		this.keydownHandler = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey) return;
			const tag = (event.target as HTMLElement | null)?.tagName;
			if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
			if (event.key === 'r' || event.key === 'R') {
				event.preventDefault();
				void this.refresh();
			} else if (event.key === 'c' || event.key === 'C') {
				event.preventDefault();
				this.toggleCsvPreview();
			}
		};
		contentEl.addEventListener('keydown', this.keydownHandler);

		this.statusEl = contentEl.createDiv({
			cls: 'bwt-status',
			attr: { role: 'status', 'aria-live': 'polite' },
		});

		this.boardHost = contentEl.createDiv();
		this.csvHost = contentEl.createDiv();
		void this.refresh();
	}

	private toggleCsvPreview(): void {
		this.showCsvPreview = !this.showCsvPreview;
		this.csvBtn?.setAttribute('aria-pressed', String(this.showCsvPreview));
		if (this.showCsvPreview && !isPro()) {
			proNotice(CSV_PREVIEW_PRO_LEAD);
		}
		this.announce(this.showCsvPreview ? 'CSV preview shown.' : 'CSV preview hidden.');
		void this.refresh();
	}

	async refresh(): Promise<void> {
		if (this.isClosed || !this.boardHost || !this.csvHost) return;
		const report = await this.plugin.evaluateCurrentVault();
		if (this.isClosed || !this.boardHost || !this.csvHost) return;
		if (report.truncated && !isPro()) { proNotice(WORKOUT_SCALE_PRO_LEAD); }
		renderWorkoutBoard(this.boardHost, report);
		this.announce(`Loaded ${report.sessionCount} workout sessions and ${report.totalPrs} personal records.`);

		this.csvHost.empty();
		if (this.showCsvPreview && isPro() && report.trainingCycleCsv) {
			this.csvHost.createEl('h4', { text: 'Training-cycle CSV preview' });
			this.csvHost.createEl('pre', { text: report.trainingCycleCsv });
		}
	}

	onClose(): void {
		this.isClosed = true;
		if (this.keydownHandler) {
			this.contentEl.removeEventListener('keydown', this.keydownHandler);
			this.keydownHandler = null;
		}
		this.boardHost = null;
		this.csvHost = null;
		this.statusEl = null;
		this.csvBtn = null;
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
	}
}
