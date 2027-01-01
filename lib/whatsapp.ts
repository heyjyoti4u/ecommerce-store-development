import { supportWhatsApp as STORE_WHATSAPP } from './site'

/** Opens a ready-made message the customer sends to confirm an order. */
export function whatsappConfirmUrl(orderNumber: string, cashOnDelivery: boolean) {
  const text = `Hello ORO, I confirm my ${cashOnDelivery ? 'Cash on Delivery ' : ''}order ${orderNumber}. Please proceed with delivery.`
  return `https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent(text)}`
}
