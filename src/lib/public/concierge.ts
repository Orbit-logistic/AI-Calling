export const NEXUS_CEO_WHATSAPP_URL = 'https://wa.me/9779840077623';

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
    ? 'यदि तपाईं मान्छेसँग कुरा गर्न चाहनुहुन्छ भने, हाम्रो कम्पनीका CEO श्री Rahul Sharma जीलाई WhatsApp मार्फत सम्पर्क गर्न सक्नुहुन्छ।'
    : 'If you would like to speak with a person, you can contact our CEO, Mr. Rahul Sharma, on WhatsApp.';
}
