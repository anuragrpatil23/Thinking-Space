import { DialogBlock, showTabErrorNoticeBlock } from '@/kit/UIKit'
import { FileDropBlock } from '@/kit/DataKit'
import { photosFolderOf, TAB, type Plant } from './plantsBlock'

const SHOWABLE = /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i

/** Takes a photo in. The ones before stay in the plant's folder. */
export default function PhotoDialogBlock({ plant, onClose, onPhoto }: { plant: Plant; onClose: () => void; onPhoto: (name: string) => void }) {
  return (
    <DialogBlock title={plant.photo ? 'Change the photo' : 'Add a photo'} description={plant.photo ? 'The old photo stays in the plant’s folder.' : undefined} onClose={onClose}>
      <FileDropBlock
        tab={TAB}
        folder={photosFolderOf(plant)}
        label="Drop a photo here, or choose one"
        hint="From your phone or camera"
        accept=".jpg,.jpeg,.png,.webp,.gif,.avif,.heic,.heif"
        quiet
        onSaved={(saved) => {
          const path = saved.find(file => file.path)?.path
          if (!path) return
          if (!SHOWABLE.test(path)) {
            showTabErrorNoticeBlock('This photo cannot be shown', new Error('Save it as a JPEG first, then add it again.'))
            return
          }
          onPhoto(path.slice(path.lastIndexOf('/') + 1))
          onClose()
        }}
      />
    </DialogBlock>
  )
}
