// What `thinkspc settings` lists and will not change, and where the person does
// it (docs/contracts/SECURITY.md, "Who may change a setting"). Every row of
// Settings is a setting an agent can change, or is here, or is a button:
// tests/settingsCommand.test.ts.

export interface HeldSettingBlock {
  name: string
  label: string
  /** Where the person sets it. */
  place: string
  /** A key or a sign-in: only whether one is saved is ever said. Otherwise a consent or a loss that is the person's to give. */
  isSecret: boolean
  why: string
  /** The app's file that is there only while something is saved, when the page cannot say. */
  file?: string
}

const accounts = 'Settings, Accounts'
const secret = (name: string, label: string, place = accounts, file?: string): HeldSettingBlock => ({ name: `secrets.${name}`, label, place, isSecret: true, why: 'A key or a sign-in is typed by the person and never leaves the app.', file })

export const HELD_SETTINGS_BLOCK: HeldSettingBlock[] = [
  secret('claude', 'Claude API key'),
  secret('openai', 'OpenAI key'),
  secret('azure', 'Azure key and address'),
  secret('localModel', 'Local model: its address, model and key'),
  secret('claudeSignIn', 'Claude sign-in from another device'),
  secret('codexSignIn', 'Codex sign-in from another device'),
  secret('github', 'GitHub token', accounts, 'secure-storage/github-source.v1.json'),
  secret('tabs', 'Keys of your tabs', accounts, 'secure-storage/tab-secrets.v1.json'),
  secret('mail', 'Mail logins of your tabs', accounts, 'secure-storage/tab-mail-logins.v1.json'),
  secret('documents', 'Passwords of protected documents', 'the tab that reads them', 'secure-storage/tab-document-passwords.v1.json'),
  { name: 'tabs.engines', label: 'Tabs that may run their own code on this Mac', place: 'the tab, which asks when it first needs it', isSecret: false, why: 'It lets a tab\'s code do anything on this computer, so the yes is the person\'s own.' },
  { name: 'folder.autoCommit', label: 'Auto-commit and push', place: 'Settings, Folder and sync', isSecret: false, why: 'It sends every change in the folder off this computer by itself, so the yes is the person\'s to give.' },
  { name: 'mac.lidAwake', label: 'Keep working with the lid closed', place: 'Settings, This Mac', isSecret: false, why: 'It puts a helper on this Mac that runs as administrator, so macOS asks the person for the password.' },
  { name: 'mac.jobs', label: 'What runs by itself on this Mac', place: 'Settings, This Mac', isSecret: false, why: 'It starts and stops programs that go on while the app is closed, so the person switches them.' },
  { name: 'profiles.remove', label: 'Deleting a profile', place: 'Settings, Thinking Space profiles', isSecret: false, why: 'It also deletes the profile\'s keys, sign-ins and browser data.' },
]

/** A name that sounds like a secret, so that a guess at one gets the same answer. */
export const soundsLikeSecretBlock = (name: string): boolean => /secret|token|passw|credential|api.?key|sign.?in|log.?in|oauth|client.?id|keychain/i.test(name) || /(?:^|[._-])keys?$|[a-z]Keys?$/.test(name)
