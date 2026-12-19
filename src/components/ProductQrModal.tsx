import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X } from 'lucide-react';
import { formatINR } from '../lib/format.ts';

interface Props {
  productName: string;
  sku: string;
  barcode: string;
  size: string;
  color: string;
  price: number;
  onClose: () => void;
}

export default function ProductQrModal({ productName, sku, barcode, size, color, price, onClose }: Props) {
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    QRCode.toDataURL(barcode, { margin: 1, width: 160 }).then(setQrUrl).catch(() => setQrUrl(''));
  }, [barcode]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-xl border border-[#E6E0D6] bg-white p-6 text-[#171614] shadow-xl dark:border-[#2C2924] dark:bg-[#171512] dark:text-[#F4F1EB]">
        <div className="no-print mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Printable Garment Tag</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-[#656058] hover:bg-[#F3EFE8]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mx-auto flex flex-col items-center rounded-lg border border-dashed border-[#B08D57] bg-[#FAF8F4] p-5 text-center text-[#171614]">
          <p className="font-display text-xl font-semibold tracking-wide">Zari &amp; Ivory</p>
          <p className="mt-1 text-xs font-medium">{productName}</p>
          <p className="mt-0.5 text-[11px] text-[#656058]">{size} · {color}</p>
          {qrUrl && <img src={qrUrl} alt="Product QR Code" className="my-3 h-28 w-28" />}
          <div className="my-1 flex h-8 w-44 items-end justify-center gap-[2px]">
            {barcode.split('').map((ch, idx) => (
              <span
                key={idx}
                className="inline-block bg-[#171614]"
                style={{ width: (Number(ch) % 2) + 1.5, height: idx % 3 === 0 ? 28 : 22 }}
              />
            ))}
          </div>
          <p className="font-mono text-[11px] tracking-widest">{barcode}</p>
          <p className="mt-1 font-mono text-[10px] text-[#656058]">{sku}</p>
          <p className="mt-2 text-base font-semibold tabular-nums">MRP {formatINR(price)}</p>
          <p className="text-[9px] text-[#656058]">Inclusive of applicable taxes</p>
        </div>
        <button
          onClick={() => window.print()}
          className="no-print mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#171614] py-2.5 text-xs font-medium text-[#FAF8F4] hover:bg-[#2E2B26] dark:bg-[#D9C5A0] dark:text-[#171614]"
        >
          <Printer className="h-4 w-4" />
          Print Barcode / QR Tag
        </button>
      </div>
    </div>
  );
}
