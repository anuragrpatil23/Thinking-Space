import { useState } from 'react'
import { Button, DialogBlock, ListGroupBlock, ListRowBlock, TextFieldBlock, useTabTaskBlock, StateLineBlock } from '@/components/kit/UIKit'
import { findCities, type FoundCity } from './weatherBlock'

// Many places share a name, so the person picks from what the site found.
export default function AddCityDialogBlock({ onClose, onAdd }: { onClose: () => void; onAdd: (city: FoundCity) => Promise<void> }) {
  const [name, setName] = useState('')
  const [found, setFound] = useState<FoundCity[] | null>(null)
  const search = useTabTaskBlock(async () => { setFound(await findCities(name)) })
  const look = () => { if (name.trim() && !search.busy) void search.run() }
  return (
    <DialogBlock title="Add a city" description="Its forecast comes from Open-Meteo, every six hours." onClose={onClose} footer={<Button type="button" variant="outline" onClick={onClose}>Cancel</Button>}>
      <TextFieldBlock label="Name" value={name} onChange={setName} autoFocus onEnter={look} placeholder="Lisbon" hint="Press Enter to look it up." />
      {search.error && <StateLineBlock inline kind="failed">{search.error}</StateLineBlock>}
      {found?.length === 0 && <StateLineBlock inline kind="empty">No place has that name.</StateLineBlock>}
      {found && found.length > 0 && (
        <ListGroupBlock>
          {found.map(city => <ListRowBlock key={`${city.latitude},${city.longitude}`} title={city.title} subtitle={city.region} onClick={() => void onAdd(city)} />)}
        </ListGroupBlock>
      )}
    </DialogBlock>
  )
}
