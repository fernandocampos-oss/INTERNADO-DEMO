import { ApiError } from '../http/errors';

export const MIN_XLSX_SIZE_BYTES = 500;
export const MAX_XLSX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_UNCOMPRESSED_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_COMPRESSION_RATIO = 50;

const ZIP_LOCAL_HEADER_MAGIC = 0x04034b50; // PK\x03\x04
const ZIP_CD_HEADER_MAGIC = 0x02014b50; // PK\x01\x02
const ZIP_EOCD_MAGIC = 0x06054b50; // PK\x05\x06

const PROHIBITED_ENTRY_PATTERNS = [
  /vbaproject/i,
  /macroenabled/i,
  /\.bin$/i,
  /\.exe$/i,
  /\.vbs$/i,
  /\.cmd$/i,
  /\.bat$/i,
  /\.dll$/i,
];

/**
 * Validates the raw in-memory buffer before any XLSX parsing:
 * 1. Checks file size bounds [500 B, 5 MB].
 * 2. Checks ZIP magic bytes (PK\x03\x04).
 * 3. Inspects ZIP Central Directory to protect against ZIP bombs and malicious compression ratios.
 * 4. Checks for prohibited entries such as macros (vbaProject.bin) and executables.
 *
 * Runs 100% in memory, leaves zero disk footprint.
 */
export function validateXlsxSecurity(buffer: Buffer): void {
  if (!Buffer.isBuffer(buffer)) {
    throw new ApiError(400, 'INVALID_INPUT', 'El archivo proporcionado no es un buffer válido');
  }

  // 1. File size bounds
  if (buffer.length < MIN_XLSX_SIZE_BYTES) {
    throw new ApiError(400, 'FILE_TOO_SMALL', 'El archivo es demasiado pequeño o está vacío');
  }

  if (buffer.length > MAX_XLSX_SIZE_BYTES) {
    throw new ApiError(413, 'FILE_TOO_LARGE', 'El archivo excede el tamaño máximo permitido de 5MB');
  }

  // 2. ZIP magic bytes
  if (buffer.readUInt32LE(0) !== ZIP_LOCAL_HEADER_MAGIC) {
    throw new ApiError(400, 'INVALID_FILE_FORMAT', 'El archivo no es un documento XLSX válido');
  }

  // 3. Locate End of Central Directory (EOCD)
  // EOCD is at least 22 bytes, located at the end of the file (up to 65557 bytes from the end if comment exists)
  let eocdOffset = -1;
  const minScan = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minScan; i--) {
    if (buffer.readUInt32LE(i) === ZIP_EOCD_MAGIC) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new ApiError(400, 'INVALID_ZIP_ARCHIVE', 'El archivo XLSX está dañado o no es un archivo ZIP válido');
  }

  const cdEntriesCount = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (cdOffset >= buffer.length) {
    throw new ApiError(400, 'INVALID_ZIP_ARCHIVE', 'Estructura ZIP corrupta en el archivo XLSX');
  }

  // 4. Traverse Central Directory
  let currentOffset = cdOffset;
  let totalUncompressedSize = 0;

  for (let i = 0; i < cdEntriesCount; i++) {
    if (currentOffset + 46 > buffer.length) {
      throw new ApiError(400, 'INVALID_ZIP_ARCHIVE', 'Estructura ZIP truncada en el archivo XLSX');
    }

    const sig = buffer.readUInt32LE(currentOffset);
    if (sig !== ZIP_CD_HEADER_MAGIC) {
      break;
    }

    const uncompressedSize = buffer.readUInt32LE(currentOffset + 24);
    const filenameLen = buffer.readUInt16LE(currentOffset + 28);
    const extraLen = buffer.readUInt16LE(currentOffset + 30);
    const commentLen = buffer.readUInt16LE(currentOffset + 32);

    if (currentOffset + 46 + filenameLen > buffer.length) {
      throw new ApiError(400, 'INVALID_ZIP_ARCHIVE', 'Nombre de archivo corrupto en estructura ZIP');
    }

    const filename = buffer.toString('utf8', currentOffset + 46, currentOffset + 46 + filenameLen);

    // Check for prohibited entries (macros, binaries)
    for (const pattern of PROHIBITED_ENTRY_PATTERNS) {
      if (pattern.test(filename)) {
        throw new ApiError(400, 'MACROS_PROHIBITED', 'El archivo contiene macros o componentes ejecutables no permitidos');
      }
    }

    totalUncompressedSize += uncompressedSize;

    // Check uncompressed size limit
    if (totalUncompressedSize > MAX_UNCOMPRESSED_SIZE_BYTES) {
      throw new ApiError(400, 'ZIP_BOMB_DETECTED', 'El archivo excede los límites seguros de descompresión (máx 20MB)');
    }

    currentOffset += 46 + filenameLen + extraLen + commentLen;
  }

  // Check compression ratio
  const compressionRatio = totalUncompressedSize / buffer.length;
  if (compressionRatio > MAX_COMPRESSION_RATIO && totalUncompressedSize > 1024 * 1024) {
    throw new ApiError(400, 'ZIP_BOMB_DETECTED', 'Ratio de compresión sospechoso en archivo XLSX');
  }
}
