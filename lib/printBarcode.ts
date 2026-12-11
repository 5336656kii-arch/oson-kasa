import { Platform } from 'react-native';
import { getPrinterConfig } from './printReceipt';

// Standard Code 128 patterns (indices 0..106)
// Each entry represents alternating bar/space widths; 0..105 sum to 11, 106 (STOP) sums to 13.
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

export function generateRandomBarcode(): string {
  const randomDigits = Math.floor(100000000 + Math.random() * 900000000).toString();
  return '200' + randomDigits;
}

export function generateCode128Svg(text: string, height = 46): string {
  const clean = (text || '200000000001').replace(/[^\x20-\x7E]/g, '');
  const values: number[] = [104]; // Start Code B
  let checksum = 104;

  for (let i = 0; i < clean.length; i++) {
    const val = clean.charCodeAt(i) - 32;
    values.push(val);
    checksum += val * (i + 1);
  }

  values.push(checksum % 103);
  values.push(106); // Stop

  const quietZone = 10;
  let x = quietZone;
  const rects: string[] = [];

  for (const val of values) {
    const pattern = CODE128_PATTERNS[val] || CODE128_PATTERNS[0];
    for (let j = 0; j < pattern.length; j++) {
      const w = Number(pattern[j]);
      const isBar = j % 2 === 0;
      if (isBar) {
        rects.push(`<rect x="${x}" y="0" width="${w}" height="${height}" fill="#000"/>`);
      }
      x += w;
    }
  }

  const totalWidth = x + quietZone;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${height}" style="width:100%;height:${height}px;display:block;shape-rendering:crispEdges;">${rects.join('')}</svg>`;
}

const escapeHtml = (str: string) =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export async function printBarcodeLabel(item: {
  name: string;
  price: number;
  code: string;
  copies?: number;
}) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return;
  }

  const config = getPrinterConfig();
  const copies = Math.max(1, Math.min(item.copies || 1, 50));
  const shopName =
    (typeof localStorage !== 'undefined' ? localStorage.getItem('shopName') : null) || 'iComp';
  const barcode = item.code?.trim() || generateRandomBarcode();

  // Try direct Wi-Fi TCP label printing via local bridge if configured
  if (config.barcodeMode === 'wifi' && config.barcodePrinterIp.trim()) {
    try {
      const res = await fetch('http://127.0.0.1:5000/api/print/barcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ip: config.barcodePrinterIp.trim(),
          port: config.barcodePrinterPort || 9100,
          shopName,
          labelSize: config.barcodeLabelSize || '58x40mm',
          item: { ...item, code: barcode, copies },
        }),
      });
      if (res.ok) return;
    } catch {}
  }

  const isSmallLabel = config.barcodeLabelSize === '40x30mm';
  const pageWidth = isSmallLabel ? '40mm' : '58mm';
  const pageHeight = isSmallLabel ? '30mm' : '40mm';
  const labelHeight = isSmallLabel ? '28mm' : '38mm';
  const barcodeWidth = isSmallLabel ? '34mm' : '48mm';
  const svg = generateCode128Svg(barcode, isSmallLabel ? 30 : 42);

  const labelsHtml = Array.from({ length: copies })
    .map(
      () => `
      <div class="label">
        <div class="shop">${escapeHtml(shopName)}</div>
        <div class="name">${escapeHtml(item.name)}</div>
        <div class="price">${(item.price || 0).toLocaleString('uz-UZ')} so'm</div>
        <div class="barcode-wrap">${svg}</div>
        <div class="code-text">${escapeHtml(barcode)}</div>
      </div>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Shtrix-kod - ${escapeHtml(item.name)}</title>
  <style>
    @page {
      size: ${pageWidth} ${pageHeight};
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: Arial, Helvetica, sans-serif;
      background: #fff;
      color: #000;
    }
    .label {
      width: ${pageWidth};
      height: ${labelHeight};
      padding: 2mm 3mm;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      text-align: center;
      page-break-after: always;
    }
    .label:last-child {
      page-break-after: auto;
    }
    .shop {
      font-size: 8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 1mm;
    }
    .name {
      font-size: 10px;
      font-weight: 700;
      max-width: 100%;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-bottom: 1mm;
    }
    .price {
      font-size: 12px;
      font-weight: 800;
      margin-bottom: 1.5mm;
    }
    .barcode-wrap {
      width: ${barcodeWidth};
      margin: 0 auto;
    }
    .code-text {
      font-family: 'Courier New', Courier, monospace;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 1px;
      margin-top: 1mm;
    }
  </style>
</head>
<body>
  ${labelsHtml}
</body>
</html>`;

  const existing = document.getElementById('icomp-barcode-frame') as HTMLIFrameElement | null;
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'icomp-barcode-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {}
    }, 150);
  }
}
