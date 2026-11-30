import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as Print from 'expo-print';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { ulid } from '@/utils/ids';

const MAX_RECEIPT_DIMENSION = 1280;
const RECEIPT_JPEG_QUALITY = 0.7;

function getDocDir(): string {
  return FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? '';
}

export function getReceiptsDir(): string {
  return `${getDocDir()}receipts/`;
}

export function getExportsDir(): string {
  return `${getDocDir()}exports/`;
}

export function getBackupsDir(): string {
  return `${getDocDir()}backups/`;
}

export async function ensureDir(dirUri: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(dirUri);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dirUri, { intermediates: true });
  }
}

export async function saveReceiptImage(uri: string): Promise<string> {
  const receiptsDir = getReceiptsDir();
  await ensureDir(receiptsDir);

  // Probe dimensions first so we only downscale along the longest edge (max 1280px)
  const probed = await ImageManipulator.manipulateAsync(uri, [], {
    format: ImageManipulator.SaveFormat.JPEG,
  });

  const actions: ImageManipulator.Action[] = [];
  if (probed.width > MAX_RECEIPT_DIMENSION || probed.height > MAX_RECEIPT_DIMENSION) {
    if (probed.width >= probed.height) {
      actions.push({ resize: { width: MAX_RECEIPT_DIMENSION } });
    } else {
      actions.push({ resize: { height: MAX_RECEIPT_DIMENSION } });
    }
  }

  const processed = await ImageManipulator.manipulateAsync(probed.uri, actions, {
    compress: RECEIPT_JPEG_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
  });

  const destUri = `${receiptsDir}${ulid()}.jpg`;
  await FileSystem.copyAsync({ from: processed.uri, to: destUri });
  return destUri;
}

export async function pickReceiptImage(
  source: 'camera' | 'library'
): Promise<string | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    if (res.canceled || res.assets.length === 0) return null;
    return res.assets[0].uri;
  }

  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
  });
  if (res.canceled || res.assets.length === 0) return null;
  return res.assets[0].uri;
}

export async function shareFile(
  uri: string,
  mimeType?: string
): Promise<boolean> {
  const available = await Sharing.isAvailableAsync();
  if (!available) return false;
  await Sharing.shareAsync(uri, mimeType ? { mimeType } : undefined);
  return true;
}

export interface PickedDocument {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
}

export async function pickDocument(
  mimeTypes: string | string[] = '*/*'
): Promise<PickedDocument | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: mimeTypes,
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled || res.assets.length === 0) return null;
  const asset = res.assets[0];
  return {
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType,
    size: asset.size,
  };
}

export async function printHtmlToPdf(html: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html });
  return uri;
}

export async function readTextFile(uri: string): Promise<string> {
  return FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
}

export async function writeTextFile(uri: string, content: string): Promise<void> {
  await FileSystem.writeAsStringAsync(uri, content, {
    encoding: FileSystem.EncodingType.UTF8,
  });
}

export async function readBase64File(uri: string): Promise<string> {
  return FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
}

export async function writeBase64File(uri: string, base64: string): Promise<void> {
  await FileSystem.writeAsStringAsync(uri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
}

export async function fileExists(uri: string): Promise<boolean> {
  const info = await FileSystem.getInfoAsync(uri);
  return info.exists;
}

export async function getFileSize(uri: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(uri);
  return info.exists && 'size' in info && typeof info.size === 'number'
    ? info.size
    : 0;
}

export async function deleteFileIfExists(uri: string): Promise<void> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  } catch {
    // Ignore deletion errors
  }
}

export async function listDirFiles(dirUri: string): Promise<string[]> {
  const info = await FileSystem.getInfoAsync(dirUri);
  if (!info.exists) return [];
  return FileSystem.readDirectoryAsync(dirUri);
}
