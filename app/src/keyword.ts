/** Strict Telegram input v1.1. Every accepted value is an explicit assertion. */
export type KeywordError =
  | 'E_CAPTION_TOO_LONG' | 'E_FIELD_UNKNOWN' | 'E_FIELD_DUPLICATE' | 'E_VALUE_EMPTY'
  | 'E_SP_REQUIRED' | 'E_SP_AMBIGUOUS' | 'E_TAG_UNKNOWN' | 'E_SIZE_AMBIGUOUS'
  | 'E_PRICE_UNCONFIRMED' | 'E_FACT_CONFLICT' | 'E_TIME_INVALID';

export interface StructuredFields {
  product: string | null;
  tags: string[];
  size: string | null;
  priceVnd: number | null;
  stock: string | null;
  type: string;
  note: string | null;
  platforms: string[] | 'auto';
  time: string | 'auto';
  priority: 'normal' | 'high';
  showPrice: boolean;
  expiresAt: string | null;
}

const knownKeys = new Set(['SP', 'TAG', 'SIZE', 'PRICE', 'STOCK', 'TYPE', 'NOTE', 'PLATFORM', 'TIME', 'PRIORITY', 'SHOW_PRICE', 'EXP']);
const products: Record<string, string> = {
  'ca moi': 'Cá mòi', 'moi': 'Cá mòi',
  'ca nuc': 'Cá nục', 'nuc': 'Cá nục',
  'ca nuc goc': 'Cá nục gốc', 'nuc goc': 'Cá nục gốc',
  'ca nuc xanh': 'Cá nục xanh', 'nuc xanh': 'Cá nục xanh',
  'ca nuc do': 'Cá nục đỏ', 'nuc do': 'Cá nục đỏ',
  'ca ho': 'Cá hố', 'ho': 'Cá hố',
  'ca chim': 'Cá chim', 'chim': 'Cá chim',
  'ca chim nau': 'Cá chim nâu', 'chim nau': 'Cá chim nâu',
  'ca dia': 'Cá dìa', 'dia': 'Cá dìa',
  'ca do': 'Cá dò', 'do': 'Cá dò',
  'ca dong': 'Cá đổng', 'dong': 'Cá đổng',
  'ca ngan': 'Cá ngân', 'ngan': 'Cá ngân',
  'ca doi': 'Cá đối', 'doi': 'Cá đối',
  'ca nhai': 'Cá nhái', 'nhai': 'Cá nhái',
  'ca trich': 'Cá trích', 'trich': 'Cá trích',
  'ca o': 'Cá ồ',
  'ca ngu bong': 'Cá ngừ bông', 'ngu bong': 'Cá ngừ bông',
  'ca thu': 'Cá thu', 'thu': 'Cá thu',
  'ca song': 'Cá sòng', 'song': 'Cá sòng',
  'ca com': 'Cá cơm', 'com': 'Cá cơm',
  'ca chi vang': 'Cá chỉ vàng', 'chi vang': 'Cá chỉ vàng',
  'muc la': 'Mực lá', 'muc ong': 'Mực ống', 'hau': 'Hàu'
};
const tags: Record<string, string> = {
  'hang hom nay': 'daily_stock', homnay: 'daily_stock', '#homnay': 'daily_stock',
  'hang moi': 'new_stock', '#hangmoi': 'new_stock',
  'khong gia': 'no_price', '#noprice': 'no_price',
  'ca luoi': 'fishing_method_assertion',
  'mon ngon': 'recipe', '#monngon': 'recipe',
  'so che': 'preparation', '#soche': 'preparation',
  'dong goi': 'packaging', '#donggoi': 'packaging',
  '#kienthuc': 'education', '#story': 'story', '#reels': 'reel_preference',
  '#urgent': 'priority_high', '#evergreen': 'evergreen_candidate', '#sale': 'promotion'
};
const types: Record<string, string> = {
  'ban hang': 'sales', 'mon ngon': 'recipe', 'kien thuc': 'education',
  'so che': 'preparation', 'cau chuyen': 'story', 'thuong hieu': 'brand', auto: 'auto'
};
const platformSet = new Set(['threads', 'fanpage', 'instagram', 'fbcanhan']);
const nonProductTypes = new Set(['preparation', 'story', 'brand']);
const offsetDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/;

function lookupKey(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .normalize('NFC').trim().toLocaleLowerCase('vi-VN').replace(/\s+/gu, ' ');
}

function validOffsetDate(value: string): boolean {
  return offsetDate.test(value) && Number.isFinite(Date.parse(value));
}

export function parseCaption(input: string, now = new Date()): {fields: StructuredFields; errors: KeywordError[]} {
  const errors: KeywordError[] = [];
  const raw = input.normalize('NFC');
  const values = new Map<string, string>();
  if (Array.from(raw).length > 1024) errors.push('E_CAPTION_TOO_LONG');
  for (const line of raw.split(/\r?\n/u)) {
    if (!line.trim()) continue;
    const colon = line.indexOf(':');
    if (colon < 1) { errors.push('E_FIELD_UNKNOWN'); continue; }
    const key = line.slice(0, colon).trim().toUpperCase();
    const value = line.slice(colon + 1).trim();
    if (!knownKeys.has(key)) { errors.push('E_FIELD_UNKNOWN'); continue; }
    if (values.has(key)) { errors.push('E_FIELD_DUPLICATE'); continue; }
    if (!value) { errors.push('E_VALUE_EMPTY'); continue; }
    values.set(key, value);
  }

  const productRaw = values.get('SP');
  const product = productRaw ? products[lookupKey(productRaw)] ?? null : null;
  if (productRaw && !product) errors.push('E_SP_AMBIGUOUS');
  const typeRaw = values.get('TYPE');
  const type = typeRaw ? types[lookupKey(typeRaw)] ?? '' : 'auto';
  if (!type) errors.push('E_FIELD_UNKNOWN');
  if (!product && !productRaw && !nonProductTypes.has(type)) errors.push('E_SP_REQUIRED');

  const tagValues: string[] = [];
  for (const rawTag of (values.get('TAG') ?? '').split(',')) {
    if (!rawTag.trim()) continue;
    const tag = tags[lookupKey(rawTag)];
    if (!tag) errors.push('E_TAG_UNKNOWN');
    else if (!tagValues.includes(tag)) tagValues.push(tag);
  }
  if (tagValues.includes('new_stock') && !values.has('EXP')) errors.push('E_FACT_CONFLICT');
  const size = values.get('SIZE') ?? null;
  if (size && !/^\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(?:con\/kg|kg|g|cm|mm)$/iu.test(size)) errors.push('E_SIZE_AMBIGUOUS');

  const priceRaw = values.get('PRICE');
  let priceVnd: number | null = null;
  if (priceRaw) {
    if (!/^[1-9]\d*$/u.test(priceRaw) || !Number.isSafeInteger(Number(priceRaw))) errors.push('E_PRICE_UNCONFIRMED');
    else priceVnd = Number(priceRaw);
  }
  const stock = values.get('STOCK') ?? null;
  if (stock && !/^(?:còn hàng|hết hàng|\d+(?:[.,]\d+)?\s*(?:kg|g|con|thùng|hộp))$/iu.test(stock)) errors.push('E_FACT_CONFLICT');
  if (stock === 'hết hàng' && tagValues.some(t => t === 'daily_stock' || t === 'new_stock')) errors.push('E_FACT_CONFLICT');
  if (stock === 'hết hàng' && type === 'sales') errors.push('E_FACT_CONFLICT');
  const showPriceRaw = values.get('SHOW_PRICE');
  if (showPriceRaw && !/^(yes|no)$/iu.test(showPriceRaw)) errors.push('E_FIELD_UNKNOWN');
  if (showPriceRaw?.toLowerCase() === 'yes' && priceVnd === null) errors.push('E_PRICE_UNCONFIRMED');
  const showPrice = showPriceRaw?.toLowerCase() === 'yes' && priceVnd !== null && !tagValues.includes('no_price');

  let platforms: string[] | 'auto' = 'auto';
  const platformRaw = values.get('PLATFORM');
  if (platformRaw && lookupKey(platformRaw) !== 'auto') {
    const requested = platformRaw.split(',').map(v => lookupKey(v));
    if (requested.some(v => !platformSet.has(v)) || requested.length !== new Set(requested).size) errors.push('E_FIELD_UNKNOWN');
    else platforms = requested;
  }
  const time = values.get('TIME') ?? 'auto';
  if (time !== 'auto' && (!validOffsetDate(time) || Date.parse(time) <= now.getTime())) errors.push('E_TIME_INVALID');
  const priorityRaw = values.get('PRIORITY') ?? 'normal';
  if (priorityRaw !== 'normal' && priorityRaw !== 'high') errors.push('E_FIELD_UNKNOWN');
  const exp = values.get('EXP') ?? null;
  if (exp && !validOffsetDate(exp) && !/^\d{4}-\d{2}-\d{2}$/u.test(exp)) errors.push('E_TIME_INVALID');
  if (exp && validOffsetDate(exp) && Date.parse(exp) <= now.getTime()) errors.push('E_TIME_INVALID');
  return {
    fields: {
      product, tags: tagValues, size, priceVnd, stock, type,
      note: values.get('NOTE') ?? null, platforms, time,
      priority: priorityRaw === 'high' || tagValues.includes('priority_high') ? 'high' : 'normal',
      showPrice, expiresAt: exp
    },
    errors: [...new Set(errors)]
  };
}
