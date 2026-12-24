import { useState } from 'react'
import { FieldRowBlock, FormActionsBlock, NumberFieldBlock, SidePanelBlock, TagsFieldBlock, TextFieldBlock } from '@/kit/UIKit'
import { TAB, type Laptop } from './laptopsBlock'

type Values = Pick<Laptop, 'title' | 'maker' | 'price' | 'weight' | 'likes' | 'dislikes'>

// One form to add a laptop and to change it. Only the name is needed: the rest can come when it is known.
export default function LaptopPanelBlock({ laptop, onClose, onSave }: { laptop: Laptop | null; onClose: () => void; onSave: (values: Values) => Promise<void> }) {
  const [values, setValues] = useState<Values>(() => ({
    title: laptop?.title ?? '', maker: laptop?.maker ?? '', price: laptop?.price ?? null, weight: laptop?.weight ?? null, likes: laptop?.likes ?? [], dislikes: laptop?.dislikes ?? [],
  }))
  const set = (patch: Partial<Values>) => setValues(current => ({ ...current, ...patch }))
  const [saving, setSaving] = useState(false)
  const [tried, setTried] = useState(false)
  const submit = async () => {
    setTried(true)
    if (!values.title.trim() || saving) return
    setSaving(true)
    await onSave({ ...values, title: values.title.trim() })
    setSaving(false)
  }
  return (
    <SidePanelBlock
      panelKey={`${TAB}-laptop`}
      eyebrow={laptop ? 'Laptop' : 'New laptop'}
      title={laptop?.title ?? 'Add a laptop'}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={<FormActionsBlock submitLabel={laptop ? 'Save' : 'Add laptop'} onCancel={onClose} busy={saving} />}
    >
      <TextFieldBlock label="Name" value={values.title} onChange={title => set({ title })} error={tried && !values.title.trim() ? 'A laptop needs a name.' : null} autoFocus={!laptop} />
      <TextFieldBlock label="Maker" value={values.maker} onChange={maker => set({ maker })} />
      <FieldRowBlock>
        <NumberFieldBlock label="Price" value={values.price} onChange={price => set({ price })} min={0} />
        <NumberFieldBlock label="Weight" value={values.weight} onChange={weight => set({ weight })} unit="kg" min={0} />
      </FieldRowBlock>
      <TagsFieldBlock label="What you like" value={values.likes} onChange={likes => set({ likes })} placeholder="Add a thing you like" />
      <TagsFieldBlock label="What you do not like" value={values.dislikes} onChange={dislikes => set({ dislikes })} placeholder="Add a thing you do not" />
    </SidePanelBlock>
  )
}
