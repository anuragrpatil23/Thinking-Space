import { takeWaitingSettingsOrch } from './pageSettingsOrch'

// Imported before the app itself, and only for this: a module such as
// UIThemeBlock reads its setting the moment it is loaded, and would save the
// old one back over a change that waited for this start.
takeWaitingSettingsOrch()
