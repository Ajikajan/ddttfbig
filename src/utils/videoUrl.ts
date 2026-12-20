export type PlatformId = 'tiktok' | 'instagram' | 'facebook' | 'youtube';

export interface ParsedVideoUrl {
  valid: boolean;
  platform: PlatformId | null;
  normalizedUrl: string;
  error?: string;
}

export interface PlatformInfo {
  id: PlatformId;
  name: string;
  shortName: string;
  exampleHint: string;
  steps: { title: string; detail: string }[];
}

export const PLATFORM_DETAILS: Record<PlatformId, PlatformInfo> = {
  tiktok: {
    id: 'tiktok',
    name: 'TikTok',
    shortName: 'TikTok',
    exampleHint: 'Contoh: https://vt.tiktok.com/... atau https://www.tiktok.com/@akun/video/...',
    steps: [
      {
        title: 'Buka video di aplikasi TikTok',
        detail: 'Pilih video yang ingin disimpan ke galeri HP Bapak.',
      },
      {
        title: 'Tekan tombol Bagikan (tanda panah)',
        detail: 'Ada di sisi kanan bawah layar video.',
      },
      {
        title: 'Pilih Salin Tautan',
        detail: 'Setelah muncul tulisan tautan disalin, kembali ke halaman ini.',
      },
      {
        title: 'Tekan Tempel Link lalu Ambil Video',
        detail: 'Pilih tombol HD Tanpa Watermark untuk menyimpan video yang jernih.',
      },
    ],
  },
  instagram: {
    id: 'instagram',
    name: 'Instagram',
    shortName: 'Instagram',
    exampleHint: 'Contoh: https://www.instagram.com/reel/... atau /p/...',
    steps: [
      {
        title: 'Buka Reels atau video di Instagram',
        detail: 'Pastikan akun pemilik video tidak dikunci (privat).',
      },
      {
        title: 'Tekan ikon pesawat kertas (Bagikan)',
        detail: 'Atau tekan titik tiga di pojok kanan video.',
      },
      {
        title: 'Pilih Salin Tautan',
        detail: 'Tunggu sampai muncul notifikasi link tersalin.',
      },
      {
        title: 'Tempel di kotak atas lalu Ambil Video',
        detail: 'Tunggu sebentar, lalu tekan Simpan Video HD.',
      },
    ],
  },
  facebook: {
    id: 'facebook',
    name: 'Facebook',
    shortName: 'Facebook',
    exampleHint: 'Contoh: https://fb.watch/... atau https://www.facebook.com/reel/...',
    steps: [
      {
        title: 'Buka video atau Reels di Facebook',
        detail: 'Pastikan video bersifat publik agar bisa dibaca.',
      },
      {
        title: 'Tekan tombol Bagikan di bawah video',
        detail: 'Cari ikon panah melengkung bertuliskan Bagikan.',
      },
      {
        title: 'Pilih Salin Tautan',
        detail: 'Biasanya ada di baris tombol paling bawah.',
      },
      {
        title: 'Kembali ke sini dan tekan Tempel Link',
        detail: 'Lalu tekan Ambil Video dan pilih kualitas HD.',
      },
    ],
  },
  youtube: {
    id: 'youtube',
    name: 'YouTube Shorts',
    shortName: 'YT Shorts',
    exampleHint: 'Contoh: https://youtube.com/shorts/... atau https://youtu.be/...',
    steps: [
      {
        title: 'Buka video YouTube Shorts',
        detail: 'Video pendek vertikal atau video YouTube biasa.',
      },
      {
        title: 'Tekan tombol Bagikan',
        detail: 'Ikon panah di sisi kanan layar Shorts.',
      },
      {
        title: 'Pilih Salin Link',
        detail: 'Link akan otomatis tersimpan sementara di HP.',
      },
      {
        title: 'Tempel di halaman ini & tekan Ambil Video',
        detail: 'Pilih video HD atau cukup suaranya saja (MP3).',
      },
    ],
  },
};

export const PLATFORM_ORDER: PlatformId[] = ['tiktok', 'instagram', 'facebook', 'youtube'];

const ALLOWED_HOST_RULES: { platform: PlatformId; hosts: string[] }[] = [
  {
    platform: 'tiktok',
    hosts: ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vt.tiktok.com', 'vm.tiktok.com'],
  },
  {
    platform: 'instagram',
    hosts: ['instagram.com', 'www.instagram.com', 'm.instagram.com', 'ddinstagram.com'],
  },
  {
    platform: 'facebook',
    hosts: [
      'facebook.com',
      'www.facebook.com',
      'm.facebook.com',
      'web.facebook.com',
      'mbasic.facebook.com',
      'fb.watch',
      'fb.com',
      'www.fb.com',
    ],
  },
  {
    platform: 'youtube',
    hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],
  },
];

export function extractFirstUrl(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (match) {
    return match[0].replace(/[).,;!?]+$/, '');
  }
  return trimmed;
}

export function isBlockedIpOrLocalhost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }

  // IPv4 literal check
  const ipv4 = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  // IPv6 private/link-local/loopback check
  if (lower.includes(':')) {
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isBlockedIpOrLocalhost(lower.slice(7));
    }
  }

  return false;
}

export function detectPlatformFromHostname(hostname: string): PlatformId | null {
  const lower = hostname.toLowerCase();
  for (const rule of ALLOWED_HOST_RULES) {
    if (rule.hosts.includes(lower)) {
      return rule.platform;
    }
  }
  return null;
}

export function parseVideoUrl(rawInput: string): ParsedVideoUrl {
  const extracted = extractFirstUrl(rawInput);
  if (!extracted) {
    return {
      valid: false,
      platform: null,
      normalizedUrl: '',
      error: 'Silakan tempel link video terlebih dahulu.',
    };
  }

  let candidate = extracted;
  if (!/^https?:\/\//i.test(candidate)) {
    // Only auto-prefix when it clearly looks like a domain
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return {
        valid: false,
        platform: null,
        normalizedUrl: '',
        error: 'Link tidak valid. Pastikan dimulai dengan https:// dari TikTok, Instagram, Facebook, atau YouTube Shorts.',
      };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      platform: null,
      normalizedUrl: '',
      error: 'Format link kurang tepat. Coba salin ulang link video dari aplikasinya.',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      platform: null,
      normalizedUrl: '',
      error: 'Hanya link http atau https yang diperbolehkan.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      platform: null,
      normalizedUrl: '',
      error: 'Link tidak didukung. Gunakan link video langsung.',
    };
  }

  if (isBlockedIpOrLocalhost(parsed.hostname)) {
    return {
      valid: false,
      platform: null,
      normalizedUrl: '',
      error: 'Alamat link ini tidak diizinkan.',
    };
  }

  const platform = detectPlatformFromHostname(parsed.hostname);
  if (!platform) {
    return {
      valid: false,
      platform: null,
      normalizedUrl: '',
      error: 'Link belum didukung. Saat ini hanya mendukung TikTok, Instagram, Facebook, dan YouTube Shorts.',
    };
  }

  return {
    valid: true,
    platform,
    normalizedUrl: parsed.toString(),
  };
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sanitizeFilename(rawTitle: string, platform: PlatformId, ext: string): string {
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4';
  const cleaned = rawTitle
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60)
    .replace(/-+$/g, '');
  const base = cleaned || `simpan-video-${platform}`;
  return `${base}.${safeExt}`;
}

export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (isBlockedIpOrLocalhost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}
