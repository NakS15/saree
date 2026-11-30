import React from 'react';
import { formatPrice } from '../../utils/helpers';

// Same rules as the server; the server re-prices everything, this is only for showing the total
export const addonPriceFor = (a, catalog) => {
  if (!a || !catalog) return 0;
  return (a.fallPico ? catalog.fallPico.price : 0)
    + (a.blouseStitching ? catalog.blouseStitching.price : 0)
    + (a.giftWrap ? catalog.giftWrap.price : 0);
};

export default function FinishingOptions({ catalog, product, value, onChange }) {
  if (!catalog) return null;
  const set = (patch) => {
    const next = { ...value, ...patch };
    Object.keys(next).forEach((k) => { if (next[k] === false || next[k] === '') delete next[k]; });
    if (!next.blouseStitching) { delete next.blouseSize; delete next.blouseNotes; }
    if (!next.giftWrap) delete next.giftMessage;
    onChange(next);
  };
  const extra = addonPriceFor(value, catalog);

  return (
    <div className="border border-gray-200 rounded-xl p-4 space-y-3">
      <p className="text-sm font-semibold text-gray-700">Finishing <span className="font-normal text-gray-500">(optional, per saree)</span></p>

      <label className="flex items-start gap-3 text-sm cursor-pointer">
        <input type="checkbox" className="mt-0.5" checked={!!value.fallPico} onChange={(e) => set({ fallPico: e.target.checked })} />
        <span className="flex-1">Fall &amp; pico <span className="text-gray-500">so it is ready to wear</span></span>
        <span className="text-gray-700">+{formatPrice(catalog.fallPico.price)}</span>
      </label>

      {product.attributes?.blousePieceIncluded && (
        <div>
          <label className="flex items-start gap-3 text-sm cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={!!value.blouseStitching} onChange={(e) => set({ blouseStitching: e.target.checked })} />
            <span className="flex-1">Blouse stitching <span className="text-gray-500">from the included blouse piece</span></span>
            <span className="text-gray-700">+{formatPrice(catalog.blouseStitching.price)}</span>
          </label>
          {value.blouseStitching && (
            <div className="mt-2 ml-7 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-2">
              <select aria-label="Blouse size" className="input-field !py-2" value={value.blouseSize || ''} onChange={(e) => set({ blouseSize: e.target.value })}>
                <option value="">Bust size</option>
                {catalog.blouseSizes.map((s) => <option key={s} value={s}>{s} in</option>)}
              </select>
              <input className="input-field !py-2" maxLength={200} placeholder="Notes, e.g. sleeveless, back hook"
                value={value.blouseNotes || ''} onChange={(e) => set({ blouseNotes: e.target.value })} />
            </div>
          )}
        </div>
      )}

      <div>
        <label className="flex items-start gap-3 text-sm cursor-pointer">
          <input type="checkbox" className="mt-0.5" checked={!!value.giftWrap} onChange={(e) => set({ giftWrap: e.target.checked })} />
          <span className="flex-1">Gift wrap <span className="text-gray-500">with a handwritten note</span></span>
          <span className="text-gray-700">+{formatPrice(catalog.giftWrap.price)}</span>
        </label>
        {value.giftWrap && (
          <input className="input-field !py-2 mt-2 ml-7 w-[calc(100%-1.75rem)]" maxLength={150} placeholder="Gift message (optional)"
            value={value.giftMessage || ''} onChange={(e) => set({ giftMessage: e.target.value })} />
        )}
      </div>

      {extra > 0 && <p className="text-sm text-gray-700 pt-1 border-t border-gray-100">Finishing adds <strong>{formatPrice(extra)}</strong> per saree.</p>}
    </div>
  );
}
