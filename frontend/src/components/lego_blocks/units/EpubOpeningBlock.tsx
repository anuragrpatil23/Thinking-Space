import { DocumentFailedBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

/** Over the desk while a book is not there to read: it is opening, or could not
    be opened. `top` clears the toolbar. */
export function EpubOpeningBlock({ loading, error, top }: { loading: boolean; error: string | null; top: string }) {
  return (
    <>
      {loading && !error && (
        <div className="absolute inset-0 flex">
          <LoadingStateBlock shape="pane" label="Opening the book" />
        </div>
      )}
      {error && (
        <div style={{ top }} className="absolute inset-x-0 bottom-0 flex">
          <DocumentFailedBlock what="This book" message={error} />
        </div>
      )}
    </>
  )
}
