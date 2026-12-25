import { useEffect, useState } from 'react'

const hasFile = e => [...(e.dataTransfer?.types ?? [])].includes('Files')

// Lets a file be dropped anywhere on the page. Returns whether one is being
// dragged. Without this, the browser would leave the app to open the file.
export function useFileDrop(onFile) {
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const over = e => {
      if (!hasFile(e)) return
      e.preventDefault()
      if (onFile) setDragging(true)
    }
    const leave = e => { if (e.relatedTarget === null) setDragging(false) }
    const drop = e => {
      if (!hasFile(e)) return
      e.preventDefault()
      setDragging(false)
      if (onFile && e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0])
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [onFile])

  return dragging
}
