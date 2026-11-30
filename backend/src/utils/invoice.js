const { brand } = require('../config/brand');

// Business details printed on invoices. Set these on the backend before taking real orders.
const business = () => ({
  name:    process.env.BUSINESS_LEGAL_NAME || '[Registered business name]',
  address: process.env.BUSINESS_ADDRESS || '[Registered business address]',
  state:   process.env.BUSINESS_STATE || '[State]',
  gstin:   process.env.BUSINESS_GSTIN || '[GSTIN]',
  email:   process.env.FROM_EMAIL || '',
});
const GST_RATE = () => Number(process.env.GST_RATE) || 5;

// HSN by fabric (silk woven fabric 5007, cotton 5208, man-made fibres 5407). Have your CA confirm these.
const HSN = [
  [/silk|banarasi|kanjivaram|kanchipuram|tussar|mysore|paithani|patola/i, '5007'],
  [/cotton|handloom|khadi|chanderi|kota|jamdani|linen/i, '5208'],
  [/georgette|chiffon|crepe|satin|organza|synthetic|polyester|net/i, '5407'],
];
const hsnFor = (item) => {
  const text = `${item.product?.attributes?.fabric || ''} ${item.name || ''}`;
  return (HSN.find(([re]) => re.test(text)) || [null, process.env.DEFAULT_HSN || '5007'])[1];
};

const esc = (s = '') => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Rupees in words, Indian numbering (lakh, crore)
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const twoDigits = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const threeDigits = (n) => (n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${twoDigits(n % 100)}` : ''}` : twoDigits(n));
function inWords(amount) {
  let n = Math.round(Number(amount) || 0);
  if (!n) return 'Zero Rupees Only';
  const parts = [];
  [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']].forEach(([size, label]) => {
    if (n >= size) { parts.push(`${threeDigits(Math.floor(n / size))} ${label}`); n %= size; }
  });
  if (n) parts.push(threeDigits(n));
  return `${parts.join(' ')} Rupees Only`;
}

function invoiceHtml(order) {
  const b = business();
  const rate = GST_RATE();
  const addr = order.shippingAddress || {};
  const intraState = String(addr.state || '').trim().toLowerCase() === String(b.state).trim().toLowerCase();
  const lines = order.items.map((i) => {
    const unit = i.price + (i.giftWrap ? i.giftWrapPrice || 0 : 0);
    const taxable = unit * i.quantity;
    return { ...i, unit, taxable, hsn: hsnFor(i), tax: (taxable * rate) / 100 };
  });
  const taxable = lines.reduce((s, l) => s + l.taxable, 0);
  const tax = order.tax ?? (taxable * rate) / 100;
  const deductions = [
    order.discount > 0 && ['Coupon discount', order.discount],
    order.pointsDiscount > 0 && ['Loyalty points', order.pointsDiscount],
  ].filter(Boolean);
  const cancelled = ['cancelled', 'returned', 'refunded'].includes(order.status);
  const date = new Date(order.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Invoice ${esc(order.invoiceNumber)}</title>
<style>
  body{font-family:Arial,Helvetica,sans-serif;color:#222;margin:0;padding:32px;font-size:13px}
  .sheet{max-width:820px;margin:0 auto;position:relative}
  h1{font-size:20px;letter-spacing:4px;margin:0}
  table{width:100%;border-collapse:collapse;margin-top:16px}
  th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;vertical-align:top}
  th{background:#f4f1ec;font-size:11px;text-transform:uppercase;letter-spacing:.5px}
  .r{text-align:right}.muted{color:#666}.grid{display:flex;gap:24px;margin-top:20px}.grid>div{flex:1}
  .totals td{border:none;padding:3px 8px}.totals .grand td{border-top:2px solid #222;font-weight:bold;font-size:15px}
  .stamp{position:absolute;top:110px;right:20px;border:3px solid #b00;color:#b00;padding:6px 14px;font-weight:bold;letter-spacing:3px;transform:rotate(-12deg)}
  .print{margin:0 0 20px;padding:8px 16px;background:#161311;color:#fff;border:0;cursor:pointer}
  @media print{.print{display:none}body{padding:0}}
</style></head><body><div class="sheet">
<button class="print" onclick="window.print()">Print / Save as PDF</button>
<div style="display:flex;justify-content:space-between;align-items:flex-start">
  <div><h1>${esc(brand().toUpperCase())}</h1><p class="muted" style="margin:6px 0 0">${esc(b.name)}<br>${esc(b.address)}<br>State: ${esc(b.state)}<br>GSTIN: ${esc(b.gstin)}${b.email ? `<br>${esc(b.email)}` : ''}</p></div>
  <div class="r"><h2 style="margin:0;font-size:18px">TAX INVOICE</h2><p style="margin:6px 0 0">Invoice no: <b>${esc(order.invoiceNumber)}</b><br>Date: ${esc(date)}<br>Order: #${esc(order.orderNumber)}<br>Payment: ${esc(order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online (Razorpay)')}</p></div>
</div>
${cancelled ? `<div class="stamp">${esc(order.status.toUpperCase())}</div>` : ''}
<div class="grid">
  <div><b>Bill to / Ship to</b><br>${esc(addr.fullName)}<br>${esc(addr.addressLine1)}${addr.addressLine2 ? `, ${esc(addr.addressLine2)}` : ''}<br>${esc(addr.city)}, ${esc(addr.state)} ${esc(addr.pincode)}<br>Phone: ${esc(addr.phone)}</div>
  <div><b>Place of supply</b><br>${esc(addr.state)}<br><br><b>Reverse charge</b><br>No</div>
</div>
<table>
  <thead><tr><th>#</th><th>Item</th><th>HSN</th><th class="r">Qty</th><th class="r">Rate (\u20b9)</th><th class="r">Taxable value (\u20b9)</th><th class="r">GST ${rate}% (\u20b9)</th></tr></thead>
  <tbody>${lines.map((l, n) => `<tr><td>${n + 1}</td><td>${esc(l.name)}${l.color ? `<br><span class="muted">${esc(l.color)}</span>` : ''}${l.giftWrap ? '<br><span class="muted">incl. gift wrap</span>' : ''}</td><td>${l.hsn}</td><td class="r">${l.quantity}</td><td class="r">${money(l.unit)}</td><td class="r">${money(l.taxable)}</td><td class="r">${money(l.tax)}</td></tr>`).join('')}</tbody>
</table>
<table class="totals" style="width:auto;margin-left:auto">
  <tr><td>Taxable value</td><td class="r">\u20b9${money(taxable)}</td></tr>
  ${intraState
    ? `<tr><td>CGST ${rate / 2}%</td><td class="r">\u20b9${money(tax / 2)}</td></tr><tr><td>SGST ${rate / 2}%</td><td class="r">\u20b9${money(tax / 2)}</td></tr>`
    : `<tr><td>IGST ${rate}%</td><td class="r">\u20b9${money(tax)}</td></tr>`}
  ${order.shippingCharge > 0 ? `<tr><td>Shipping${order.paymentMethod === 'cod' ? ' and COD fee' : ''}</td><td class="r">\u20b9${money(order.shippingCharge)}</td></tr>` : ''}
  ${deductions.map(([label, v]) => `<tr><td>${label}</td><td class="r">\u2212\u20b9${money(v)}</td></tr>`).join('')}
  <tr class="grand"><td>Total</td><td class="r">\u20b9${money(order.totalAmount)}</td></tr>
</table>
<p><b>Amount in words:</b> ${inWords(order.totalAmount)}</p>
<p class="muted" style="margin-top:40px">This is a computer-generated invoice and does not need a signature.<br>For ${esc(b.name)}</p>
</div></body></html>`;
}

module.exports = { invoiceHtml, inWords, hsnFor };
