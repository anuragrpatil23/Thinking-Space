import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { FileDropBlock } from '@/components/lego_blocks/units/ui/FileDropBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

const SHOWN = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.heic', '.heif']

/**
 * Takes in the photo of a thing: dropped, chosen, or from the phone's camera. It is saved in `folder`
 * and `onPhoto` gets its file name, to keep in a field of the thing; `TabPictureBlock` shows it.
 * The photos before it stay in the folder.
 */
export function TabPhotoDialogBlock({ tab, folder, hasPhoto = false, onPhoto, onClose }: {
  tab: string
  /** Vault-relative, inside the tab's folders. */
  folder: string
  /** There is one already, and this one takes its place. */
  hasPhoto?: boolean
  onPhoto: (name: string) => void
  onClose: () => void
}) {
  return (
    <DialogBlock title={hasPhoto ? 'Change the photo' : 'Add a photo'} description={hasPhoto ? 'The old photo stays in its folder.' : undefined} onClose={onClose}>
      <FileDropBlock
        tab={tab}
        folder={folder}
        label="Drop a photo here, or choose one"
        hint="From your phone or camera"
        accept={SHOWN.join(',')}
        quiet
        onSaved={(saved) => {
          const path = saved.find(file => file.path)?.path
          if (!path) return
          if (!SHOWN.some(ending => path.toLowerCase().endsWith(ending))) {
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
