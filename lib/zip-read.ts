// Reads a .zip in the browser (a WhatsApp export is one), a piece at a time so a big one is not held in memory. No imports.
// Stored and deflated entries only, which is what phones make; a zip over 4 GB or with a password is refused.

export interface ZipEntry { name: string; size: number; blob(): Promise<Blob> }

const bad = (why: string) => new Error(`This zip file could not be read (${why}).`)

async function bytes(file: Blob, from: number, to: number): Promise<DataView> {
  return new DataView(await file.slice(from, to).arrayBuffer())
}

export async function readZip(file: Blob): Promise<ZipEntry[]> {
  const tailStart = Math.max(0, file.size - 65557)
  const tail = await bytes(file, tailStart, file.size)
  let end = -1
  for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { end = i; break }
  if (end < 0) throw bad('it is not a zip, or it is cut short')
  const count = tail.getUint16(end + 10, true)
  const cdSize = tail.getUint32(end + 12, true)
  const cdAt = tail.getUint32(end + 16, true)
  if (cdAt === 0xffffffff || count === 0xffff) throw bad('it is too big')

  const cd = await bytes(file, cdAt, cdAt + cdSize)
  const text = new TextDecoder()
  const entries: ZipEntry[] = []
  let p = 0
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.byteLength || cd.getUint32(p, true) !== 0x02014b50) throw bad('its list of files is damaged')
    const flags = cd.getUint16(p + 8, true)
    const method = cd.getUint16(p + 10, true)
    const packed = cd.getUint32(p + 20, true)
    const size = cd.getUint32(p + 24, true)
    const nameLen = cd.getUint16(p + 28, true)
    const skip = cd.getUint16(p + 30, true) + cd.getUint16(p + 32, true)
    const local = cd.getUint32(p + 42, true)
    const name = text.decode(new Uint8Array(cd.buffer, p + 46, nameLen))
    p += 46 + nameLen + skip
    if (name.endsWith('/')) continue
    entries.push({
      name,
      size,
      async blob() {
        if (flags & 1) throw bad('it has a password')
        const head = await bytes(file, local, local + 30)
        if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) throw bad(`${name} is damaged`)
        const from = local + 30 + head.getUint16(26, true) + head.getUint16(28, true)
        const data = file.slice(from, from + packed)
        if (method === 0) return data
        if (method !== 8) throw bad(`${name} is packed in a way that is not supported`)
        return new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
      },
    })
  }
  return entries
}
