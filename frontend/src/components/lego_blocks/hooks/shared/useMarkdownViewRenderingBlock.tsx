import { useCallback, useMemo, useRef, useSyncExternalStore, type ComponentPropsWithoutRef, type Dispatch, type MouseEvent as ReactMouseEvent, type SetStateAction } from 'react'
import remarkGfm from 'remark-gfm'
import { markdownMathRemarkPluginsBlock } from '@/services/lego_blocks/integrations/markdownMathOnDemandBlock'
import { useFormulaPluginsBlock } from '@/components/lego_blocks/hooks/shared/useFormulaPluginsBlock'
import { markdownCodeHighlightRehypePluginsBlock } from '@/services/lego_blocks/integrations/markdownCodeHighlightPluginBlock'
import TikzDiagramBlock from '@/components/lego_blocks/units/TikzDiagramBlock'
import { markdownFenceRendererBlock, markdownFenceRenderersVersionBlock, subscribeMarkdownFenceRenderersBlock } from '@/services/lego_blocks/units/markdownFenceRendererBlock'
import { resolveMarkdownLinkFileOrch, resolveWikilinkAssetTargetOrch, remarkObsidianWikilinksOrch, resolveWikilinkTargetOrch } from '@/services/orchestrators/obsidianLinkOrch'
import { isThinkingSpaceWikilinkHrefBlock, parseThinkingSpaceWikilinkHrefBlock } from '@/services/lego_blocks/units/obsidianWikilinkBlock'
import { openFileInNewTabOrch, openExternalUrlOrch, openFileInNewWindowOrch } from '@/services/orchestrators/fileSystemOrch'
import { cn } from '@/lib/utils'
import { classifyMarkdownLinkTargetBlock, linkOpenPlaceBlock } from '@/services/lego_blocks/units/markdownLinkTargetBlock'
import { useLinkPreviewBlock } from '@/components/lego_blocks/hooks/useLinkPreviewBlock'
import { extractTextFromNode, isBlankLineMarkerText, rehypeNameTaskBoxesBlock, rehypeTrimBlockWhitespaceBlock } from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import { dateCellStyleBlock } from '@/components/lego_blocks/units/ui/markdownTableBlock'
import { NoteTableBlock } from '@/components/lego_blocks/units/ui/NoteTableBlock'
import { MarkdownWikilinkImageBlock } from '@/components/lego_blocks/units/MarkdownWikilinkImageBlock'

/** A paragraph that is one picture and nothing else, which may be wider than the words. */
function isPictureAloneBlock(node: unknown): boolean {
  const inside = ((node as { children?: { tagName?: string; value?: string }[] } | undefined)?.children ?? []).filter(child => child.value?.trim() !== '')
  return inside.length === 1 && inside[0].tagName === 'img'
}

function useRehypePluginsBlock(text: string) {
  const formulaPlugins = useFormulaPluginsBlock(text)
  return useMemo(
    () => [rehypeTrimBlockWhitespaceBlock, rehypeNameTaskBoxesBlock, ...formulaPlugins, ...markdownCodeHighlightRehypePluginsBlock],
    [formulaPlugins],
  )
}

/**
 * How a markdown document is rendered for reading: the remark and rehype plugins,
 * the link preview, and the elements links, paragraphs and images become. Moved out of
 * MarkdownDocumentBlock.tsx unchanged (2026-12-18).
 */
export function useMarkdownViewRenderingBlock({
  openLinkedPath,
  path,
  setNavigationError,
  renderedViewMarkdown,
}: {
  openLinkedPath: ((path: string) => void) | undefined
  path: string
  setNavigationError: Dispatch<SetStateAction<string | null>>
  renderedViewMarkdown: string
}) {
  const markdownRemarkPlugins = useMemo(
    () => [
      // Single ~ is "approximately" in notes (~$224B), not strikethrough.
      [remarkGfm, { singleTilde: false }] as [typeof remarkGfm, { singleTilde: boolean }],
      ...markdownMathRemarkPluginsBlock, remarkObsidianWikilinksOrch],
    [],
  )
  const markdownRehypePlugins = useRehypePluginsBlock(renderedViewMarkdown)
  const shouldRelaxWhitespacePreservation = useMemo(
    () => /```tikz\b|(^|[^\\])\$\$|(^|[^\\])\$[^$\n]+\$/m.test(renderedViewMarkdown),
    [renderedViewMarkdown],
  )

  type MarkdownAnchorProps = ComponentPropsWithoutRef<'a'> & { node?: unknown }
  type MarkdownParagraphProps = ComponentPropsWithoutRef<'p'> & { node?: unknown }
  type MarkdownImageProps = ComponentPropsWithoutRef<'img'> & { node?: unknown }
  const fenceRenderersVersion = useSyncExternalStore(subscribeMarkdownFenceRenderersBlock, markdownFenceRenderersVersionBlock)

  // Which note a link points at, for its hover card: the same resolution a click uses.
  const resolveLinkPreviewPath = useCallback(async (href: string): Promise<string | null> => {
    if (isThinkingSpaceWikilinkHrefBlock(href)) {
      const parsed = parseThinkingSpaceWikilinkHrefBlock(href)
      if (!parsed) return null
      const resolved = await resolveWikilinkTargetOrch({ currentPath: path, target: parsed.target })
      const resolvedPath = resolved.path ?? await resolveWikilinkAssetTargetOrch({ currentPath: path, target: parsed.target })
      return resolvedPath && resolvedPath !== path ? resolvedPath : null
    }
    const linkTarget = classifyMarkdownLinkTargetBlock(href)
    if (linkTarget.kind !== 'vault') return null
    const resolvedPath = await resolveMarkdownLinkFileOrch({ currentPath: path, path: linkTarget.path })
      ?? (await resolveWikilinkTargetOrch({ currentPath: path, target: linkTarget.path })).path
    return resolvedPath && resolvedPath !== path ? resolvedPath : null
  }, [path])
  const linkPreview = useLinkPreviewBlock(resolveLinkPreviewPath)
  const { show: showLinkPreview, hide: hideLinkPreview } = linkPreview

  // Asked for at the click: a page that hands over a new function, as the Explorer does on a return
  // visit, would otherwise make new components, and with them the whole note anew.
  const openLinkedPathRef = useRef(openLinkedPath)
  openLinkedPathRef.current = openLinkedPath

  const markdownComponents = useMemo(() => {
    return {
      a: ({ node: _node, href, children, ...props }: MarkdownAnchorProps) => {
        const isWikilink = isThinkingSpaceWikilinkHrefBlock(href)

        const onClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
          if (!isWikilink || !href) {
            props.onClick?.(event)
            if (event.defaultPrevented) return
            // Plain markdown links are routed here: the browser default would
            // navigate the app document itself to the href.
            const linkTarget = classifyMarkdownLinkTargetBlock(href)
            if (linkTarget.kind === 'other') return
            event.preventDefault()
            setNavigationError(null)

            if (linkTarget.kind === 'anchor') {
              document.getElementById(linkTarget.fragment)?.scrollIntoView({ block: 'start' })
              return
            }
            if (linkTarget.kind === 'external') {
              void openExternalUrlOrch(linkTarget.url).catch((err) => {
                setNavigationError(err instanceof Error ? err.message : 'Failed to open link')
              })
              return
            }

            const openPlace = linkOpenPlaceBlock(event)
            void (async () => {
              try {
                const resolvedPath = await resolveMarkdownLinkFileOrch({
                  currentPath: path,
                  path: linkTarget.path,
                }) ?? (await resolveWikilinkTargetOrch({
                  currentPath: path,
                  target: linkTarget.path,
                })).path

                if (!resolvedPath) {
                  setNavigationError(`Linked file not found: ${linkTarget.path}`)
                  return
                }
                if (resolvedPath === path) return
                if (openPlace === 'window') {
                  openFileInNewWindowOrch(resolvedPath)
                  return
                }
                // A view with nowhere to navigate (no open-path handler) keeps the old new-tab behaviour.
                if (openPlace === 'tab' || !openLinkedPathRef.current) {
                  openFileInNewTabOrch(resolvedPath)
                  return
                }
                openLinkedPathRef.current(resolvedPath)
              } catch (err) {
                setNavigationError(err instanceof Error ? err.message : 'Failed to open linked file')
              }
            })()
            return
          }
          event.preventDefault()
          setNavigationError(null)
          const openPlace = linkOpenPlaceBlock(event)

          const parsed = parseThinkingSpaceWikilinkHrefBlock(href)
          if (!parsed) {
            setNavigationError('Invalid wikilink target.')
            return
          }

          void (async () => {
            try {
              const resolved = await resolveWikilinkTargetOrch({
                currentPath: path,
                target: parsed.target,
              })

              const resolvedPath = resolved.path ?? await resolveWikilinkAssetTargetOrch({
                currentPath: path,
                target: parsed.target,
              })

              if (!resolvedPath) {
                setNavigationError(`Linked file not found: [[${parsed.target}]]`)
                return
              }

              if (resolvedPath === path) return
              if (openPlace === 'window') {
                openFileInNewWindowOrch(resolvedPath)
                setNavigationError(null)
                return
              }
              if (openPlace === 'tab') {
                openFileInNewTabOrch(resolvedPath)
                setNavigationError(null)
                return
              }

              if (!openLinkedPathRef.current) {
                setNavigationError('Linked file navigation is unavailable in this view.')
                return
              }

              openLinkedPathRef.current(resolvedPath)
              setNavigationError(null)
            } catch (err) {
              setNavigationError(err instanceof Error ? err.message : 'Failed to open linked file')
            }
          })()
        }

        return (
          <a
            {...props}
            href={href}
            onClick={(event) => { hideLinkPreview(); onClick(event) }}
            onMouseEnter={(event) => { if (href) showLinkPreview(href, event.currentTarget) }}
            onMouseLeave={hideLinkPreview}
            className={cn(props.className, isWikilink && 'cursor-pointer')}
          >
            {children}
          </a>
        )
      },
      p: ({ node, children, ...props }: MarkdownParagraphProps) => {
        const text = extractTextFromNode(children).replace(/\u00a0/g, ' ').trim()
        if (isBlankLineMarkerText(text)) {
          return <div className="ltm-markdown-blank-line" aria-hidden="true" />
        }
        return <p {...props} data-picture={isPictureAloneBlock(node) ? '' : undefined}>{children}</p>
      },
      table: NoteTableBlock,
      td: ({ node: _node, style, children, ...props }: ComponentPropsWithoutRef<'td'> & { node?: unknown }) => <td {...props} style={{ ...style, ...dateCellStyleBlock(children) }}>{children}</td>,
      img: ({ src, alt }: MarkdownImageProps) => (
        <MarkdownWikilinkImageBlock
          src={src}
          alt={alt}
          currentPath={path}
        />
      ),
      code: ({ className, children, ...props }: any) => {
        const lang = /language-(\w+)/.exec(className || '')?.[1]
        if (lang === 'tikz') {
          const source = Array.isArray(children) ? children.join('') : String(children ?? '')
          return <TikzDiagramBlock source={source.replace(/\n$/, '')} />
        }
        const fence = lang ? markdownFenceRendererBlock(lang) : undefined
        if (fence) {
          const source = Array.isArray(children) ? children.join('') : String(children ?? '')
          return <>{fence.render(source.replace(/\n$/, ''), path)}</>
        }
        return <code className={className} {...props}>{children}</code>
      },
    }
  // fenceRenderersVersion: a renderer that loads later redraws the fences
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, fenceRenderersVersion, showLinkPreview, hideLinkPreview])

  return { markdownRemarkPlugins, markdownRehypePlugins, shouldRelaxWhitespacePreservation, linkPreview, markdownComponents }
}
