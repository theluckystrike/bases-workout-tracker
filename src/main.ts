import { Modal, Notice, Plugin, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	buildWorkoutReport,
	generateWorkoutTemplate,
	type WorkoutReport,
	type WorkoutSourceNote,
} from './engine';
import { BasesWorkoutTrackerModal, renderWorkoutBoard } from './modal';
import {
	bindPro,
	bindWhatPro,
	CYCLE_EXPORT_PRO_LEAD,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	BasesWorkoutTrackerSettingTab,
	DEFAULT_SETTINGS,
	normalizeSettings,
	type BasesWorkoutTrackerSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

const PRO_TICK_MS = 60 * 60 * 1000;

export default class BasesWorkoutTrackerPlugin extends Plugin {
	settings: BasesWorkoutTrackerSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: BasesWorkoutTrackerSettingTab | null = null;
	readonly openModals = new Set<Modal>();

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new BasesWorkoutTrackerSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('dumbbell', 'Open workout tracker board', () => {
			this.openWorkoutModal();
		});

		this.addCommand({
			id: 'open-workout-tracker',
			name: 'Open workout tracker board',
			callback: () => {
				this.openWorkoutModal();
			},
		});

		this.addCommand({
			id: 'create-workout-log-note',
			name: 'Create today workout log note',
			callback: () => {
				void this.createTodayWorkoutNote();
			},
		});

		this.addCommand({
			id: 'copy-workout-summary',
			name: 'Copy workout tracker Markdown summary',
			callback: () => {
				void this.copyCurrentWorkoutMarkdown();
			},
		});

		this.addCommand({
			id: 'export-training-cycle-report',
			name: 'Export training-cycle Markdown and CSV to vault',
			callback: () => {
				void this.exportTrainingCycleToVault();
			},
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => {
				this.openWhatPro();
			},
		});

		this.registerMarkdownCodeBlockProcessor('bases-workout-tracker', async (source, el) => {
			const report = await this.evaluateCurrentVault(source.trim() || undefined);
			renderWorkoutBoard(el, report);
		});

		this.registerInterval(
			window.setInterval(() => {
				void this.pro?.refresh();
			}, PRO_TICK_MS),
		);
	}

	onunload(): void {
		for (const modal of [...this.openModals]) {
			modal.close();
		}
		this.openModals.clear();
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	openWhatPro(): void {
		const modal = openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
		this.openModals.add(modal);
	}

	openWorkoutModal(): void {
		const modal = new BasesWorkoutTrackerModal(this.app, this);
		modal.open();
	}

	async collectWorkoutNotes(): Promise<WorkoutSourceNote[]> {
		const files = this.app.vault.getMarkdownFiles();
		const notes: WorkoutSourceNote[] = [];
		for (const file of files) {
			let body: string;
			try {
				body = await this.app.vault.cachedRead(file);
			} catch {
				continue;
			}
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			const fmTags = Array.isArray(fm.tags)
				? fm.tags.map((t) => String(t).replace(/^#/, ''))
				: typeof fm.tags === 'string'
					? [fm.tags.replace(/^#/, '')]
					: [];
			const inlineTags = (cache?.tags ?? []).map((t) => t.tag.replace(/^#/, ''));
			const folder = file.path.includes('/')
				? file.path.slice(0, file.path.lastIndexOf('/'))
				: '';

			notes.push({
				path: file.path,
				title: file.basename,
				folder,
				tags: [...new Set([...fmTags, ...inlineTags])],
				properties: fm,
				body,
			});
		}
		return notes;
	}

	async evaluateCurrentVault(baseYaml?: string): Promise<WorkoutReport> {
		const notes = await this.collectWorkoutNotes();
		return buildWorkoutReport({
			notes,
			baseYaml,
			scopeFolder: this.settings.scopeFolder,
			scopeTag: this.settings.scopeTag,
			formula: this.settings.formula,
			defaultUnit: this.settings.defaultUnit,
			referenceDate: new Date().toISOString().slice(0, 10),
			isPro: isPro(),
		});
	}

	async createTodayWorkoutNote(): Promise<void> {
		const stamp = new Date().toISOString().slice(0, 10);
		const program = this.settings.defaultProgram || DEFAULT_SETTINGS.defaultProgram;
		const folder = normalizePath(this.settings.scopeFolder || 'Workouts');
		const adapter = this.app.vault.adapter;
		if (!(await adapter.exists(folder))) {
			await this.app.vault.createFolder(folder);
		}
		const safeProg = program.replace(/[^a-zA-Z0-9_-]+/g, '-');
		const filePath = normalizePath(`${folder}/${stamp}-${safeProg}.md`);
		const body = generateWorkoutTemplate({
			date: stamp,
			program,
			modality: 'Strength',
			unit: this.settings.defaultUnit,
		});
		await adapter.write(filePath, body);
		new Notice(`Created workout note at ${filePath}.`);
	}

	async copyCurrentWorkoutMarkdown(): Promise<void> {
		const report = await this.evaluateCurrentVault();
		if (!navigator.clipboard?.writeText) {
			new Notice('Clipboard access is unavailable in this environment.');
			return;
		}
		try {
			await navigator.clipboard.writeText(report.summaryMarkdown);
			new Notice(`Copied workout summary for ${report.sessionCount} sessions.`);
		} catch {
			new Notice('Could not copy workout summary to clipboard.');
		}
	}

	async exportTrainingCycleToVault(): Promise<void> {
		if (!isPro()) { proNotice(CYCLE_EXPORT_PRO_LEAD); return; }
		const report = await this.evaluateCurrentVault();
		const folder = normalizePath(this.settings.exportFolder || DEFAULT_SETTINGS.exportFolder);
		const adapter = this.app.vault.adapter;
		if (!(await adapter.exists(folder))) {
			await this.app.vault.createFolder(folder);
		}
		const stamp = new Date().toISOString().slice(0, 10);
		await adapter.write(
			normalizePath(`${folder}/training-cycle-review-${stamp}.md`),
			report.cycleReportMarkdown,
		);
		await adapter.write(
			normalizePath(`${folder}/training-cycle-${stamp}.csv`),
			report.trainingCycleCsv,
		);
		new Notice(`Exported training-cycle Markdown and CSV files to ${folder}.`);
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<BasesWorkoutTrackerSettings> | null;
		this.settings = normalizeSettings(loaded);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
