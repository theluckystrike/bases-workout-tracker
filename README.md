# Bases Workout Tracker

Bases Workout Tracker turns Obsidian Bases `.base` files and plain Markdown workout logs into a local strength and endurance dashboard. You log lifts and cardio sessions in plain text notes, and the plugin computes 1RM estimates, session tonnage, endurance pace, and personal records inside your vault.

<img src="docs/bases-workout-tracker.gif" alt="Bases Workout Tracker walkthrough">

Fitness apps lock your training history behind subscriptions and awkward mobile forms. Bases Workout Tracker keeps every training block in plain Markdown files that you own, sync, and search forever.

## Features

### Strength 1RM and tonnage formulas

<img src="docs/workout-formulas-board.png" alt="Strength 1RM and tonnage board">

Open the workout board from the ribbon icon or command palette, or embed a `bases-workout-tracker` code block inside your training hub note. The parser reads `.base` YAML filters including `file.inFolder`, `file.hasTag`, `program ==`, and `modality ==`.

Write sets in natural Markdown bullets like `- Bench Press: 3x5 @ 100kg (RPE 8)`. The engine converts pounds to kilograms when needed, computes total session volume, and calculates estimated one-rep max values with either the Epley or Brzycki formula. Endurance notes with `distance_km` and `duration_min` frontmatter also calculate average pace in minutes per kilometer.

### Automatic personal record detection

<img src="docs/workout-pr-leaderboard.png" alt="Automatic personal record leaderboard">

Sessions are evaluated chronologically for each lift. Whenever a set exceeds your previous best estimated 1RM for that movement, the session receives a green PR badge and your exercise leaderboard updates automatically.

Run `Create today workout log note` from the command palette to generate a dated note prefilled with YAML frontmatter and starter set lines so logging takes seconds.

### Pro training-cycle CSV and review export

<img src="docs/workout-pro-cycle-csv.png" alt="Pro training-cycle CSV and review export">

The free MIT core handles up to 30 workout sessions and 15 distinct exercises, covering 1RM formulas, volume totals, PR badges, endurance pace, embedded `.base` views, and clipboard Markdown summaries with no account required. NoteMods Pro raises tracking to 2,000 sessions and 250 exercises for multi-year logs.

Pro also writes two training-cycle files straight into your vault. A Markdown training-cycle review prints your exercise progression table and cycle totals, while an RFC-4180 workout CSV exports every set row for spreadsheets and block analysis.

## Install

Install from Obsidian Community Plugins once listed, or install now with BRAT.

1. Install the BRAT community plugin in Obsidian if it isn't installed yet.
2. Open BRAT settings and click Add Beta plugin.
3. Enter `theluckystrike/bases-workout-tracker` and confirm.
4. Turn on Bases Workout Tracker inside Obsidian Settings under Community plugins.

To install manually, download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release and copy them into `<vault>/.obsidian/plugins/bases-workout-tracker/`. Reload Obsidian and enable the plugin.

## Usage

Run `Create today workout log note` from the command palette, or create a workout note manually using this format.

```markdown
---
type: workout
date: 2026-12-03
program: Strength Block
modality: Strength
duration_min: 50
distance_km: 0
---

## Strength sets

- Squat: 3x5 @ 120kg (RPE 8)
- Bench Press: 3x5 @ 90kg (RPE 7.5)
- Barbell Row: 3x8 @ 75kg
```

Add a `bases-workout-tracker` code block inside any note to pin a filtered `.base` dashboard.

```bases-workout-tracker
views:
  - name: "Strength Block"
    filters:
      and:
        - file.inFolder("Workouts")
        - file.hasTag("workout")
        - program == "Strength Block"
```

## Settings

Open Settings and select Bases Workout Tracker to configure your defaults.

- Scope folder sets an optional vault folder such as `Workouts` for scanning and new logs.
- Scope tag filters notes by a single tag without the leading hash.
- Default program sets the program name prefilled in new workout templates.
- 1RM formula switches between Epley and Brzycki calculations.
- Default weight unit sets `kg` or `lb` when omitted, and Export folder chooses where Pro saves reports (default `Workout-Reports`).

## FAQ

### Does Bases Workout Tracker work offline

Yes. All parsing, 1RM math, PR detection, and CSV generation run locally inside Obsidian with zero external fitness servers.

### Can I mix kilograms and pounds in the same vault

Yes. You can tag individual set lines with `kg` or `lb`, and the engine normalizes everything to kilograms for consistent volume and PR comparisons.

## NoteMods Pro

The free MIT core handles 1RM and volume formulas, PR detection, endurance pace, workout templates, embedded `.base` views, and clipboard Markdown summaries for up to 30 sessions and 15 exercises with no account required. NoteMods Pro raises the limit to 2,000 sessions and 250 exercises and writes training-cycle Markdown reviews and RFC-4180 tonnage CSV files into your vault.

NoteMods Pro costs $29 once (Tier 2, next $49, final $79) or $9 a month, and one sponsorship activates Pro across every NoteMods plugin.

- [Sponsor $29 once on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565) for lifetime Tier 2 Pro access.
- [Sponsor $9 a month on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564) for monthly Pro access.

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=bases-workout-tracker&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Bases Workout Tracker makes no network requests. Sign in uses the GitHub device flow. Bases Workout Tracker sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Bases Workout Tracker sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request features in the GitHub repository issues.
