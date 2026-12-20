export const NEXUS_CEO_WHATSAPP_URL = '/free-trial';

export function isNepaliText(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

export function isHumanHandoffRequest(text: string): boolean {
  const normalized = text.toLowerCase();
  return (
    /\b(?:talk|speak|connect|chat|contact|reach|call|message)\b.{0,40}\b(?:human|person|real person|agent|representative|someone|support|support staff|ceo|rahul(?: sharma)?)\b/.test(
      normalized
    ) ||
    /\b(?:human|person|real person|agent|representative|someone|support(?: staff)?|ceo|rahul(?: sharma)?)\b.{0,40}\b(?:please|can|could|may|want|need|with|to|talk|speak|contact|reach|call|message|number|whatsapp)\b/.test(
      normalized
    ) ||
    /(?:मान्छे|मानिस|मानव|व्यक्ति|कसै).{0,30}(?:कुरा|बोल्न|सम्पर्क|फोन|व्हाट्सएप|whatsapp)|(?:कुरा|बोल्न|सम्पर्क|फोन|व्हाट्सएप|whatsapp).{0,30}(?:मान्छे|मानिस|मानव|व्यक्ति|कसै)/.test(
      normalized
    ) ||
    /(?:सपोर्ट|सिइओ|राहुल(?: शर्मा)?).{0,30}(?:कुरा|बोल्न|सम्पर्क|फोन|व्हाट्सएप|whatsapp)|(?:कुरा|बोल्न|सम्पर्क|फोन|व्हाट्सएप|whatsapp).{0,30}(?:सपोर्ट|सिइओ|राहुल(?: शर्मा)?)/i.test(
      normalized
    )
  );
}

export function humanHandoffReply(isNepali: boolean): string {
  return isNepali
    ? 'यदि तपाईं हाम्रो टोलीसँग सिधै सम्पर्क गर्न चाहनुहुन्छ भने, कृपया Nexus AI Call (nexusaicall@gmail.com वा वेबसाइटको Contact / Free Trial फारम) मार्फत आफ्नो विवरण पठाउनुहोस्।'
    : 'If you would like to connect directly with our team, please reach out to Nexus AI Call via nexusaicall@gmail.com or our Contact / Free Trial form on nexusaicall.com.';
}
