import { widthOf, writePdf, type PdfPage } from './writePdfBlock'

// Ten made-up linear algebra papers and the lectures behind them. No university set these. The
// marks are the point: every paper adds up to 100, eigenvalues grow from 17 to 22, and least
// squares comes up every year.

type Matrix = { name: string; rows: number[][] }
interface Sample { name: string; lead: Array<string | Matrix>; parts: Array<[text: string, share: number]>; lecture: number }

const vec = (values: number[]) => `(${values.join(', ')})`
const m = (name: string, rows: number[][]): Matrix => ({ name, rows })

const SQUARES = [[[3, 1], [0, 2]], [[2, 1], [1, 2]], [[5, 2], [2, 2]], [[1, 2], [2, 1]], [[4, 2], [1, 3]], [[6, 2], [2, 3]], [[4, 1], [2, 3]], [[2, 0], [1, 3]], [[0, 1], [-2, 3]], [[5, 1], [3, 3]]]
const THREES = [[[1, 2, -1], [2, 4, 1], [3, 6, 2]], [[1, 0, 2], [2, 1, 5], [1, 1, 3]], [[2, 1, 3], [4, 2, 7], [2, 1, 5]], [[1, 3, 1], [2, 6, 3], [1, 3, 4]], [[1, 1, 2], [3, 4, 1], [2, 3, -1]]]
const POINTS = [[[0, 1], [1, 2], [2, 2], [3, 4]], [[0, 0], [1, 1], [2, 3], [3, 3]], [[1, 1], [2, 3], [3, 4], [4, 4]], [[0, 2], [1, 3], [2, 5], [3, 5]], [[-1, 0], [0, 1], [1, 3], [2, 3]]]

/** Eight topics, each a function of the paper's place, 0 to 9. */
const TOPICS: Array<{ id: string; title: string; marks: number[]; note: string; make: (k: number) => Sample }> = [
  {
    id: 'row-reduction', title: 'Row reduction', marks: [15, 14, 15, 12, 14, 15, 12, 14, 13, 12], note: '',
    make: k => (k % 2 === 0
      ? { name: 'Solve a system in three unknowns', lecture: 1, lead: [`Consider the equations x + ${k % 3 + 1}y - z = ${k + 2}, 2x - y + z = ${k + 1} and 3x + y = c.`], parts: [['Write the system as an augmented matrix and reduce it.', 5], ['For which c does it have a solution?', 3], ['Give every solution for that c.', 4]] }
      : { name: 'Reduce a matrix, find its rank', lecture: 2, lead: ['Let', m('A', THREES[(k - 1) / 2 % 5])], parts: [['Find the reduced row echelon form of A.', 6], ['State the rank of A.', 2], ['Find a basis for the null space of A.', 4]] }),
  },
  {
    id: 'vector-spaces', title: 'Vector spaces', marks: [14, 16, 12, 15, 14, 12, 15, 13, 14, 14], note: 'To show a set is a subspace: zero is in it, and it is closed under both operations. To show it is not, one example is enough.',
    make: k => (k % 3 === 2
      ? { name: 'Is this set a subspace?', lecture: 3, lead: [`Let W be the set of vectors (x, y, z) in R^{3} with x + y + z = ${k === 2 ? 1 : k - 4}.`], parts: [['Is W a subspace of R^{3}? Give a reason.', 6], ['Let U be the same set with 0 on the right. Find a basis for U.', 6]] }
      : k % 3 === 0
        ? { name: 'Basis and dimension of a span', lecture: 4, lead: [`Let S be the span of ${vec([1, k + 1, 0])}, ${vec([2, 1, 3])} and ${vec([3, k + 2, 3])} in R^{3}.`], parts: [['Show that the three vectors are linearly dependent.', 5], ['Find a basis for S and give its dimension.', 5], [`Decide whether ${vec([1, 0, 1])} is in S.`, 4]] }
        : { name: 'Coordinates in another basis', lecture: 4, lead: [`Let B be the basis ${vec([1, 1])}, ${vec([1, -k])} of R^{2}.`], parts: [[`Find the coordinates of ${vec([k + 2, 3])} in B.`, 6], ['Find the matrix that changes standard coordinates into B coordinates.', 8]] }),
  },
  {
    id: 'linear-maps', title: 'Linear maps', marks: [12, 10, 14, 12, 10, 14, 12, 12, 11, 12], note: 'Rank plus nullity is the dimension of the space you start in, not the one you land in.',
    make: k => (k % 2 === 0
      ? { name: 'Kernel and image of a map', lecture: 5, lead: [`Let T from R^{3} to R^{2} be given by T(x, y, z) = (x + ${k / 2 + 1}y, y - z).`], parts: [['Show that T is linear.', 4], ['Find a basis for the kernel of T.', 4], ['State the rank-nullity theorem and check it for T.', 4]] }
      : { name: 'The matrix of a map', lecture: 6, lead: [`Let D be the map that sends a polynomial p of degree at most 2 to p' + ${k}p.`], parts: [['Find the matrix of D in the basis 1, x, x^{2}.', 7], ['Is D invertible? Give a reason.', 4]] }),
  },
  {
    id: 'eigenvalues', title: 'Eigenvalues', marks: [11, 11, 11, 11, 11, 12, 12, 12, 12, 12], note: 'I keep forgetting which way round P and D go. AP = PD, column by column.',
    make: k => ({ name: 'Find the eigenvalues, then diagonalise', lecture: k % 4 === 0 ? 7 : 8, lead: ['Let', m('A', SQUARES[k])], parts: [['Find the eigenvalues of A.', 4], ['Find an eigenvector for each.', 4], ['Write A = PDP^{-1} with D diagonal.', 4]] }),
  },
  {
    id: 'determinants', title: 'Determinants', marks: [10, 10, 8, 10, 10, 8, 8, 10, 8, 8], note: '',
    make: k => (k % 2 === 0
      ? { name: 'A determinant by expansion', lecture: 9, lead: ['Let', m('B', [[1, k, 0], [2, 1, 3], [0, 1, k + 1]])], parts: [['Find det B.', 5], ['Is B invertible? What is the determinant of its inverse?', 4]] }
      : { name: 'What row operations do to a determinant', lecture: 10, lead: [`Let C be a 3 by 3 matrix with determinant ${k + 1}.`], parts: [['Two rows of C are swapped and one is then doubled. What is the new determinant?', 4], ['Find det(2C) and det(C^{2}).', 5]] }),
  },
  {
    id: 'inner-products', title: 'Inner products', marks: [14, 14, 14, 12, 14, 14, 12, 12, 12, 12], note: '',
    make: k => (k % 2 === 0
      ? { name: 'Gram-Schmidt on three vectors', lecture: 11, lead: [`Let u = ${vec([1, 1, 0])}, v = ${vec([1, 0, k + 1])} and w = ${vec([0, 1, 1])}.`], parts: [['Apply the Gram-Schmidt process to u, v, w in that order.', 8], [`Write ${vec([2, 1, k])} in the basis you found.`, 6]] }
      : { name: 'Project onto a plane', lecture: 12, lead: [`Let V be the plane x + ${k}y - z = 0 in R^{3}.`], parts: [['Find an orthonormal basis for V.', 6], [`Find the point of V nearest to ${vec([k, 1, 2])}.`, 6]] }),
  },
  {
    id: 'least-squares', title: 'Least squares', marks: [8, 8, 10, 10, 8, 10, 12, 12, 12, 12], note: '',
    make: k => ({ name: 'Fit a line to four points', lecture: 13 + (k % 2), lead: [`Four measurements gave the points ${POINTS[k % 5].map(vec).join(', ')}.`], parts: [['Write down the system that a line y = a + bx through all four would have to satisfy.', 3], ['Find the least squares line.', 5], ['Find the length of the error.', 3]] }),
  },
  {
    id: 'eigenvalues', title: 'Eigenvalues', marks: [6, 7, 8, 8, 9, 7, 9, 7, 10, 10], note: '',
    make: k => (k % 2 === 0
      ? { name: 'What an eigenvector does under a power', lecture: 7, lead: [`A is a 2 by 2 matrix with A(1, 2) = ${k / 2 + 2}(1, 2) and A(1, -1) = -(1, -1).`], parts: [['Find A^{5}(1, 2).', 3], ['Find A(3, 3) without finding A.', 4]] }
      : { name: 'Trace, determinant and eigenvalues', lecture: 7, lead: [`A 2 by 2 matrix has trace ${k + 4} and determinant ${k + 3}.`], parts: [['Find its eigenvalues.', 4], ['Is it diagonalisable? Give a reason.', 4]] }),
  },
  {
    id: 'proofs', title: 'Proofs', marks: [10, 10, 8, 10, 10, 8, 8, 8, 8, 8], note: 'Start from what independent means: the only combination that gives zero is the one with all zeros.',
    make: k => ({
      name: ['Independent images', 'Eigenvectors of different eigenvalues', 'Orthogonal means independent', 'An invertible product'][k % 4], lecture: 15 + (k % 2),
      lead: [['Let T be a linear map and let v and w be vectors.', 'Let v and w be eigenvectors of A for two different eigenvalues.', 'Let v and w be orthogonal vectors, neither of them zero.', 'Let A and B be n by n matrices with AB invertible.'][k % 4]],
      parts: [[['Prove that if Tv and Tw are linearly independent, then so are v and w.', 'Prove that v and w are linearly independent.', 'Prove that v and w are linearly independent.', 'Prove that A and B are both invertible.'][k % 4], 6], ['Show by an example that the converse is false.', 4]],
    }),
  },
]

export const SAMPLE_TOPICS = TOPICS.filter((topic, at) => TOPICS.findIndex(other => other.id === topic.id) === at).map(({ id, title, note }) => ({ id, title, note }))
export const SAMPLE_YEARS = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]

/** The parts' marks, in whole numbers that add up to the question's. */
function shareOut(marks: number, parts: Array<[string, number]>): number[] {
  const all = parts.reduce((sum, [, share]) => sum + share, 0)
  const out = parts.map(([, share]) => Math.max(1, Math.floor((marks * share) / all)))
  for (let at = 0; out.reduce((sum, part) => sum + part, 0) < marks; at = (at + 1) % out.length) out[at] += 1
  return out
}

const plain = (text: string) => text.replace(/\^\{([^}]*)\}/g, (_, up: string) => [...up].map(char => ({ '-': '⁻', 1: '¹', 2: '²', 3: '³', 5: '⁵' })[char] ?? char).join(''))
const LETTERS = 'abcdef'

export interface SampleQuestion { number: number; name: string; topic: string; marks: number; text: string; page: number; lecture: number }

function wrap(text: string, width: number, size: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const line = lines[lines.length - 1]
    if (line !== undefined && widthOf(`${line} ${word}`, size) <= width) lines[lines.length - 1] = `${line} ${word}`
    else lines.push(word)
  }
  return lines
}

const LEFT = 72
const RIGHT = 523

function matrixOn(page: PdfPage, y: number, { name, rows }: Matrix): number {
  const wide = 26
  let x = page.text(LEFT + 60, y + (rows.length * 17) / 2 - 2, `${name} = `, { font: 'italic' }) + 8
  const top = y - 6
  const bottom = y + rows.length * 17 - 4
  for (const side of [0, 1]) {
    const edge = x + side * (rows[0].length * wide + 4)
    page.rule(edge, top, edge, bottom)
    page.rule(edge, top, edge + (side ? -4 : 4), top)
    page.rule(edge, bottom, edge + (side ? -4 : 4), bottom)
  }
  x += 2
  rows.forEach((row, line) => row.forEach((value, column) => page.text(x + (column + 0.72) * wide, y + 8 + line * 17, String(value), { right: true })))
  return y + rows.length * 17 + 12
}

/** One year's paper: its PDF, and what is in it. */
export function samplePaper(at: number): { bytes: Uint8Array; questions: SampleQuestion[] } {
  const found: SampleQuestion[] = []
  const bytes = writePdf((newPage) => {
    let sheet = 0
    let y = 0
    let page!: PdfPage
    const turn = () => {
      page = newPage()
      sheet += 1
      page.text(LEFT, 48, sheet === 1 ? '' : `Linear Algebra, ${SAMPLE_YEARS[at]}`, { size: 9.5, font: 'italic' })
      page.text(297, 806, String(sheet), { size: 9.5 })
      y = 92
    }
    turn()
    page.text(LEFT, 96, 'Linear Algebra', { size: 22, font: 'bold' })
    page.text(LEFT, 122, `Examination, ${SAMPLE_YEARS[at]}. A made-up paper.`, { size: 12, font: 'italic' })
    page.text(LEFT, 148, 'Three hours. Answer every question. The paper is worth 100 marks.')
    page.rule(LEFT, 162, RIGHT, 162)
    y = 196
    TOPICS.forEach((topic, place) => {
      const sample = topic.make(at)
      const marks = shareOut(topic.marks[at], sample.parts)
      const tall = 60 + sample.lead.reduce((sum, piece) => sum + (typeof piece === 'string' ? 18 : piece.rows.length * 17 + 12), 0) + sample.parts.length * 36
      if (y + tall > 780) turn()
      page.text(LEFT, y, `${place + 1}.`, { font: 'bold' })
      sample.lead.forEach((piece, index) => {
        if (typeof piece !== 'string') { y = matrixOn(page, y + (index > 0 ? 4 : 0), piece); return }
        for (const line of wrap(piece, 400, 11.5)) { page.text(LEFT + 24, y, line); y += 18 }
      })
      y += 4
      sample.parts.forEach(([say], part) => {
        wrap(say, 360, 11.5).forEach((line, index, all) => {
          if (index === 0) page.text(LEFT + 24, y, `(${LETTERS[part]})`)
          page.text(LEFT + 48, y, line)
          if (index === all.length - 1) page.text(RIGHT, y, `[${marks[part]}]`, { font: 'bold', right: true })
          y += 18
        })
      })
      y += 26
      found.push({
        number: place + 1, name: sample.name, topic: topic.id, marks: topic.marks[at], page: sheet, lecture: sample.lecture,
        text: [
          sample.lead.map(piece => (typeof piece === 'string' ? plain(piece) : `${piece.name} = [${piece.rows.map(row => row.join(' ')).join(' ; ')}].`)).join(' '),
          ...sample.parts.map(([say], part) => `(${LETTERS[part]}) ${plain(say)} [${marks[part]}]`),
        ].join('\n'),
      })
    })
  })
  return { bytes, questions: found }
}

const LECTURES: Array<[title: string, say: string[], formula: string, key: string, after: string]> = [
  ['Solving by elimination', ['Adding a multiple of one equation to another does not change the solutions. So work from the top left, and clear each column below its first entry.'], 'R2 - 2 R1', 'A row of zeros with something else on the right means there is no solution.', 'Always put your answer back into the first equation.'],
  ['Rank and the null space', ['The rank is the number of leading ones in the reduced form. Every column without one gives a free variable.'], 'rank A + dim null A = n', 'Each free variable gives one basis vector of the null space: set it to 1 and the others to 0.', 'Read the answers off the reduced form, not off A.'],
  ['Subspaces', ['A subset W of a vector space is a subspace when it holds the zero vector, and sums and multiples of its vectors stay in it.'], 'u, v in W  gives  au + bv in W', 'If zero is not in it, it is not a subspace, and you are done.', 'Planes through the origin are subspaces. Planes that miss it are not.'],
  ['Basis, dimension, coordinates', ['A basis is a set that spans and has nothing to spare. Every basis of the same space has the same number of vectors.'], 'v = c1 b1 + ... + cn bn', 'The matrix with the basis as its columns turns B coordinates into standard ones. Its inverse goes back.', 'Say which basis a list of coordinates belongs to.'],
  ['Kernel and image', ['The kernel is what T sends to zero. The image is everything T can reach.'], 'dim ker T + dim im T = dim V', 'V is the space you start in, not the one you land in.', 'T is one to one exactly when its kernel is only zero.'],
  ['The matrix of a map', ['Apply the map to each basis vector in turn, and write the answers in the basis of the space they land in.'], '[T] = ( T b1 | T b2 | ... )', 'The coordinates of T(b1) are the first column, not the first row.', 'The map is invertible exactly when this matrix is.'],
  ['Eigenvalues', ['An eigenvector keeps its direction: A only stretches it. The stretch is the eigenvalue.'], 'det(A - tI) = 0', 'The eigenvalues add up to the trace, and multiply to the determinant.', 'Then A^{k}v = t^{k}v, for every power k.'],
  ['Diagonalisation', ['If A has n independent eigenvectors v1, ..., vn, put them in the columns of P. Then'], 'A = P D P^{-1}', 'D has the eigenvalues on its diagonal, in the same order as the columns of P.', 'Order matters: swap two columns of P and you must swap the two eigenvalues in D.'],
  ['Determinants by expansion', ['Go along the row or column with the most zeros. Each entry times the smaller determinant left when its row and column are struck out.'], 'det A = a det(M1) - b det(M2) + c det(M3)', 'The signs alternate, starting with plus in the top left corner.', 'A is invertible exactly when det A is not 0, and det(A^{-1}) = 1 / det A.'],
  ['Determinants and row operations', ['Swapping two rows changes the sign. Multiplying one row by c multiplies the determinant by c.'], 'det(cA) = c^{n} det A', 'Adding a multiple of one row to another changes nothing.', 'For a product, det(AB) = det A det B.'],
  ['Gram-Schmidt', ['Take the vectors one at a time. From each, take away its shadow on the ones you already have.'], 'w2 = v2 - (v2 . w1)/(w1 . w1) w1', 'Make them of length one at the very end, not on the way.', 'Check: every pair should have dot product zero.'],
  ['Projection', ['The nearest point of V to b is its projection. What is left over is at right angles to V.'], 'p = (b . q1) q1 + (b . q2) q2', 'This formula needs an orthonormal basis. With any other basis it is wrong.', 'The length of b - p is the distance.'],
  ['Least squares', ['When Ax = b has no solution, ask for the x that comes nearest. Multiply both sides by the transpose of A.'], 'A^{T}A x = A^{T}b', 'The error b - Ax is at right angles to every column of A. That is where the equation comes from.', 'A^{T}A is always square and symmetric.'],
  ['Fitting a line', ['For y = a + bx, the matrix has a column of ones and a column of the x values. The right side is the y values.'], 'A = ( 1 | x ),  b = y', 'Four points give four rows and two columns: always one row a point.', 'Add up the squares of the errors, then take the root.'],
  ['How to prove independence', ['Start by writing down a combination that gives zero, with unknown numbers. Then do something to both sides.'], 'a v + b w = 0', 'Finish by showing that every one of those numbers must be zero.', 'Apply T, apply A, or take the dot product with v: one of the three nearly always works.'],
  ['Invertible matrices', ['For an n by n matrix these say the same: it is invertible, its columns are independent, its kernel is only zero.'], 'Bx = 0  gives  ABx = 0', 'So if AB is invertible, then x must be 0, and B is invertible.', 'To show that a converse is false, one small example is enough.'],
]

export function sampleLectures(): Uint8Array {
  return writePdf((newPage) => {
    LECTURES.forEach(([title, say, formula, key, after], at) => {
      const page = newPage()
      const body = (text: string, y: number) => { let line = y; for (const part of wrap(text, 420, 15)) { page.text(56, line, part, { size: 15, font: 'sans' }); line += 24 } return line }
      page.text(56, 88, title, { size: 25, font: 'sans' })
      let y = body(say[0], 136) + 26
      page.text(120, y, formula, { size: 21, font: 'italic' })
      y += 44
      const lines = wrap(key, 420, 15).length
      page.wash(48, y - 18, 480, lines * 24 + 6)
      y = body(key, y) + 24
      body(after, y)
      page.text(56, 560, `Linear algebra, the lectures, page ${at + 1}`, { size: 9.5, font: 'sans' })
    })
  }, { width: 595, height: 595 })
}
