import React from 'react';
import { Link } from 'react-router-dom';
import siteConfig from '../config/siteConfig';
import InfoLayout, { Section, List } from './info/InfoLayout';

const c = siteConfig;
const inr = (n) => `\u20b9${n.toLocaleString('en-IN')}`;

export function AboutPage() {
  if (!c.marketplace) return (
    <InfoLayout eyebrow="About" title={`The story of ${c.brand}`} updated={false}
      intro={`${c.brand} is the label of designer ${c.designerName}: sarees designed in-house and released in small, limited drops.`}>
      <Section title="What we do">
        <p>
          Each collection is designed by {c.designerName} and made in small numbers with the weavers and craftspeople we work with directly.
          When a drop sells out, it is usually gone for good.
        </p>
      </Section>
      <Section title="Our promise">
        <List items={[
          'Designed in-house and released in limited drops.',
          'Every piece is checked by us before it ships.',
          `A ${c.returnWindowDays}-day return window on delivered orders.`,
          'Secure payments through Razorpay, with Cash on Delivery available on eligible orders.',
        ]} />
      </Section>
    </InfoLayout>
  );
  return (
    <InfoLayout eyebrow="About" title={`The story of ${c.brand}`} updated={false}
      intro="A curated marketplace for heritage weaves and designer sarees, bringing master weavers and independent designers to people who value craft.">
      <Section title="What we do">
        <p>
          {c.brand} brings together handloom weavers, ateliers and independent designers on one considered platform.
          Every seller is reviewed before they can list, and every piece is checked before it goes live, so what you see is what you can trust.
        </p>
        <p>
          From Banarasi and Kanjivaram silks to everyday handloom cottons and contemporary designer drapes, our collections are shown
          in small, thoughtful editions rather than endless catalogues.
        </p>
      </Section>
      <Section title="Our promise">
        <List items={[
          'Sellers are verified before they can list on the marketplace.',
          'Products are reviewed by our team before they are published.',
          `A ${c.returnWindowDays}-day return window on delivered orders.`,
          'Secure payments through Razorpay, with Cash on Delivery available on eligible orders.',
        ]} />
      </Section>
      <Section title="Work with us">
        <p>
          Are you a weaver, designer or atelier? <Link to="/seller-guidelines" className="underline decoration-gold-500 underline-offset-4">Read our seller guidelines</Link> or
          {' '}<Link to="/register?role=vendor" className="underline decoration-gold-500 underline-offset-4">apply to sell</Link>.
        </p>
      </Section>
    </InfoLayout>
  );
}

export function ContactPage() {
  return (
    <InfoLayout eyebrow="Contact" title="We're here to help" updated={false}
      intro="Questions about an order, a piece or a return? Write to us and we will get back to you.">
      <Section title="Customer support">
        <p>Email: <a href={`mailto:${c.supportEmail}`} className="underline decoration-gold-500 underline-offset-4">{c.supportEmail}</a></p>
        <p>Phone: {c.supportPhone}</p>
        <p>Hours: {c.supportHours}</p>
        <p>Please include your order number so we can help faster. You can find it under <Link to="/orders" className="underline decoration-gold-500 underline-offset-4">My Orders</Link>.</p>
      </Section>
      <Section title="Business details">
        <p>{c.legalName}</p>
        <p>{c.address}</p>
        <p>GSTIN: {c.gstin}</p>
      </Section>
      <Section title="Grievance officer">
        <p>For complaints about {c.marketplace ? 'the platform, a seller or a listing' : 'an order, a product or our service'}, contact our grievance officer:</p>
        <p>{c.grievanceOfficer.name}, <a href={`mailto:${c.grievanceOfficer.email}`} className="underline decoration-gold-500 underline-offset-4">{c.grievanceOfficer.email}</a></p>
        <p>We acknowledge complaints within 48 hours and aim to resolve them within one month.</p>
      </Section>
    </InfoLayout>
  );
}

export function ShippingPage() {
  return (
    <InfoLayout eyebrow="Shipping" title="Shipping & delivery"
      intro={`Orders are shipped across India and typically arrive in ${c.deliveryEstimate}.`}>
      <Section title="Charges">
        <List items={[
          `Standard delivery is free on orders above ${inr(c.freeShippingAbove)}; below that it is ${inr(c.standardShipping)}.`,
          `Express delivery is ${inr(c.expressShipping)}.`,
          `Cash on Delivery adds a ${inr(c.codFee)} handling fee.`,
          `GST of ${c.gstPercent}% is added at checkout and shown before you pay.`,
        ]} />
      </Section>
      <Section title="Delivery times">
        <p>
          The estimate above begins once your order is handed to the courier. Pieces that are woven or finished to order can take longer;
          the product page will say so. You will receive tracking details by email once your order ships, and you can follow it under <Link to="/orders" className="underline decoration-gold-500 underline-offset-4">My Orders</Link>.
        </p>
      </Section>
      <Section title="Cash on Delivery">
        <List items={[
          `Available only after you verify your email address.`,
          `On your first order, Cash on Delivery is limited to ${inr(c.codFirstOrderLimit)}.`,
          'You can have one Cash on Delivery order in progress at a time.',
        ]} />
      </Section>
      <Section title="Delivery issues">
        <p>If a parcel arrives damaged, or does not arrive within the estimate, write to us at {c.supportEmail} with your order number and photographs.</p>
      </Section>
    </InfoLayout>
  );
}

export function ReturnsPage() {
  return (
    <InfoLayout eyebrow="Returns" title="Returns & refunds"
      intro={`You can return a delivered order within ${c.returnWindowDays} days of delivery.`}>
      <Section title="Cancelling an order">
        <p>You can cancel an order from its page under <Link to="/orders" className="underline decoration-gold-500 underline-offset-4">My Orders</Link> while it is still Placed or Confirmed. Once it is being processed or shipped it can no longer be cancelled, but you may return it after delivery.</p>
      </Section>
      <Section title="Returning a delivered order">
        <List items={[
          `Open the order within ${c.returnWindowDays} days of delivery and choose Request return, with a short reason.`,
          'Pieces must be unworn, unwashed and with tags intact, in their original packaging.',
          'Our team reviews the request and approves it, after which a refund is issued.',
        ]} />
      </Section>
      <Section title="Refunds">
        <List items={[
          'Online payments are refunded to the original payment method; banks usually take 5-7 business days to show the credit.',
          'For Cash on Delivery orders we will contact you to arrange the refund.',
          'Shipping and Cash on Delivery fees are not refundable unless the item was damaged, defective or not as described.',
        ]} />
      </Section>
      <Section title="Items we cannot take back">
        <p>Pieces made to order, altered or stitched (for example blouses), and items returned worn, washed or without tags, cannot be returned unless they arrived damaged or defective.</p>
      </Section>
      <Section title="Need help?">
        <p>Write to {c.supportEmail} with your order number.</p>
      </Section>
    </InfoLayout>
  );
}

const FAQS = [
  ['How do I place an order?', 'Add pieces to your cart, then check out. You need a verified email address; we send a code to confirm it the first time you order.'],
  ['Which payment methods do you accept?', 'UPI, cards, net banking and wallets through Razorpay, plus Cash on Delivery on eligible orders.'],
  ['Is Cash on Delivery available?', `Yes, with a ${inr(c.codFee)} fee. On a first order it is limited to ${inr(c.codFirstOrderLimit)}, and you can have one Cash on Delivery order in progress at a time.`],
  ['How long does delivery take?', `Typically ${c.deliveryEstimate} after dispatch. Pieces made to order take longer and say so on the product page.`],
  ['How much is shipping?', `Free above ${inr(c.freeShippingAbove)}; ${inr(c.standardShipping)} below that. Express delivery is ${inr(c.expressShipping)}.`],
  ['Can I cancel my order?', 'Yes, while it is Placed or Confirmed. After that, you can return it once delivered.'],
  ['How do returns work?', `Request a return from your order page within ${c.returnWindowDays} days of delivery. See our Returns & refunds page for the full details.`],
  ['Are the pieces authentic?', c.marketplace
    ? 'Sellers are verified and every listing is reviewed before it is published. If you have a concern about a piece, tell us and we will look into it.'
    : 'Yes. Every piece is designed by us and checked before it ships. If you have a concern about a piece, tell us and we will look into it.'],
  ['How do I track my order?', 'Open My Orders and select the order. Tracking appears once it ships.'],
  ['I did not receive my verification code.', 'Check your spam folder, then use Resend code at checkout. A code is valid for 10 minutes.'],
];

export function FaqPage() {
  return (
    <InfoLayout eyebrow="FAQ" title="Frequently asked questions" updated={false}>
      <div className="divide-y divide-gray-200 border-y border-gray-200">
        {FAQS.map(([q, a]) => (
          <details key={q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-serif text-xl text-ink">
              {q}
              <span className="text-gold-600 text-2xl leading-none group-open:rotate-45 transition-transform">+</span>
            </summary>
            <p className="mt-3 text-gray-600 font-light leading-relaxed">{a}</p>
          </details>
        ))}
      </div>
      <p className="mt-10 text-gray-600 font-light">Still need help? <Link to="/contact" className="underline decoration-gold-500 underline-offset-4">Contact us</Link>.</p>
    </InfoLayout>
  );
}

export function PrivacyPage() {
  return (
    <InfoLayout eyebrow="Privacy" title="Privacy policy"
      intro={`This policy explains what personal information ${c.brand} collects, why, and the choices you have.`}>
      <Section title="What we collect">
        <List items={[
          'Account details: your name, email address, phone number and password (stored only as a one-way hash).',
          'Order details: delivery addresses, the items you buy, and your order and payment status.',
          'Content you provide: reviews and messages to our support team.',
          'Basic technical data needed to keep the service secure, such as logs and IP addresses.',
        ]} />
      </Section>
      <Section title="How we use it">
        <List items={[
          'To create your account, process and deliver your orders, and handle returns and refunds.',
          'To verify your email or phone and to protect against fraud and abuse.',
          'To send order, account and security messages. Marketing emails are only sent if you opt in.',
          'To suggest pieces you may like, based on what you buy, add to your cart or wishlist, and the products you open while signed in (we keep only your last 20 viewed products).',
          'To comply with legal and tax obligations.',
        ]} />
      </Section>
      <Section title="Who we share it with">
        <p>We share only what is needed with the services that help us run the store:</p>
        <List items={[
          'Razorpay processes payments. We do not see or store your full card details.',
          'Shipping partners receive your name, address and phone number to deliver your order.',
          ...(c.marketplace ? ['Sellers receive the details of orders for their own products, so they can fulfil them.'] : []),
          'Email and SMS providers deliver our messages; cloud hosting and database providers store our data in secure facilities.',
          'If you ask for order updates on WhatsApp at checkout, Meta (WhatsApp) receives your phone number and the order update messages.',
          ...(process.env.REACT_APP_SENTRY_DSN ? ['Sentry receives technical details when something on the site breaks (the page, browser and error), so we can fix it. It does not receive your payment details or what you type into forms.'] : []),
        ]} />
        <p>We do not sell your personal information.</p>
      </Section>
      <Section title="Cookies and local storage">
        <p>We use a secure cookie to keep you signed in and browser storage to hold your session and cart. These are essential for the site to work.</p>
        <p>With your permission only, we also use analytics and advertising cookies (Google Analytics, Google Ads and Meta) to measure visits and purchases and to improve our ads. If you allow them, we also tell Meta about your purchase directly from our server, with your email and phone scrambled (hashed) so they can only be matched, not read. You can accept or refuse them when you first visit, and change your choice any time with “Cookie settings” at the bottom of every page.</p>
        <p>We note which website or campaign link brought you to us (for example an Instagram post) and save it with your order, so we know which promotions work.</p>
      </Section>
      <Section title="Your rights">
        <p>
          You may ask us to access, correct or delete your personal information, or withdraw consent for marketing, by writing to {c.supportEmail}.
          We will respond within a reasonable time. Some information must be kept for tax and legal reasons.
        </p>
      </Section>
      <Section title="Security and retention">
        <p>We protect your data with encryption in transit, hashed passwords and access controls. We keep account and order information for as long as your account is active and as the law requires.</p>
      </Section>
      <Section title="Contact">
        <p>Questions about this policy: {c.supportEmail}. Grievance officer: {c.grievanceOfficer.name}, {c.grievanceOfficer.email}.</p>
      </Section>
    </InfoLayout>
  );
}

export function TermsPage() {
  return (
    <InfoLayout eyebrow="Terms" title="Terms of service"
      intro={`By using ${c.brand} you agree to these terms. Please read them carefully.`}>
      <Section title="Who we are">
        <p>{c.marketplace
          ? `${c.brand} is a marketplace operated by ${c.legalName}. Products are sold by independent sellers; we provide the platform, payments and support.`
          : `${c.brand} is operated by ${c.legalName}. All products are designed and sold by us.`}</p>
      </Section>
      <Section title="Your account">
        <p>You must provide accurate information and keep your password secure. You are responsible for activity on your account. We may suspend accounts that are used for fraud or abuse.</p>
      </Section>
      <Section title="Orders and pricing">
        <List items={[
          'Prices are in Indian Rupees and include or exclude taxes as shown at checkout.',
          'An order is confirmed when you receive our confirmation. We may cancel orders if an item is unavailable, a price was listed in error, or we suspect fraud, and we will refund any payment made.',
          `Cash on Delivery is subject to the limits described on our Shipping page.`,
        ]} />
      </Section>
      <Section title="Cancellations, returns and refunds">
        <p>
          These are governed by our <Link to="/returns" className="underline decoration-gold-500 underline-offset-4">Returns & refunds</Link> and <Link to="/shipping" className="underline decoration-gold-500 underline-offset-4">Shipping</Link> pages, which form part of these terms.
        </p>
      </Section>
      <Section title="Product information">
        <p>Handwoven pieces vary naturally, and colours can look different on different screens. We describe products as accurately as we can, but small variations are part of the craft and are not defects.</p>
      </Section>
      <Section title="Acceptable use">
        <List items={[
          'Do not misuse the site, attempt to access it by unauthorised means, or interfere with its operation.',
          'Do not post reviews that are false, abusive or infringe anyone\'s rights.',
          'Do not use the platform for unlawful activity.',
        ]} />
      </Section>
      <Section title="Intellectual property">
        <p>The {c.brand} name, designs and content belong to us{c.marketplace ? ' or our sellers' : ''} and may not be copied or reused without permission.</p>
      </Section>
      <Section title="Liability">
        <p>To the extent permitted by law, we are not liable for indirect or consequential loss, and our total liability for an order is limited to the amount you paid for it. Nothing in these terms limits your rights under applicable consumer protection law.</p>
      </Section>
      <Section title="Changes, law and disputes">
        <p>We may update these terms; the latest version is always on this page. These terms are governed by the laws of India and the courts at {c.jurisdiction} have jurisdiction, subject to your statutory rights.</p>
      </Section>
      <Section title="Contact">
        <p>{c.supportEmail}</p>
      </Section>
    </InfoLayout>
  );
}

export function SellerGuidelinesPage() {
  return (
    <InfoLayout eyebrow="For sellers" title="Seller guidelines"
      intro="Everything you need to know about selling on the marketplace, from applying to getting paid.">
      <Section title="How it works">
        <List items={[
          <>Create an account and <Link to="/register?role=vendor" className="underline decoration-gold-500 underline-offset-4">apply to sell</Link>.</>,
          'Complete your business profile and submit your KYC documents from the seller dashboard.',
          'Our team reviews your application. Once approved you can add products.',
          'Each product is reviewed before it is published, and again if you change its name, description, price or photos.',
          'When an order arrives, process it and ship it from your dashboard.',
        ]} />
      </Section>
      <Section title="What we ask of sellers">
        <List items={[
          'Sell only authentic products, described honestly: fabric, weave, size and colour.',
          'Use clear, well-lit photographs of the actual piece.',
          'Keep stock levels accurate and ship orders promptly.',
          `Honour our ${c.returnWindowDays}-day return policy on delivered orders.`,
          'Respond to customer and support questions in a timely way.',
        ]} />
      </Section>
      <Section title="Fees">
        <p>The platform charges a commission of {c.commissionPercent}% on each sale. Payment gateway charges may also apply.</p>
      </Section>
      <Section title="Not allowed">
        <List items={[
          'Counterfeit or misdescribed products, or false claims about fabric or origin.',
          'Taking customers or payments off the platform.',
          'Manipulating reviews or ratings.',
        ]} />
      </Section>
      <Section title="Questions">
        <p>Write to {c.supportEmail}.</p>
      </Section>
    </InfoLayout>
  );
}
