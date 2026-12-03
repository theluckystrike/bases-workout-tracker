import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import type { OneRmFormula, WeightUnit } from './engine';
import type BasesWorkoutTrackerPlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface BasesWorkoutTrackerSettings {
	scopeFolder: string;
	scopeTag: string;
	defaultProgram: string;
	formula: OneRmFormula;
	defaultUnit: WeightUnit;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: BasesWorkoutTrackerSettings = {
	scopeFolder: '',
	scopeTag: '',
	defaultProgram: 'Strength Block',
	formula: 'epley',
	defaultUnit: 'kg',
	exportFolder: 'Workout-Reports',
};

export function normalizeSettings(
	raw: Partial<BasesWorkoutTrackerSettings> | null | undefined,
): BasesWorkoutTrackerSettings {
	const formula: OneRmFormula = raw?.formula === 'brzycki' ? 'brzycki' : 'epley';
	const defaultUnit: WeightUnit = raw?.defaultUnit === 'lb' ? 'lb' : 'kg';
	return {
		scopeFolder: typeof raw?.scopeFolder === 'string' ? raw.scopeFolder.trim() : '',
		scopeTag: typeof raw?.scopeTag === 'string' ? raw.scopeTag.trim().replace(/^#/, '') : '',
		defaultProgram:
			typeof raw?.defaultProgram === 'string' && raw.defaultProgram.trim()
				? raw.defaultProgram.trim()
				: DEFAULT_SETTINGS.defaultProgram,
		formula,
		defaultUnit,
		exportFolder:
			typeof raw?.exportFolder === 'string' && raw.exportFolder.trim()
				? raw.exportFolder.trim()
				: DEFAULT_SETTINGS.exportFolder,
	};
}

export class BasesWorkoutTrackerSettingTab extends PluginSettingTab {
	private plugin: BasesWorkoutTrackerPlugin;

	constructor(app: App, plugin: BasesWorkoutTrackerPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				name: 'Workout tracker defaults',
				items: [
					{
						name: 'Scope folder',
						desc: 'Optional folder path to scan when no .base snippet is supplied.',
						control: { type: 'text', key: 'scopeFolder', placeholder: 'Workouts' },
					},
					{
						name: 'Scope tag',
						desc: 'Optional tag filter without the leading hash.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'workout' },
					},
					{
						name: 'Default program',
						desc: 'Program name prefilled in generated workout log templates.',
						control: { type: 'text', key: 'defaultProgram', placeholder: 'Strength Block' },
					},
					{
						name: '1RM formula',
						desc: 'Choose Epley or Brzycki for estimated one-rep max calculations.',
						control: {
							type: 'dropdown',
							key: 'formula',
							options: { epley: 'Epley', brzycki: 'Brzycki' },
						},
					},
					{
						name: 'Default weight unit',
						desc: 'Unit assumed when a set line omits kg or lb.',
						control: {
							type: 'dropdown',
							key: 'defaultUnit',
							options: { kg: 'Kilograms (kg)', lb: 'Pounds (lb)' },
						},
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes training-cycle Markdown and CSV files.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'Workout-Reports' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		return (this.plugin.settings as unknown as Record<string, unknown>)[key];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const next: Record<string, unknown> = { ...this.plugin.settings, [key]: value };
		this.plugin.settings = normalizeSettings(next);
		await this.plugin.saveSettings();
	}
}
