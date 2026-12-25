// What a person reads when a file, a disk or a connection fails. The kit's error pieces
// (StateBlock.tsx) pass every message through here, so a screen may hand on `error.message`.
// Only a system's own words are changed; a sentence written for a person stays as it is.

const WORDS: ReadonlyArray<[RegExp, string]> = [
  [/\bENOENT\b|no such file or directory|couldn[’']t be opened because there is no such file|A requested file or directory could not be found/i,
    'It is not there. It may have been moved, renamed or deleted, or its disk is not connected.'],
  // How a Mac answers for a file iCloud still holds (Node has no name for error 11).
  [/system error -11\b|\bEDEADLK\b/, 'iCloud has not brought it to this device yet. Check the internet connection, then try again.'],
  [/\b(?:EIO|ENXIO|ENODEV|ESTALE)\b/, 'The disk does not answer. Check that it is connected, then try again.'],
  [/\b(?:EACCES|EPERM)\b|couldn[’']t be (?:opened|saved|completed) because you don[’']t have permission/, 'This device does not let Thinking Space open it. Allow it in the system’s privacy settings.'],
  // The iPhone's shell (VaultWalkPlugin.swift), with the folder's whole path in it or a number of the system's.
  [/^Cannot enumerate |^Cannot read .+: The (?:file|operation) |couldn[’']t be completed\. \((?:NS\w+|OSStatus)/, 'It does not answer. iCloud Drive may be off, or still bringing it. Try again in a moment.'],
  [/\bENOSPC\b/, 'The disk is full. Make some room, then try again.'],
  [/\bEROFS\b/, 'This disk can be read, but not written to.'],
  [/\bETIMEDOUT\b|^(?:Error: )?timed out$|aborted due to timeout|RSS fetch timed out/i, 'It took too long to answer. Try again in a moment.'],
  [/^(?:TypeError: )?(?:Failed to fetch|Load failed|fetch failed|NetworkError\b.*)$|\b(?:ENOTFOUND|EAI_AGAIN|ENETUNREACH|ENETDOWN|EHOSTUNREACH|ECONNRESET|ECONNREFUSED)\b|\bERR_(?:INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|NETWORK_CHANGED|CONNECTION_\w+)\b/,
    'There is no answer. Check the internet connection, then try again.'],
  [/\binvalid_grant\b|\bUNAUTHENTICATED\b|^Token has been expired or revoked|^Bad credentials$/, 'The sign-in has run out. Connect the account again in Settings ▸ Accounts.'],
  [/is not valid JSON|in JSON at position|Unexpected end of JSON|^JSON Parse error/, 'What is in it cannot be read. It may be damaged or cut off.'],
]

/** The desktop puts this before every message that comes from its main process. */
const FROM_MAIN = /^(?:Error: )?Error invoking remote method '[^']+': (?:\w*Error: )?/

export function errorWordsBlock(message: string): string {
  const said = message.replace(FROM_MAIN, '')
  return WORDS.find(([raw]) => raw.test(said))?.[1] ?? said
}
