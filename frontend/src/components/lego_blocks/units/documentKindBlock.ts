// What a file's path alone says about it to the viewer of text files: which of
// the four kinds it is, whose it is, and what it is called at the top.

import { editorLanguageKindBlock } from '@/components/lego_blocks/units/editorLanguageKindBlock'
import { isExcalidrawPathBlock } from '@/services/lego_blocks/units/excalidrawPathBlock'
import { isExternalDocumentPathBlock } from '@/services/lego_blocks/units/externalDocumentPathBlock'
import { isHtmlDocumentPathBlock } from '@/services/lego_blocks/units/htmlDocumentPathBlock'
import { isLinkedCodeDocumentPathBlock, isLinkedDocumentPathBlock, linkedDocumentBreadcrumbBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'

export type DocumentKindBlock = ReturnType<typeof documentKindBlock>

export function documentKindBlock(path: string) {
  const isExcalidrawDoc = isExcalidrawPathBlock(path)
  // HTML in a linked code folder is source to read, so it never runs as a page.
  const isHtmlDoc = isHtmlDocumentPathBlock(path) && !isLinkedCodeDocumentPathBlock(path)
  // Code files (.ts/.py/.json/…) are read and edited as code, never as markdown:
  // the prose renderer wraps comments and imports as paragraphs.
  const isCodeDoc = !isExcalidrawDoc && !isHtmlDoc && editorLanguageKindBlock(path).kind === 'code'
  // A file from outside the vault shows its real folder, not vault crumbs, and
  // cannot be renamed (main serves only the exact path it granted).
  const isExternalDocument = isExternalDocumentPathBlock(path)
  const isLinkedDocument = isLinkedDocumentPathBlock(path)
  return {
    isExcalidrawDoc,
    isHtmlDoc,
    isCodeDoc,
    /** None of the three: a text that is read as prose, and that find looks in. */
    isProse: !isExcalidrawDoc && !isHtmlDoc && !isCodeDoc,
    isExternalDocument,
    /** In a folder that is linked, not kept: read only. */
    isLinkedDocument,
    /** In the person's folder, so that it can be renamed and deleted from here. */
    isOwnFile: !isExternalDocument && !isLinkedDocument,
    /** Drawings and HTML are edited only from the button. */
    canHoldToEdit: !isExcalidrawDoc && !isHtmlDocumentPathBlock(path),
    supportsMindmap: !isExcalidrawDoc && !isHtmlDoc && /\.md$/i.test(path) && !/\.excalidraw\.md$/i.test(path),
    filename: path.split('/').pop() || path,
    breadcrumb: isLinkedDocument
      ? linkedDocumentBreadcrumbBlock(path)
      : isExternalDocument
        ? path.slice(0, path.lastIndexOf('/')) || '/'
        : path.split('/').slice(0, -1).join(' / '),
  }
}
