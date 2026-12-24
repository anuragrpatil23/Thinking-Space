const SHOWN = 5

/** The files a sync could not read, and why: the first five, and how many more. */
export default function UnreadFilesBlock({ files }: { files: Array<{ path: string; error: string }> }) {
  return (
    <>
      {files.slice(0, SHOWN).map((file, index) => (
        <p key={`${file.path}-${index}`} className="break-words"><span className="font-medium">{file.path}</span>: {file.error}</p>
      ))}
      {files.length > SHOWN && <p>and {(files.length - SHOWN).toLocaleString()} more</p>}
    </>
  )
}
