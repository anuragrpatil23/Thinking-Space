import type { ExampleFileBlock, ExampleFilesBlock } from '@/components/kit/UIKit'

// A made-up company: booking software for climbing gyms, run by one person. Its customers do not
// exist. Yesterday the export nine of them had asked for went live. Two know. One left over it.

type Source = 'mail' | 'call' | 'issue'
type Ask = [person: string, daysAgo: number, source: Source, quote: string, part?: string]

const PEOPLE: Array<[id: string, name: string, place: string]> = [
  ['mara', 'Mara', 'Northwall Climbing'], ['tomas', 'Tomas', 'Boulder Barn'], ['priyanka', 'Priyanka', 'The Overhang'], ['joel', 'Joel', 'Slab City'],
  ['hanne', 'Hanne', 'Gripwerk'], ['owen', 'Owen', 'Crux Hall'], ['sofia', 'Sofia', 'Granite Room'], ['ben', 'Ben', 'Highball'], ['lucia', 'Lucía', 'Pared Norte'],
  ['ines', 'Ines', 'Vertical Nine'], ['aki', 'Aki', 'Chalk Yard'], ['dede', 'Dede', 'The Bouldering Shed'], ['ruth', 'Ruth', 'Summit Lane'], ['emil', 'Emil', 'Klatrehuset'],
]

const REQUESTS: Array<{ id: string; title: string; state: string; shippedAgo?: number; link?: string; underneath?: string; body?: string; asks: Ask[] }> = [
  {
    id: 'csv-export', title: 'CSV export', state: 'shipped', shippedAgo: 1, link: 'Version 4.2',
    body: 'Members, visits and payments, one file each. The button is on the members page, top right. Payments can be cut to one month. A login that can only export is in Settings.',
    asks: [
      ['mara', 293, 'mail', 'Is there any way to get my members into a spreadsheet? Our accountant asks every quarter and I retype them.'],
      ['tomas', 278, 'call', 'I take photos of the screen and my sister types them in.'],
      ['priyanka', 244, 'mail', 'I need attendance by week, in Excel, for the council grant. Even a rough one.'],
      ['joel', 229, 'issue', 'CSV of check-ins please. Date, member, which wall.'],
      ['hanne', 194, 'mail', 'We are leaving at the end of the summer, mainly because I cannot get my own data out.'],
      ['owen', 173, 'call', 'I would pay for the bigger plan if my bookkeeper could pull the numbers alone.'],
      ['sofia', 98, 'mail', 'Any news on exporting? I asked our last software for two years.'],
      ['ben', 80, 'issue', 'Export button on the members page, that is all I want.'],
      ['lucia', 32, 'mail', 'Can I download payments for one month? My tax adviser needs the last one.'],
    ],
  },
  {
    id: 'waitlist', title: 'A waitlist for full classes', state: 'building', link: 'Branch waitlist', underneath: 'no-shows',
    body: 'A waitlist fills a place somebody gives up. These people say nobody gives it up. A reminder the day before may help them more, and is smaller to build.',
    asks: [
      ['tomas', 13, 'call', 'Saturday kids’ class is full by Tuesday and then four of them don’t come.', 'four of them don’t come'],
      ['ines', 28, 'mail', 'A waitlist would be lovely. We turn people away and then have empty places.', 'We turn people away and then have empty places.'],
      ['mara', 46, 'mail', 'Can people queue for a class? I keep a list on paper by the till.'],
      ['joel', 69, 'issue', 'Waitlist with auto-promote when someone cancels.'],
      ['sofia', 98, 'mail', 'If they cancelled in time I could fill it. They never do.', 'If they cancelled in time I could fill it.'],
      ['owen', 173, 'call', 'I charge for no-shows by hand. I hate the conversation.', 'I charge for no-shows by hand.'],
      ['priyanka', 187, 'mail', 'Is there a waitlist? The Thursday group asks me every week.'],
      ['ben', 238, 'issue', '+1 for waitlists. Half my full classes are not full.', 'Half my full classes are not full.'],
    ],
  },
  {
    id: 'family-account', title: 'One account for a family', state: 'open',
    asks: [
      ['ruth', 335, 'mail', 'A mother of four has four logins and one patience.'],
      ['dede', 283, 'mail', 'Parents pay for three children in three separate goes. Can it be one?'],
      ['mara', 221, 'call', 'I have a family where everybody is called Lind and everybody uses the father’s card.'],
      ['emil', 130, 'mail', 'Can a parent book for a child without the child having an email address?'],
      ['ines', 118, 'issue', 'Family account: one payer, several climbers.'],
      ['aki', 101, 'mail', 'The kids’ squad parents want one bill at the end of the month, not eleven.'],
      ['ruth', 52, 'mail', 'Still hoping for families! She has five children now.'],
    ],
  },
  {
    id: 'freeze', title: 'Freeze a membership', state: 'open', underneath: 'someone about to cancel',
    asks: [
      ['lucia', 300, 'mail', 'She broke her wrist and only wants to pause. All I can do is cancel her.', 'All I can do is cancel her.'],
      ['dede', 215, 'mail', 'People ask to stop for the summer. They mean pause. They get cancel.', 'They get cancel.'],
      ['ben', 190, 'issue', 'Pause a membership for N weeks.'],
      ['emil', 184, 'call', 'Three students left in June. Two said they would have stayed if they could stop paying until autumn.', 'they would have stayed if they could stop paying'],
      ['aki', 160, 'mail', 'He is having a baby, not giving up climbing. I had to delete him.', 'I had to delete him.'],
      ['priyanka', 44, 'mail', 'If I can’t freeze it she says she will just leave.', 'she says she will just leave'],
    ],
  },
  {
    id: 'phone-pass', title: 'Pass in the phone’s wallet', state: 'open',
    asks: [
      ['joel', 150, 'issue', 'Apple Wallet pass for check-in.'],
      ['sofia', 115, 'mail', 'Everyone forgets the card. Nobody forgets the phone.'],
      ['ines', 62, 'mail', 'Could the QR code live next to the boarding passes?'],
      ['tomas', 9, 'call', 'They hold up the queue looking for the email with the code in it.'],
    ],
  },
  {
    id: 'belay-test', title: 'Remind when a belay test runs out', state: 'open',
    asks: [
      ['ruth', 281, 'mail', 'Tests run out after two years and I find out when the inspector does.'],
      ['owen', 100, 'mail', 'Can it warn me a month before somebody’s belay test expires?'],
      ['mara', 71, 'mail', 'I have a sticky note per person for belay tests. It is a lot of sticky notes.'],
      ['emil', 40, 'issue', 'Expiry date on belay certificates, with a reminder.'],
    ],
  },
  { id: 'two-gyms', title: 'Two gyms, one login', state: 'not-now', body: 'Two customers have a second gym. Everything is built around one. Look again when there are five.', asks: [['aki', 219, 'call', 'We opened a second place and I log in and out all day.'], ['ines', 36, 'mail', 'Can I see both gyms on one page?']] },
  { id: 'dark-mode', title: 'Dark mode', state: 'not-now', asks: [['joel', 99, 'issue', 'Dark mode. The front desk faces the wall and it is bright.']] },
]

const TOLD: Record<string, string> = { mara: 'so your accountant can have the members without you retyping them', joel: 'with date, member and wall, in that order' }
const TO_TELL: Record<string, string> = {
  tomas: 'so your sister can stop typing from photos', priyanka: 'with attendance by week, which is what the council grant needs', owen: 'and your bookkeeper can have a login that only exports',
  sofia: 'and you asked once, not for two years', ben: 'and the button is on the members page, where you wanted it', lucia: 'for any one month, so your tax adviser can have the last one',
}

const ARRIVED: Array<[from: string, person: string, daysAgo: number, source: Source, ref: string, quote: string]> = [
  ['Dede <dede@bouldering-shed.example>', 'dede', 0, 'mail', 'sample-1', 'Two of the Thursday class did not turn up again and there were people at the door. Could they be put in a queue?'],
  ['Noor Haddad <noor@topout.example>', '', 1, 'mail', 'sample-2', 'We are thinking of moving to you from our old system. One question: can a parent pay for two children on one bill?'],
  ['wallrat', '', 2, 'issue', '87', 'Show the route setter’s name\n\nClimbers ask who set the blue one. I would like to be able to answer.'],
]

const dayBefore = (today: string, days: number) => new Date(Date.parse(`${today}T12:00:00Z`) - days * 86_400_000)
const stamp = (today: string, days: number) => dayBefore(today, days).toISOString()
const day = (today: string, days: number) => stamp(today, days).slice(0, 10)
const month = (today: string, days: number) => dayBefore(today, days).toLocaleDateString('en', { month: 'long', timeZone: 'UTC' })

function replyTo(name: string, person: string, ago: number, source: Source, today: string): string {
  if (person === 'hanne') {
    return `Hi Hanne,\n\nIn ${month(today, ago)} you told me you were leaving, mainly because you could not get your own data out. You were right to be annoyed. It took me until now, but you can export everything: members, visits and payments.\n\nYour account is still there. If you only want the file for your records, it is yours, no need to come back.`
  }
  return `Hi ${name},\n\nIn ${month(today, ago)} you ${source === 'call' ? 'told me about this on the phone' : 'wrote to me about exporting your data'}. It is live, ${TOLD[person] ?? TO_TELL[person]}.\n\nIt is on the members page, top right. Tell me if a column is missing.`
}

const exampleFiles: ExampleFilesBlock = (today) => {
  const files: ExampleFileBlock[] = PEOPLE.map(([id, name, place], at) => ({
    path: `people/${id}.md`,
    fields: { title: name, place, address: `${id}@${place.toLowerCase().replace(/^the /, '').replace(/[^a-z]+/g, '-')}.example`, since: day(today, 900 - at * 35), left: id === 'hanne' ? day(today, 113) : null, id, created: stamp(today, 360 - at), updated: stamp(today, 360 - at) },
  }))
  REQUESTS.forEach((request, at) => files.push({
    path: `requests/${request.id}.md`,
    fields: { title: request.title, state: request.state, shipped: request.shippedAgo ? day(today, request.shippedAgo) : null, link: request.link ?? '', underneath: request.underneath ?? '', id: request.id, created: stamp(today, 340 - at), updated: stamp(today, 5) },
    body: request.body ?? '',
  }))
  let issue = 20
  files.push({
    path: 'voices.csv',
    columns: ['request', 'person', 'from', 'day', 'source', 'ref', 'quote', 'part', 'reply', 'copied', 'told', 'dismissed'],
    rows: [
      ...REQUESTS.flatMap(request => request.asks.map(([person, ago, source, quote, part]) => {
        const name = PEOPLE.find(([id]) => id === person)?.[1] ?? person
        const shipped = request.id === 'csv-export'
        const told = shipped && person in TOLD ? day(today, 1) : null
        issue += 3
        return [request.id, person, '', day(today, ago), source, source === 'issue' ? String(issue) : '', quote, part ?? '', shipped ? replyTo(name, person, ago, source, today) : '', told, told, null]
      })),
      ...ARRIVED.map(([from, person, ago, source, ref, quote]) => ['', person, from, day(today, ago), source, ref, quote, '', '', null, null, null]),
    ],
  })
  return files
}
export default exampleFiles
