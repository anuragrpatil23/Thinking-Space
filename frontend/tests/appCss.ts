import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const SRC = resolve(__dirname, '../src')

interface AppCssFile { name: string; text: string }

function withImports(file: string): AppCssFile[] {
  const text = readFileSync(file, 'utf8')
  const imported = [...text.matchAll(/^@import "(\.[^"]+)";/gm)].flatMap(([, path]) => withImports(resolve(dirname(file), path)))
  return [...imported, { name: file.slice(SRC.length + 1), text }]
}

/** The files the app's stylesheet is made of, in the order the browser gets them, and then those a component brings along by itself. */
export function appCssFiles(): AppCssFile[] {
  const always = withImports(join(SRC, 'index.css'))
  const later = ['themes', 'styles']
    .flatMap(folder => readdirSync(join(SRC, folder)).filter(name => name.endsWith('.css')).map(name => `${folder}/${name}`))
    .filter(name => !always.some(file => file.name === name))
  return [...always, ...later.map(name => ({ name, text: readFileSync(join(SRC, name), 'utf8') }))]
}

/** All of it as one text. */
export const appCss = () => appCssFiles().map(({ text }) => text).join('\n')
