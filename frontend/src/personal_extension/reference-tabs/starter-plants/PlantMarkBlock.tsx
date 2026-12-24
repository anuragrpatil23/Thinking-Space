import { InitialMarkBlock, TabPictureBlock } from '@/kit/UIKit'
import { TAB, photoPathOf, type Plant } from './plantsBlock'

/** What stands by a plant's name: its photo, or its first letter while it has none. */
export default function PlantMarkBlock({ plant }: { plant: Plant }) {
  const photo = photoPathOf(plant)
  if (photo) return <TabPictureBlock tab={TAB} path={photo} title={plant.title} size={44} />
  return <span className="flex h-11 w-11 items-center justify-center"><InitialMarkBlock name={plant.title} size={36} /></span>
}
