import { Platform } from 'react-native';

export interface ReceiptItem {
  name: string;
  quantity: number;
  price: number;
}

export interface ReceiptData {
  id: string;
  shopName?: string;
  items: ReceiptItem[];
  total: number;
  method: string;
  time?: string;
  date?: string;
}

export interface DiscoveredDevice {
  id: string;
  name: string;
  ip: string | null;
  port: number | null;
  portName?: string;
  driver?: string;
  type: 'wifi' | 'system';
  source: string;
}

export interface PrinterConfig {
  paperWidth: '58mm' | '80mm';
  autoPrint: boolean;
  shopPhone: string;
  footerText: string;
  // Receipt Printer Wi-Fi / System settings
  receiptMode: 'system' | 'wifi';
  receiptPrinterName: string;
  receiptPrinterIp: string;
  receiptPrinterPort: number;
  // Barcode / Label Printer Wi-Fi / System settings
  barcodeMode: 'system' | 'wifi';
  barcodePrinterName: string;
  barcodePrinterIp: string;
  barcodePrinterPort: number;
  barcodeLabelSize: '58x40mm' | '40x30mm';
  // Scanner settings
  scannerMode: 'hid' | 'wifi';
  scannerIp: string;
}

const DEFAULT_CONFIG: PrinterConfig = {
  paperWidth: '80mm',
  autoPrint: false,
  shopPhone: '',
  footerText: 'Xaridingiz uchun rahmat!',
  receiptMode: 'system',
  receiptPrinterName: '',
  receiptPrinterIp: '',
  receiptPrinterPort: 9100,
  barcodeMode: 'system',
  barcodePrinterName: '',
  barcodePrinterIp: '',
  barcodePrinterPort: 9100,
  barcodeLabelSize: '58x40mm',
  scannerMode: 'hid',
  scannerIp: '',
};

const BRIDGE_URL = 'http://127.0.0.1:5000/api';

export function getPrinterConfig(): PrinterConfig {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') {
    return DEFAULT_CONFIG;
  }
  try {
    const raw = localStorage.getItem('icomp_printer_config');
    if (raw) {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
    }
  } catch {}
  return DEFAULT_CONFIG;
}

export function savePrinterConfig(patch: Partial<PrinterConfig>): PrinterConfig {
  const next = { ...getPrinterConfig(), ...patch };
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    localStorage.setItem('icomp_printer_config', JSON.stringify(next));
  }
  return next;
}

export async function discoverWifiDevices(): Promise<{
  bridgeOnline: boolean;
  subnets: Array<{ interfaceName: string; localIp: string; prefix: string }>;
  devices: DiscoveredDevice[];
}> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(`${BRIDGE_URL}/devices/scan`, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      return {
        bridgeOnline: true,
        subnets: data.subnets || [],
        devices: data.devices || [],
      };
    }
  } catch {}

  return {
    bridgeOnline: false,
    subnets: [],
    devices: [],
  };
}

export async function testWifiPrinterIp(ip: string, port = 9100): Promise<{ reachable: boolean; bridgeOnline: boolean }> {
  try {
    const res = await fetch(`${BRIDGE_URL}/devices/test-tcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ip: ip.trim(), port }),
    });
    if (res.ok) {
      const data = await res.json();
      return { reachable: Boolean(data.ok), bridgeOnline: true };
    }
  } catch {}
  return { reachable: false, bridgeOnline: false };
}

const escapeHtml = (str: string) =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export async function printReceipt(receipt: ReceiptData) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return;
  }

  const config = getPrinterConfig();
  const savedShopName =
    receipt.shopName ||
    (typeof localStorage !== 'undefined' ? localStorage.getItem('shopName') : null) ||
    'iComp';

  const now = new Date();
  const dateStr = receipt.date || now.toLocaleDateString('uz-UZ');
  const timeStr =
    receipt.time || now.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });

  // Try direct Wi-Fi TCP printing via local bridge if configured
  if (config.receiptMode === 'wifi' && config.receiptPrinterIp.trim()) {
    try {
      const res = await fetch(`${BRIDGE_URL}/print/receipt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ip: config.receiptPrinterIp.trim(),
          port: config.receiptPrinterPort || 9100,
          shopName: savedShopName,
          phone: config.shopPhone,
          footerText: config.footerText,
          receipt: { ...receipt, date: dateStr, time: timeStr },
        }),
      });
      if (res.ok) {
        return;
      }
    } catch {}
  }

  const widthCss = config.paperWidth === '58mm' ? '58mm' : '80mm';
  const fontSize = config.paperWidth === '58mm' ? '11px' : '12px';

  const itemsHtml = receipt.items
    .map(
      (item) => `
      <tr>
        <td class="name" colspan="2">${escapeHtml(item.name)}</td>
      </tr>
      <tr class="qty-row">
        <td>${item.quantity} x ${item.price.toLocaleString('uz-UZ')}</td>
        <td class="right">${(item.quantity * item.price).toLocaleString('uz-UZ')}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Chek #${escapeHtml(receipt.id)}</title>
  <style>
    @page {
      size: ${widthCss} auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      width: ${widthCss};
      padding: 6px 8px 14px;
      font-family: 'Courier New', Courier, monospace;
      font-size: ${fontSize};
      color: #000;
      background: #fff;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .shop-title {
      font-size: 16px;
      font-weight: 800;
      margin-bottom: 2px;
      text-transform: uppercase;
    }
    .meta {
      font-size: 10px;
      margin-bottom: 6px;
      line-height: 1.4;
    }
    .divider {
      border-top: 1px dashed #000;
      margin: 6px 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    td {
      padding: 2px 0;
      vertical-align: top;
    }
    td.name {
      font-weight: 700;
      padding-top: 4px;
    }
    tr.qty-row td {
      font-size: 11px;
      padding-bottom: 3px;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      font-size: 15px;
      font-weight: 800;
      margin: 6px 0;
    }
    .method-row {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      margin-bottom: 4px;
    }
    .footer {
      margin-top: 8px;
      text-align: center;
      font-size: 11px;
      line-height: 1.4;
    }
  </style>
</head>
<body>
  <div class="center">
    <div class="shop-title">${escapeHtml(savedShopName)}</div>
    ${config.shopPhone ? `<div class="meta">Tel: ${escapeHtml(config.shopPhone)}</div>` : ''}
    <div class="meta">
      Chek: #${escapeHtml(receipt.id.slice(-6))}<br/>
      Sana: ${escapeHtml(dateStr)} ${escapeHtml(timeStr)}
    </div>
  </div>
  <div class="divider"></div>
  <table>
    <tbody>
      ${itemsHtml}
    </tbody>
  </table>
  <div class="divider"></div>
  <div class="total-row">
    <span>JAMI:</span>
    <span>${receipt.total.toLocaleString('uz-UZ')} so'm</span>
  </div>
  <div class="method-row">
    <span>To'lov turi:</span>
    <span class="bold">${escapeHtml(receipt.method)}</span>
  </div>
  <div class="divider"></div>
  <div class="footer">
    ${escapeHtml(config.footerText)}<br/>
    <span style="font-size: 10px;">iComp POS</span>
  </div>
</body>
</html>`;

  const existing = document.getElementById('icomp-print-frame') as HTMLIFrameElement | null;
  if (existing) {
    existing.remove();
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'icomp-print-frame';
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
