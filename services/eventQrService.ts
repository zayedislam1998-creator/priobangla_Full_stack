import QRCode from 'qrcode';

export async function generateQrDataUrl(text: string, width = 220): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

export async function generateQrSvg(text: string, width = 220): Promise<string> {
  return QRCode.toString(text, {
    type: 'svg',
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}
