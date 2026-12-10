import { isNativeApp } from './native'

/**
 * Hands a generated file to the user. On the web it triggers a browser download;
 * the Android WebView ignores `<a download>`, so there the file goes to the app's
 * cache directory and is offered through the system share sheet (save to Files,
 * Drive, email…). Cache storage needs no runtime permission.
 */
export async function saveBlob(blob: Blob, fileName: string): Promise<void> {
  if (isNativeApp()) {
    await shareNative(blob, fileName)
    return
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Give the browser a tick to start the download before releasing the handle.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function shareNative(blob: Blob, fileName: string): Promise<void> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ])
  const { uri } = await Filesystem.writeFile({
    path: fileName.replace(/[\\/]/g, '_'),
    data: await blobToBase64(blob),
    directory: Directory.Cache,
  })
  try {
    await Share.share({ title: fileName, files: [uri] })
  } catch (error) {
    // Dismissing the share sheet rejects; that is not a failed export.
    if (!/cancel/i.test(String((error as Error)?.message))) throw error
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
