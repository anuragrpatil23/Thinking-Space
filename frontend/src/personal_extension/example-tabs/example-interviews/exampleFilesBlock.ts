import type { ExampleFileBlock, ExampleFilesBlock } from '@/components/kit/UIKit'

// A made-up study: why nurses leave the night shift. Twenty-four people who do not exist, five
// themes, and a chapter with three things wrong with it for the tab to find: a word that is too
// strong, two people nobody mentions, and a quotation from someone who has withdrawn.

type Stance = 'says' | 'opposite'
type Said = [person: number, quote: string, stance?: Stance]

const THEMES: Array<{ id: string; title: string; tone: string; about: string; asked: string[]; said: Said[] }> = [
  {
    id: 'handover', title: 'The handover', tone: 'blue', about: 'What gets lost in the ten minutes between two shifts.',
    asked: ['How does a night begin for you?', 'What do you know when you start?', 'Tell me about the handover.'],
    said: [
      [1, 'Half of what I need to know I find out by walking into the wrong room.'],
      [1, 'They read you the sheet. I can read a sheet. Tell me what is not on the sheet.'],
      [3, 'I had six patients and a sticky note. That was the handover. Six people, one sticky note.'],
      [4, 'The day team is already in their coats. You cannot ask a question to a coat.'],
      [5, 'I write it on my arm. I am not proud of it.'],
      [5, 'Whoever talks fastest gets home first, so everybody talks fast.'],
      [6, 'There were two patients with the same surname, and nobody said so until four.'],
      [7, 'You learn to ask the healthcare assistant, because she was there and the chart was not.'],
      [8, 'I get the medicines. I do not get that his wife died in this hospital.'],
      [9, 'Ours is good, honestly. We walk the beds together. It takes twenty minutes and nobody minds.', 'opposite'],
      [10, 'It is ten minutes for a whole ward, and three of them are about the parking.'],
      [11, 'I have started coming in early, unpaid, just to read. We all have.'],
      [13, 'The worst one was “bed nine is fine”. Bed nine was not fine.'],
      [14, 'I found out she was allergic from her daughter. At visiting time. Not from us.'],
      [15, 'You inherit the night. You do not get told what is in the will.'],
      [17, 'By the third night I stopped trusting anything I had not seen myself.'],
      [19, 'Ten minutes for a whole ward. You pick who gets the ten minutes.'],
      [20, 'The computer says seen. Seen by who? Seen doing what?'],
      [22, 'I ring the day nurse at home. She does not mind. That is the system.'],
      [23, 'We go bed to bed now, both shifts. Nothing gets lost.', 'opposite'],
      [24, 'If it matters, somebody forgot to say it. That is how you know it mattered.'],
    ],
  },
  {
    id: 'alone', title: 'Alone on the ward', tone: 'teal', about: 'Having nobody to ask, and deciding anyway.',
    asked: ['And if you need someone in the middle of the night?', 'Who is there with you?', 'What happens when you are not sure?'],
    said: [
      [1, 'There are two of us and one is always in the lift.'],
      [2, 'You ring the doctor and you apologise before you have said anything.'],
      [4, 'At four in the morning I am the most senior person I can find.'],
      [5, 'I like that it is quiet. I never feel on my own, I feel in charge.', 'opposite'],
      [6, 'There is a phone number. Nobody has ever told me what happens if you ring it.'],
      [7, 'So you decide if it is bad enough. That is the job really, deciding if it is bad enough to wake someone.'],
      [8, 'My break is when I sit down to write. Nobody covers the ward for a break.'],
      [10, 'I sang to him. There was no one to ask, so I sang.'],
      [12, 'I said it out loud to the drugs cupboard, just to hear how it sounded.'],
      [13, 'You carry it home, because there was nobody there to hand it to.'],
      [15, 'I sat in the linen room and I counted to sixty. Then I went back out.'],
      [17, 'The security man knows more about my nights than my manager does.'],
      [18, 'I made the right call. I still think about it. If there had been two of us I would not.'],
      [21, 'They tell you to escalate. Escalate to whom? It is me and a fish tank.'],
      [23, 'I text my sister, who is a vet.'],
    ],
  },
  {
    id: 'sleep', title: 'Broken sleep', tone: 'violet', about: 'Days off that are spent recovering.',
    asked: ['What are the days after like?', 'How do you sleep?', 'What does it do to the rest of the week?'],
    said: [
      [2, 'I dream about the call bell, and then I wake up and there is no bell, and I miss it.'],
      [3, 'My daughter thinks I am a person who is asleep.'],
      [5, 'I have been tired since March of last year.'],
      [7, 'By the time I am right again, it is my first night.'],
      [8, 'The neighbours are lovely and they have a trampoline.'],
      [11, 'I fell asleep at my own birthday. There is a photograph.'],
      [12, 'I sleep better now than I ever did on days.', 'opposite'],
      [13, 'You do not get a weekend. You get a repair.'],
      [15, 'I have blackout blinds, earplugs, the lot. My body knows it is Tuesday.'],
      [18, 'I drove home and could not remember the drive. That is when I got scared.'],
      [19, 'Two days off is one day of being ill and one day of dreading it.'],
      [21, 'I eat breakfast three times and dinner never.'],
      [22, 'My husband has learned to argue with me by letter.'],
      [24, 'People say sleep when the baby sleeps. I am the baby.'],
    ],
  },
  {
    id: 'rota', title: 'Who decides the rota', tone: 'orange', about: 'Finding out your own month from somebody else.',
    asked: ['How do you find out when you are working?', 'Can you change it?', 'Who makes the rota?'],
    said: [
      [1, 'I know my shifts for the next nine days. Do not ask me about Christmas.'],
      [3, 'She asks us first, always has. I know I am lucky.', 'opposite'],
      [4, 'You find out your month from a sheet on the wall.'],
      [5, 'I have never met the person who decides when I see my children.'],
      [8, 'They changed it on the Sunday for the Monday, by email, while I was asleep.'],
      [9, 'If you complain you get more of them. Nobody says so. You just count.'],
      [13, 'I missed the wedding. I had asked in January.'],
      [14, 'I asked for my son’s birthday in March. I got the night before it and the night after.'],
      [16, 'It is fair, in that nobody likes it.'],
      [18, 'We do our own rota. It took a year to win that.', 'opposite'],
      [22, 'Swap with someone, they say. Swap with who?'],
    ],
  },
  {
    id: 'stay', title: 'Why they stay', tone: 'rose', about: 'What still holds someone who has a letter ready.',
    asked: ['You said you had thought about leaving.', 'Why are you still here?', 'What would you miss?'],
    said: [
      [2, 'A man asked me what the moon was doing, and I went and looked, and I told him.'],
      [7, 'Mr. Adeyo squeezed my hand. That bought them another year.'],
      [11, 'Nobody is rude at night. They are frightened, and you can do something about frightened.'],
      [14, 'I have the letter written. It is in my locker. I water it, like a plant.'],
      [19, 'She remembered my name in the supermarket. In front of my son.'],
      [24, 'Nights are the only time you can really nurse.'],
    ],
  },
]

// What the AI on this Mac would have proposed: for the first yes and no, before one is set up.
const PROPOSED: Array<{ person: number; theme: string; quote: string; why: string }> = [
  { person: 7, theme: 'alone', quote: 'But I cannot write down that I believed her, so if it goes wrong it was only ever me.', why: 'Deciding with nobody beside her' },
  { person: 7, theme: 'sleep', quote: 'I put the milk in the cupboard and the cereal in the fridge.', why: 'A day off spent recovering' },
  { person: 16, theme: 'handover', quote: 'I start every night by finding out what I was not told.', why: 'Something missing at the start of the shift' },
  { person: 20, theme: 'sleep', quote: 'On my day off I sat in the car outside the shop for an hour.', why: 'Too tired to use the day' },
]

const PEOPLE = ['Staff nurse, 6 years', 'Staff nurse, 2 years', 'Ward sister, 14 years', 'Staff nurse, 9 years', 'Staff nurse, 4 years', 'Newly qualified', 'Staff nurse, 11 years', 'Agency nurse', 'Ward sister, 20 years', 'Staff nurse, 7 years', 'Staff nurse, 16 years', 'Staff nurse, 3 years', 'Staff nurse, 8 years', 'Staff nurse, 12 years', 'Staff nurse, 5 years', 'Newly qualified', 'Staff nurse, 10 years', 'Ward sister, 17 years', 'Staff nurse, 13 years', 'Agency nurse', 'Staff nurse, 6 years', 'Staff nurse, 22 years', 'Staff nurse, 4 years', 'Staff nurse, 19 years']
const SURGICAL = new Set([1, 3, 4, 5, 6, 7, 10, 13, 14, 17, 19, 22])

const OPENINGS = ['', 'It depends on the night. ', 'Well. ', '', 'I will tell you exactly. ', '', 'You really want to know? ']
const CLOSINGS = ['', ' That is just how it is.', '', ' I do not know how else to say it.', '', ' Anyway.', ' Write that down.']

/** P07 is written out in full: it is the one to read. */
const P07 = `[00:41] Interviewer: How does a night begin for you?
[00:49] P07: I come in at quarter past seven so I can read. The handover is at half past but You learn to ask the healthcare assistant, because she was there and the chart was not. She will say, watch bed four. The chart says bed four is comfortable.
[10:47] Interviewer: What happens when the chart and the assistant disagree?
[10:55] P07: I believe her. Every time. But I cannot write down that I believed her, so if it goes wrong it was only ever me. You see what I mean? It is a thing everyone does and nobody can say.
[19:05] Interviewer: And if you need someone in the middle of the night?
[19:11] P07: There is one doctor for four wards. So you decide if it is bad enough. That is the job really, deciding if it is bad enough to wake someone.
[31:40] Interviewer: What are the days after like?
[31:52] P07: The first day I am no use to anyone. I put the milk in the cupboard and the cereal in the fridge. My husband just moves them back, he has stopped saying anything. By the time I am right again, it is my first night.
[52:02] Interviewer: You said last time that you had thought about leaving.
[52:16] P07: I had the form filled in. Then Mr. Adeyo squeezed my hand. That bought them another year. Awful, isn’t it. One squeeze.`.replace('but You learn', 'but you learn')

const name = (person: number) => `P${String(person).padStart(2, '0')}`
const clock = (minutes: number, seconds: number) => `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`

function transcriptOf(person: number): { body: string; minutes: number } {
  if (person === 7) return { body: P07, minutes: 58 }
  const lines: string[] = []
  let minute = 1 + (person % 3)
  for (const [at, theme] of THEMES.entries()) {
    const quotes = [...theme.said.filter(said => said[0] === person).map(said => said[1]), ...PROPOSED.filter(entry => entry.person === person && entry.theme === theme.id).map(entry => entry.quote)]
    quotes.forEach((quote, turn) => {
      const pick = person * 3 + at * 2 + turn
      lines.push(`[${clock(minute, (pick * 7) % 50)}] Interviewer: ${turn === 0 ? theme.asked[(person + at) % theme.asked.length] : 'Can you say more?'}`)
      lines.push(`[${clock(minute, ((pick * 7) % 50) + 8)}] ${name(person)}: ${OPENINGS[pick % OPENINGS.length]}${quote}${CLOSINGS[(pick + 2) % CLOSINGS.length]}`)
      minute += 6 + (pick % 5)
    })
  }
  return { body: lines.join('\n'), minutes: minute + 4 }
}

const CHAPTER = `# The ten minutes before the night

For most of the nurses, the night goes wrong before it starts: in the handover. Many described deciding alone, and carrying alone what they had decided.

Almost all said that their days off were spent getting well enough to go back. The rota that sends them is made by someone they rarely meet.

What keeps them is seldom the hospital. It is one patient, and one moment. One had written her resignation and kept it in her locker, where she would “water it, like a plant”.
`
const CLAIMS: Array<[sentence: string, theme: string]> = [
  ['For most of the nurses, the night goes wrong before it starts: in the handover.', 'handover'],
  ['Many described deciding alone, and carrying alone what they had decided.', 'alone'],
  ['Almost all said that their days off were spent getting well enough to go back.', 'sleep'],
  ['The rota that sends them is made by someone they rarely meet.', 'rota'],
  ['It is one patient, and one moment.', 'stay'],
]

const daysBefore = (today: string, days: number) => new Date(Date.parse(`${today}T12:00:00Z`) - days * 86_400_000).toISOString()

const exampleFiles: ExampleFilesBlock = (today) => {
  const files: ExampleFileBlock[] = []
  const bodies = new Map<number, string>()
  PEOPLE.forEach((who, at) => {
    const person = at + 1
    const { body, minutes } = transcriptOf(person)
    bodies.set(person, body)
    const recorded = daysBefore(today, 100 - person * 2)
    files.push({
      path: `interviews/${name(person).toLowerCase()}.md`,
      fields: { title: name(person), who, group: SURGICAL.has(person) ? 'Surgical ward' : 'Medical ward', recorded: recorded.slice(0, 10), minutes, read_twice: person % 5 !== 1, consent: person === 14 ? 'withdrawn' : 'given', id: name(person).toLowerCase(), created: recorded, updated: recorded },
      body,
    })
  })
  THEMES.forEach((theme, at) => {
    const made = daysBefore(today, 60 - at)
    files.push({ path: `themes/${theme.id}.md`, fields: { title: theme.title, tone: theme.tone, about: theme.about, id: theme.id, created: made, updated: made } })
  })
  const row = (person: number, theme: string, quote: string, stance: Stance, state: string, why = '') => {
    const body = bodies.get(person) ?? ''
    const at = body.toLowerCase().indexOf(quote.toLowerCase())
    // The transcript's own words, in its own capitals: that is what a mark holds.
    return [name(person).toLowerCase(), theme, body.slice(at, at + quote.length), at, stance, state, why]
  }
  files.push({
    path: 'passages.csv',
    columns: ['interview', 'theme', 'quote', 'near', 'stance', 'state', 'why'],
    rows: [
      ...THEMES.flatMap(theme => theme.said.map(([person, quote, stance]) => row(person, theme.id, quote, stance ?? 'says', 'agreed'))),
      ...PROPOSED.map(entry => row(entry.person, entry.theme, entry.quote, 'says', 'proposed', entry.why)),
    ],
  })
  const written = daysBefore(today, 3)
  files.push({ path: 'chapters/chapter-3.md', fields: { title: 'Chapter 3', id: 'chapter-3', created: written, updated: written }, body: CHAPTER })
  files.push({ path: 'claims.csv', columns: ['chapter', 'sentence', 'theme'], rows: CLAIMS.map(([sentence, theme]) => ['chapter-3', sentence, theme]) })
  return files
}
export default exampleFiles
