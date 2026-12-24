import { InitialMarkBlock, TabPictureBlock } from '@/kit/UIKit'
import { TAB, photoPathOf, type Laptop } from './laptopsBlock'

/** What stands by a laptop's name: its photo, or its first letter while it has none. */
export default function LaptopMarkBlock({ laptop }: { laptop: Laptop }) {
  const photo = photoPathOf(laptop)
  if (photo) return <TabPictureBlock tab={TAB} path={photo} title={laptop.title} size={44} />
  return <span className="flex h-11 w-11 shrink-0 items-center justify-center"><InitialMarkBlock name={laptop.title} size={36} /></span>
}
