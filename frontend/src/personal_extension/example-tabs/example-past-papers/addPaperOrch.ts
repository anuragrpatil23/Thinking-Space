import { appendTabLogRowsOrch } from '@/components/kit/DataKit'
import { canReadTabDocumentsOrch, nearestTextBlock, readTabPdfTextOrch } from '@/components/kit/DocumentKit'
import { FILES, TAB, codeOf, questions, type Paper, type Question, type Topic } from './papersBlock'
import { splitPaper } from './splitPaperBlock'

/** The topic a question is on, by its words and what is already under each topic. Null when it is not clear. */
export const topicFor = (text: string, topics: Topic[], held: Question[]) =>
  nearestTextBlock(text, topics.map(topic => ({ id: topic.id, title: topic.title, texts: [topic.body, ...held.filter(question => question.topic === topic.id).map(question => `${question.name} ${question.text}`)] })))

/**
 * Read a paper's PDF into questions. Reading it again brings the words up to date and leaves
 * alone what the person said about each question: its name, topic and lecture page. A question
 * that is no longer found stays, with its tries.
 */
export async function readPaperOrch(paper: Paper, topics: Topic[], held: Question[]): Promise<{ found: number; why?: string }> {
  if (!canReadTabDocumentsOrch()) return { found: 0, why: 'The Mac app reads papers. Here you can add the questions by hand.' }
  const found = splitPaper(await readTabPdfTextOrch(TAB, { path: `${FILES}/${paper.file}` }))
  if (found.length === 0) return { found: 0, why: 'No numbered questions were found. It may be a scan. You can add them by hand.' }
  await appendTabLogRowsOrch(questions, found.map((question) => {
    const code = codeOf(paper.id, question.number)
    const known = held.find(entry => entry.code === code)
    return {
      code, paper: paper.id, number: question.number, text: question.text, page: question.page,
      marks: question.marks ?? known?.marks ?? null, name: known?.name ?? '', topic: known?.topic || topicFor(question.text, topics, held) || '', lecture_page: known?.lecture_page ?? null,
    }
  }))
  return { found: found.length }
}
