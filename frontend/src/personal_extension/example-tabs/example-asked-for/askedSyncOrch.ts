import {
  SyncAwayBlock, SyncNeedsYouBlock, appendTabLogRowsOrch, defineTabSyncOrch, fetchTabMailOrch, fetchTabWebTextOrch, loadTabLogRowsOrch, loadTabRecordsOrch,
  loadTabSettingsOrch, readTabMailStatusOrch, readTabSecretStatusOrch, requestWithTabSecretOrch, toTabDayBlock, updateTabLogRowOrch, updateTabRecordOrch,
} from '@/components/kit'
import { CONNECT, GITHUB_KEY, GITHUB_SITE, TAB, people, requests, voices } from './askedBlock'
import { issuesToVoices, ownWords, repoOf, senderOf, shippedBy, type GithubIssue, type GithubRelease, type NewVoice } from './arrivingBlock'

// What comes in by itself: issues and releases from GitHub, and mail under a label the person
// picks. All of it lands in "To file"; the person says what each one asks for. Mail is only read.

async function github<T>(path: string): Promise<T> {
  const url = `https://${GITHUB_SITE}${path}`
  const { saved } = await readTabSecretStatusOrch(TAB, GITHUB_KEY)
  const answer = saved
    ? await requestWithTabSecretOrch(TAB, GITHUB_KEY, { url, headers: { Authorization: 'Bearer {{secret}}', Accept: 'application/vnd.github+json' } })
    : await fetchTabWebTextOrch(url)
  if (answer.status === 401) throw new SyncNeedsYouBlock('GitHub refused the key. Put in a new one in Settings, Accounts.')
  if (answer.status === 404) throw new SyncNeedsYouBlock(saved ? 'That key cannot see this repository.' : 'GitHub does not show this repository. If it is private, add a key in Settings, Accounts.')
  if (answer.status === 403 || answer.status === 429) throw new SyncAwayBlock('GitHub asked to be left alone for a while.')
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`)
  return JSON.parse(answer.body) as T
}

const loadPeople = async () => (await loadTabRecordsOrch(people)).records

async function bringIn(found: NewVoice[]): Promise<string> {
  if (found.length === 0) return 'Nothing new'
  await appendTabLogRowsOrch(voices, found)
  return `${found.length} to file`
}

const askedSync = defineTabSyncOrch({
  tab: TAB,
  label: 'Asked for',
  words: { things: ['place', 'places'] },
  things: async () => {
    const { settings } = await loadTabSettingsOrch(TAB, CONNECT)
    return [
      ...(repoOf(settings.repo) ? [{ id: 'github', label: 'GitHub', at: repoOf(settings.repo) as string }] : []),
      ...(settings.mail.trim() ? [{ id: 'mail', label: 'Mail', at: settings.mail.trim() }] : []),
    ]
  },
  data: [
    {
      id: 'issues', label: 'New issues', about: 'What people opened on GitHub', site: GITHUB_SITE, every: 'six-hours',
      covers: place => place.id === 'github',
      async update(place) {
        const answer = await github<GithubIssue[]>(`/repos/${place.at}/issues?state=all&sort=created&direction=desc&per_page=100`)
        return bringIn(issuesToVoices(answer, await loadTabLogRowsOrch(voices)))
      },
    },
    {
      id: 'releases', label: 'Releases', about: 'A release that names an issue ships its request', site: GITHUB_SITE, every: 'six-hours', needs: ['issues'],
      covers: place => place.id === 'github',
      async update(place) {
        const answer = await github<GithubRelease[]>(`/repos/${place.at}/releases?per_page=20`)
        const shipped = shippedBy(answer, (await loadTabRecordsOrch(requests)).records, await loadTabLogRowsOrch(voices))
        for (const { id, ...patch } of shipped) await updateTabRecordOrch(requests, id, { ...patch, state: 'shipped' })
        return shipped.length ? `${shipped.length} shipped` : 'Nothing new shipped'
      },
    },
    {
      id: 'mail', label: 'Mail', about: 'Mail with your label, and the replies you sent', site: 'mail', every: 'six-hours',
      covers: place => place.id === 'mail',
      async update(place) {
        const login = await readTabMailStatusOrch(TAB)
        if (!login.saved) throw new SyncNeedsYouBlock('Sign in to your mail in Settings, Accounts.')
        const held = await loadTabLogRowsOrch(voices)
        const everyone = await loadPeople()
        const { messages } = await fetchTabMailOrch(TAB, { search: place.at, withText: true, limit: 100, skipIds: held.filter(voice => voice.source === 'mail').map(voice => voice.ref) })
        const found = messages.map((message): NewVoice => {
          const sender = senderOf(message.from)
          return {
            request: '', person: everyone.find(person => person.address.toLowerCase() === sender.address)?.id ?? '', from: message.from, day: toTabDayBlock(new Date(message.date)), source: 'mail', ref: message.id,
            quote: ownWords(message.text || message.htmlText || '') || message.subject,
          }
        })
        const said = await bringIn(found)

        // Whoever got a reply since it was copied has been told. Gmail finds what was sent; other servers cannot.
        let told = 0
        if (/(^|\.)g(oogle)?mail\.com$/.test(login.host)) {
          for (const voice of held.filter(entry => entry.copied && !entry.told)) {
            const address = everyone.find(person => person.id === voice.person)?.address || (voice.source === 'mail' ? senderOf(voice.from).address : '')
            if (!address.includes('@') || /[\s"]/.test(address)) continue
            const sent = await fetchTabMailOrch(TAB, { search: `in:sent to:${address}`, since: voice.copied as string, limit: 1 })
            if (!sent.messages[0]) continue
            await updateTabLogRowOrch(voices, voice.id, { told: toTabDayBlock(new Date(sent.messages[0].date)) })
            told += 1
          }
        }
        return told ? `${said}, ${told} told` : said
      },
    },
  ],
})
export default askedSync
