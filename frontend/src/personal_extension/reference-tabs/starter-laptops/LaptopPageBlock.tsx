import { useState } from 'react'
import { Camera, Columns2, FileText, Pencil } from 'lucide-react'
import {
  APP_ICONS, BannerBlock, EmptyStateBlock, LoadingStateBlock, StateLineBlock, SummaryPanelBlock, TabPageBlock, TabPictureBlock, TabSectionBlock,
  TextInPlaceBlock, WorkspacePanelBlock, WorkspaceSegmentedBlock,
} from '@/kit/UIKit'
import { TabPhotoDialogBlock } from '@/kit/DataKit'
import { useOpenVaultFileBlock } from '@/kit/DocumentKit'
import LikesBlock from './LikesBlock'
import { STAGES, STAGE_LABEL, TAB, WISHES, photoPathOf, photosFolderOf, type Laptop, type Stage } from './laptopsBlock'
import { comparedWith, lacksOf } from './rankBlock'

// One laptop's own page: its photo, its place among the others and why, what was liked, and notes.

interface Doing {
  ranked: Laptop[]
  onChange: (patch: { photo?: string; body?: string }) => void
  onEdit: (laptop: Laptop) => void
  onMove: (laptop: Laptop, stage: Stage) => void
  onSetAside: (laptop: Laptop) => void
  onCompare: (id: string, other: string) => void
}

export default function LaptopPageBlock({ laptop, loading, onBack, ...doing }: Doing & { laptop: Laptop | null; loading: boolean; onBack: () => void }) {
  if (laptop) return <LaptopPage laptop={laptop} {...doing} />
  return (
    <TabPageBlock title={loading ? 'Opening the laptop…' : 'This laptop is gone'}>
      {loading ? <LoadingStateBlock rows={3} label="Opening the laptop" /> : <EmptyStateBlock title="It is no longer here" description="Its folder may have been moved or renamed in your vault." action={{ label: 'Back to Best', icon: APP_ICONS.back, onClick: onBack }} />}
    </TabPageBlock>
  )
}

function LaptopPage({ laptop, ranked, onChange, onEdit, onMove, onSetAside, onCompare }: Doing & { laptop: Laptop }) {
  const openFile = useOpenVaultFileBlock()
  const [choosingPhoto, setChoosingPhoto] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const photo = photoPathOf(laptop)
  const place = ranked.indexOf(laptop)
  const lacks = lacksOf(laptop, WISHES)
  // Against the best; the best itself, against the next.
  const rival = ranked[place === 0 ? 1 : 0]
  const why = rival && place >= 0 ? comparedWith(laptop, rival, WISHES) : null
  const bringBack = () => onMove(laptop, laptop.stage)

  return (
    <TabPageBlock
      title={laptop.title}
      description={laptop.maker || 'No maker yet'}
      actions={[
        { key: 'edit', label: 'Change details', icon: Pencil, onClick: () => onEdit(laptop) },
        { key: 'photo', label: photo ? 'Change photo' : 'Add photo', icon: Camera, onClick: () => setChoosingPhoto(true) },
        ...(rival && !laptop.setAside ? [{ key: 'compare', label: `Compare with ${rival.title}`, icon: Columns2, onClick: () => onCompare(laptop.id, rival.id) }] : []),
        { key: 'open', label: 'Open its file', icon: FileText, onClick: () => openFile(laptop.path) },
        ...(laptop.setAside ? [] : [{ key: 'aside', label: 'Set aside…', destructive: true, onClick: () => onSetAside(laptop) }]),
      ]}
      toolbar={!laptop.setAside && <WorkspaceSegmentedBlock ariaLabel="Stage" size="md" value={laptop.stage} onChange={stage => onMove(laptop, stage)} options={STAGES.map(value => ({ value, label: STAGE_LABEL[value] }))} />}
      aside={(
        <>
          {photo && <TabPictureBlock tab={TAB} path={photo} title={laptop.title} maxHeight={320} />}
          <SummaryPanelBlock
            label="Its place"
            value={laptop.setAside ? 'Set aside' : lacks.length > 0 ? 'Not ranked yet' : place === 0 ? 'Best for you' : `${place + 1} of ${ranked.length}`}
            note={laptop.setAside ? undefined : lacks.length > 0 ? `It still needs its ${lacks.join(' and ')}.` : why && `${why.charAt(0).toUpperCase()}${why.slice(1)}, the ${place === 0 ? 'next ' : ''}best.`}
            rows={WISHES.map(wish => ({ label: wish.label, value: wish.valueOf(laptop) === null ? 'Not known yet' : wish.inWords(wish.valueOf(laptop)!) }))}
          />
        </>
      )}
    >
      {laptop.setAside && <BannerBlock tone="info" title="You set this laptop aside" action={{ label: 'Bring it back', onClick: bringBack }}>{laptop.aside_because || 'You gave no reason.'}</BannerBlock>}
      <TabSectionBlock title="What you liked, and did not">
        <WorkspacePanelBlock className="p-4">
          {laptop.likes.length + laptop.dislikes.length > 0 ? <LikesBlock laptop={laptop} /> : <StateLineBlock inline kind="empty">Nothing yet. Add it under “Change details” once you have tried it.</StateLineBlock>}
        </WorkspacePanelBlock>
      </TabSectionBlock>
      <TabSectionBlock title="Notes">
        <WorkspacePanelBlock className="p-4">
          <TextInPlaceBlock
            label="Notes"
            placeholder="Where you saw it, what to ask…"
            value={laptop.body}
            draft={draft}
            onDraft={setDraft}
            onCommit={(body) => { onChange({ body }); setDraft(null) }}
            className="text-reading"
          />
        </WorkspacePanelBlock>
      </TabSectionBlock>
      {choosingPhoto && <TabPhotoDialogBlock tab={TAB} folder={photosFolderOf(laptop)} hasPhoto={Boolean(photo)} onClose={() => setChoosingPhoto(false)} onPhoto={name => onChange({ photo: name })} />}
    </TabPageBlock>
  )
}
