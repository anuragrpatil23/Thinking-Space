// The settings the page keeps in its own storage (localStorage), which nothing
// outside the page can read or write. An agent changes one through the queue in
// settingsQueueCoreBlock.ts. This is the list of their names and what each may
// be; how the page reads and sets each is pageSettingsOrch.ts, and
// tests/pageSettings.test.ts holds the two to the same names.
//
// Pure, and shared by main, the page and `thinkspc`. No secret is ever listed:
// main keeps and passes on only the names here.

import { checkHexColourBlock, textKindBlock, wordListKindBlock, type SettingKindBlock } from './settingValueBlock';

export interface PageSettingBlock {
  /** The page of Settings it is on (settingsPagesBlock.ts), and its row's words there. */
  page: string;
  label: string;
  kind: SettingKindBlock;
  /** What a running app needs before it shows; left out when it shows at once. */
  needs?: string;
}

const onOff: SettingKindBlock = { type: 'switch' };
const thinks: SettingKindBlock = { type: 'choice', values: ['usual', 'yes', 'no'] };
const PROVIDERS = 'opensource-ai|claude|openai-codex|azure-gpt';
const MODEL = `(?:${PROVIDERS})(?:/\\S(?:.{0,198}\\S)?)?`;
const modelSays = `an AI, or an AI and its model: ${PROVIDERS.split('|').join(', ')}, or claude/<model>`;
const areaModel = textKindBlock(`same, or ${modelSays}`, 230, new RegExp(`^(?:same|${MODEL})$`));
const address = (item: string) => {
  if (!/^\/[\w./-]{0,200}$/.test(item)) throw new Error('A place on the side rail is written as its address, such as /reading.');
  return item;
};
const reopen = 'open the note again';

export const PAGE_SETTINGS_BLOCK: Readonly<Record<string, PageSettingBlock>> = {
  'appearance.mode': { page: 'appearance', label: 'Light or dark', kind: { type: 'choice', values: ['light', 'dark', 'auto'] } },
  'appearance.theme': { page: 'appearance', label: 'Theme', kind: { type: 'choice', values: ['classic', 'kraft', 'ink', 'moon'] } },
  'appearance.region': { page: 'appearance', label: 'Dates and numbers', kind: { type: 'choice', values: ['auto', 'en-IN', 'en-GB', 'en-US', 'en-AU', 'en-CA', 'de-DE', 'fr-FR'] }, needs: 'a restart for the system date pickers' },
  'appearance.dayStyle': { page: 'appearance', label: 'Dates in tables and files', kind: { type: 'choice', values: ['plain', 'figures'] } },
  'appearance.textSize': { page: 'appearance', label: 'Text size', kind: { type: 'choice', values: ['device', 'small', 'default', 'large', 'larger', 'largest'] } },
  'appearance.pinchMagnify': { page: 'appearance', label: 'Pinch to magnify', kind: onOff },

  'writing.font': { page: 'writing', label: 'Font', kind: { type: 'choice', values: ['sans', 'serif', 'mono'] }, needs: reopen },
  'writing.textSize': { page: 'writing', label: 'Note text size', kind: { type: 'number', min: 12, max: 24, step: 1 }, needs: reopen },
  'writing.noteInMiddle': { page: 'writing', label: 'Note width', kind: onOff },
  'writing.noteWidth': { page: 'writing', label: 'Widest text', kind: { type: 'number', min: 480, max: 1200, step: 20 } },
  'writing.livePreview': { page: 'writing', label: 'Show formatting as you type', kind: onOff, needs: reopen },
  'writing.keepSpacing': { page: 'writing', label: 'Keep my spacing', kind: onOff, needs: reopen },
  'writing.keepScreenOn': { page: 'writing', label: 'Keep the screen on', kind: onOff },

  'home.opensOn': { page: 'home', label: 'Home opens on', kind: { type: 'choice', values: ['auto', 'dashboard', 'canvas'] } },

  'rail.names': { page: 'navigation', label: 'Show names under the icons', kind: onOff },
  'rail.home': { page: 'navigation', label: 'Home sits at the', kind: { type: 'choice', values: ['top', 'bottom'] } },
  'rail.order': { page: 'navigation', label: 'What is on it', kind: wordListKindBlock('addresses in the order wanted; the rest follow', address) },
  'rail.hidden': { page: 'navigation', label: 'What is on it', kind: wordListKindBlock('addresses left off the rail', address) },

  'files.numbers': { page: 'explorer', label: 'Number what is in the open folder', kind: onOff },
  'files.way': { page: 'explorer', label: 'Show the way to the open folder', kind: onOff },

  'activity.colourBy': { page: 'ai_activity', label: 'Colour days by', kind: { type: 'choice', values: ['time', 'kind'] } },
  'activity.focusHours': { page: 'ai_activity', label: 'A full day of focus', kind: { type: 'number', min: 0.5, max: 12, step: 0.25 } },
  'activity.dayHours': { page: 'ai_activity', label: 'Hours you have in a day', kind: { type: 'number', min: 1, max: 24, step: 0.25 } },
  'activity.resetDayAuto': { page: 'ai_activity', label: 'Mark the day Claude’s limit resets', kind: onOff },
  'activity.savedFolders': { page: 'ai_activity', label: 'Saved in your folder', kind: wordListKindBlock('folders in the vault, each ending in /', (item) => {
    if (item.startsWith('/') || item.split('/').includes('..')) throw new Error('Name a folder inside the vault, such as ai-activity/raw-sessions/codex/.');
    return item.endsWith('/') ? item : `${item}/`;
  }), needs: 'opening Activity again' },
  'activity.projectNames': {
    page: 'projects', label: 'Found in your sessions',
    kind: { type: 'json', says: 'JSON {"rules":[{"id","mode":"exact|contains","match","output","enabled"}],"colors":{"<project>":"#rrggbb"}}', check: checkProjectNamesBlock },
  },

  'feed.keepDays': { page: 'rss', label: 'Keep articles for', kind: { type: 'number', min: 1, max: 3650, step: 1 } },

  'ai.model': { page: 'ai', label: 'AI model', kind: textKindBlock(modelSays, 230, new RegExp(`^${MODEL}$`)) },
  'ai.model.editing': { page: 'ai', label: 'A different one for some things', kind: areaModel },
  'ai.model.newNotes': { page: 'ai', label: 'A different one for some things', kind: areaModel },
  'ai.model.suggested': { page: 'ai', label: 'A different one for some things', kind: areaModel },
  'ai.thinks': { page: 'ai', label: 'Thinks first', kind: { type: 'choice', values: ['asked', 'always', 'never'] } },
  'ai.thinks.editing': { page: 'ai', label: 'A different one for some things', kind: thinks },
  'ai.thinks.newNotes': { page: 'ai', label: 'A different one for some things', kind: thinks },
  'ai.thinks.suggested': { page: 'ai', label: 'A different one for some things', kind: thinks },
  'ai.thinks.titles': { page: 'ai', label: 'Session titles and day summaries', kind: thinks },
  'ai.thinks.feed': { page: 'ai', label: 'Article points and story cards', kind: thinks },
  'ai.own': { page: 'ai', label: 'AI for its own work', kind: { type: 'choice', values: ['openai-compat', 'claude-cli', 'anthropic'] } },
  'ai.rangeSummaries': { page: 'ai', label: 'Week and month summaries', kind: { type: 'choice', values: ['off', 'local', 'claude-cli'] } },
  'ai.articlePoints': { page: 'ai', label: 'Article points and story cards', kind: onOff },
  'ai.readTokens': { page: 'ai', label: 'Session titles and day summaries', kind: { type: 'number', min: 1000, max: 120000, step: 1 } },

  'advanced.repairProperties': { page: 'advanced', label: 'Repair note properties', kind: onOff },
  'advanced.consoleWarnings': { page: 'advanced', label: 'Show console warnings', kind: onOff },

  'tabs.notFetching': { page: 'tabs', label: 'Fetch while closed', kind: wordListKindBlock('ids of tabs that fetch only while open') },
  'tabs.examples': { page: 'example_tabs', label: 'Example tabs', kind: wordListKindBlock('ids of the example tabs on the rail'), needs: 'a restart' },
};

/** Which sign-ins are saved, by name. The page may say yes or no to these and nothing else about them. */
export const PAGE_SECRETS_BLOCK = ['secrets.claude', 'secrets.openai', 'secrets.azure', 'secrets.localModel', 'secrets.claudeSignIn', 'secrets.codexSignIn'] as const;

function checkProjectNamesBlock(value: unknown): unknown {
  const given = value as { rules?: unknown; colors?: unknown } | null;
  if (!given || typeof given !== 'object' || !Array.isArray(given.rules) || !given.colors || typeof given.colors !== 'object' || Array.isArray(given.colors)) {
    throw new Error('It takes {"rules":[…],"colors":{…}}.');
  }
  const rules = given.rules.map((raw, index) => {
    const rule = (raw ?? {}) as Record<string, unknown>;
    const match = typeof rule.match === 'string' ? rule.match.trim() : '';
    const output = typeof rule.output === 'string' ? rule.output.trim() : '';
    if (!match || !output || (rule.mode !== 'exact' && rule.mode !== 'contains')) throw new Error(`Rule ${index + 1} needs a mode (exact or contains), a match and an output.`);
    return { id: typeof rule.id === 'string' && rule.id.trim() ? rule.id.trim() : `rule-${index + 1}`, mode: rule.mode, match, output, enabled: rule.enabled !== false };
  });
  return { rules, colors: Object.fromEntries(Object.entries(given.colors).map(([name, colour]) => [name, checkHexColourBlock(colour)])) };
}
