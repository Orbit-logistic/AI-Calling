export interface NepalDialResult {
  cleanNumber: string;
  dialNumber: string;
  sipDialString: string;
}

/**
 * Formats a 10-digit Nepali mobile number into a Nepal-compatible SIP dial string:
 * SIP/<techPrefix>977<mobile_number>@<trunkName>
 */
export function buildNepalSipDialString(
  rawMobileNumber: string,
  techPrefix: string = '45454',
  trunkName: string = 'trunk'
): NepalDialResult {
  let cleanNumber = String(rawMobileNumber || '').replace(/\D/g, '');

  if (cleanNumber.startsWith('0')) {
    cleanNumber = cleanNumber.slice(1);
  } else if (cleanNumber.startsWith('977') && cleanNumber.length > 10) {
    cleanNumber = cleanNumber.slice(3);
  }

  if (cleanNumber.length !== 10) {
    throw new Error(`Expected a 10-digit Nepali mobile number, received "${rawMobileNumber}"`);
  }

  const prefix = (techPrefix || '45454').replace(/\D/g, '') || '45454';
  const nepalCountryCode = '977';
  const dialNumber = `${prefix}${nepalCountryCode}${cleanNumber}`;
  const sipDialString = `SIP/${dialNumber}@${trunkName}`;

  return { cleanNumber, dialNumber, sipDialString };
}

export async function initiateOutgoingNepalCall(params: {
  rawMobileNumber: string;
  organizationId?: string;
  techPrefix?: string;
  script?: string;
  coldCallLeadId?: string;
  campaignId?: string;
  systemContext?: string;
}) {
  const {
    rawMobileNumber,
    organizationId,
    techPrefix = '45454',
    script,
    coldCallLeadId,
    campaignId,
    systemContext,
  } = params;
  const formatted = buildNepalSipDialString(rawMobileNumber, techPrefix, 'trunk');
  const controlUrl = process.env.SIP_GATEWAY_CONTROL_URL || 'http://127.0.0.1:5061';

  const res = await fetch(`${controlUrl}/outbound`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      toNumber: formatted.cleanNumber,
      dialNumber: formatted.dialNumber,
      sipDialString: formatted.sipDialString,
      organizationId,
      script,
      coldCallLeadId,
      campaignId,
      systemContext,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to initiate outgoing SIP call');
  }

  return { ...formatted, ...data };
}
