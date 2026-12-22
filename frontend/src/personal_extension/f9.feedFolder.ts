// F9 keeps the Feed's records in its own folder (feedFolderOrch finds this file by name).
import { readWebullExecutionSettingsOrch } from './services/orchestrators/webullExecutionSettingsOrch'

export default async (): Promise<string | null> => (await readWebullExecutionSettingsOrch()).executionFolderPath || null
