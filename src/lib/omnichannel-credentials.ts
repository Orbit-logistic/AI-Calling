const credentialFields = {
  WHATSAPP: [
    { key: 'phone_number_id', label: 'WhatsApp Phone Number ID', type: 'text', placeholder: 'Phone Number ID' },
    { key: 'access_token', label: 'Permanent Access Token', type: 'password', placeholder: 'Access token' },
    { key: 'webhook_secret', label: 'Webhook Verify Token', type: 'password', placeholder: 'Webhook verify token' },
  ],
  MESSENGER: [
    { key: 'phone_number_id', label: 'Facebook Page ID', type: 'text', placeholder: 'Page ID' },
    { key: 'access_token', label: 'Page Access Token', type: 'password', placeholder: 'Access token' },
    { key: 'webhook_secret', label: 'Webhook Verify Token', type: 'password', placeholder: 'Webhook verify token' },
  ],
  INSTAGRAM: [
    { key: 'phone_number_id', label: 'Instagram Account ID', type: 'text', placeholder: 'Account ID' },
    { key: 'access_token', label: 'Instagram Access Token', type: 'password', placeholder: 'Access token' },
    { key: 'webhook_secret', label: 'Webhook Verify Token', type: 'password', placeholder: 'Webhook verify token' },
  ],
  TIKTOK: [
    { key: 'phone_number_id', label: 'TikTok Business / Shop ID', type: 'text', placeholder: 'Business or Shop ID' },
    { key: 'access_token', label: 'TikTok Access Token', type: 'password', placeholder: 'Access token' },
    { key: 'webhook_secret', label: 'Webhook Verify Token', type: 'password', placeholder: 'Webhook verify token' },
  ],
  TELEGRAM: [
    { key: 'access_token', label: 'Telegram Bot Token', type: 'password', placeholder: 'Bot token from BotFather' },
    { key: 'webhook_secret', label: 'Webhook Verify Token', type: 'password', placeholder: 'Webhook verify token' },
  ],
  CUSTOM_WEBHOOK: [
    { key: 'endpoint_url', label: 'Webhook URL', type: 'url', placeholder: 'https://example.com/webhook' },
    { key: 'access_token', label: 'Authorization Token', type: 'password', placeholder: 'Authorization token' },
    { key: 'webhook_secret', label: 'Webhook Verify Token', type: 'password', placeholder: 'Webhook verify token' },
  ],
} as const;

export const OMNICHANNEL_CREDENTIAL_FIELDS = credentialFields;

export type OmnichannelProvider = keyof typeof credentialFields;

export function isOmnichannelProvider(value: unknown): value is OmnichannelProvider {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(credentialFields, value);
}
