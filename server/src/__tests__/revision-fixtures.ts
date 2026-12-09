// Fixture berkas revisi untuk test SBS-09. Berkas dibuat di memori, tanpa
// berkas biner di repository. CRC32 dihitung sendiri karena `zlib.crc32`
// baru tersedia sejak Node 22.2, sedangkan engines mengizinkan Node 22.0.
import zlib from 'node:zlib';

export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  content: string | Buffer;
  /** `true` = metode 8 (deflate), `false` = metode 0 (stored). */
  deflate?: boolean;
}

/** Membuat arsip ZIP sederhana (tanpa ZIP64) dari daftar entri. */
export function buildZip(entries: ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const raw = Buffer.isBuffer(entry.content) ? entry.content : Buffer.from(entry.content, 'utf8');
    const method = entry.deflate ? 8 : 0;
    const data = entry.deflate ? zlib.deflateRawSync(raw) : raw;
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // nama UTF-8
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    localParts.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);

    offset += local.length + name.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralDirectory, end]);
}

const DOCX_CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

const DOCM_CONTENT_TYPES = DOCX_CONTENT_TYPES.replace(
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml',
  'application/vnd.ms-word.document.macroEnabled.main+xml',
);

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const DOCUMENT_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Revisi Bab 1</w:t></w:r></w:p></w:body></w:document>`;

/** DOCX minimal yang valid. `deflate` meniru keluaran Word (entri terkompresi). */
export function createDocxBuffer(deflate = true): Buffer {
  return buildZip([
    { name: '[Content_Types].xml', content: DOCX_CONTENT_TYPES, deflate },
    { name: '_rels/.rels', content: ROOT_RELS, deflate },
    { name: 'word/document.xml', content: DOCUMENT_XML, deflate },
  ]);
}

/** Dokumen makro (.docm) yang diganti namanya menjadi .docx. */
export function createDocmBuffer(): Buffer {
  return buildZip([
    { name: '[Content_Types].xml', content: DOCM_CONTENT_TYPES, deflate: true },
    { name: '_rels/.rels', content: ROOT_RELS, deflate: true },
    { name: 'word/document.xml', content: DOCUMENT_XML, deflate: true },
    { name: 'word/vbaProject.bin', content: Buffer.alloc(16, 1) },
  ]);
}

/** Arsip ZIP biasa tanpa struktur Word. */
export function createPlainZipBuffer(): Buffer {
  return buildZip([{ name: 'catatan.txt', content: 'bukan dokumen Word', deflate: true }]);
}

/** PDF minimal dengan header `%PDF-` dan trailer `%%EOF`, opsional tepat `size` byte. */
export function createPdfBuffer(size?: number): Buffer {
  const head = Buffer.from('%PDF-1.4\n');
  const tail = Buffer.from('\n%%EOF\n');
  const padding = size === undefined ? 64 : size - head.length - tail.length;
  if (padding < 0) {
    throw new Error('Ukuran PDF fixture terlalu kecil');
  }
  return Buffer.concat([head, Buffer.alloc(padding, 0x20), tail]);
}

/** PDF yang terpotong: header ada, trailer `%%EOF` hilang. */
export function createTruncatedPdfBuffer(): Buffer {
  return Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(256, 0x20)]);
}
