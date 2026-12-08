export type MetaRecoveryAction =
  | 'SEND_TEMPLATE'
  | 'ENABLE_CALLING'
  | 'VERIFY_BUSINESS'
  | 'TOPUP_WALLET'
  | 'RECONNECT_NUMBER'
  | 'CALL_TALKNEX'
  | 'EDIT_TEMPLATE'
  | 'RETRY_LATER';

export interface GuidedMetaError {
  metaCode: number | null;
  title: string;
  message: string;
  nextStep: string;
  actionType: MetaRecoveryAction;
}

/**
 * Translates raw Meta WhatsApp Business API error codes/messages into
 * clear, business-owner-friendly guidance with an exact recovery next step.
 */
export function translateMetaError(
  rawCode?: number | string | null,
  rawMessage?: string | null
): GuidedMetaError {
  const numCode = rawCode !== undefined && rawCode !== null && String(rawCode).trim() !== ''
    ? Number(rawCode)
    : null;
  const text = String(rawMessage || '').trim();
  const lower = text.toLowerCase();

  if (numCode === 131047 || lower.includes('re-engagement') || lower.includes('24 hour')) {
    return {
      metaCode: 131047,
      title: '24-Hour Reply Window Is Closed',
      message: 'More than 24 hours have passed since this customer last messaged you.',
      nextStep:
        'Send an approved WhatsApp template to re-open the chat, or place an instant AI Phone Call via TalkNex.',
      actionType: 'SEND_TEMPLATE',
    };
  }

  if (numCode === 130000 || lower.includes('calling api not enabled')) {
    return {
      metaCode: 130000,
      title: 'WhatsApp Voice Calling Is Turned Off',
      message: 'Voice calling is not yet switched on for this WhatsApp phone number on Meta.',
      nextStep:
        'Turn on WhatsApp Voice Calling under Voice Calls → Call Settings (CONVOZA enables it automatically on Meta).',
      actionType: 'ENABLE_CALLING',
    };
  }

  if (numCode === 131049 || lower.includes('healthy ecosystem') || lower.includes('frequency')) {
    return {
      metaCode: 131049,
      title: 'Meta Delivery Cap Reached for This Customer',
      message:
        'Meta paused this marketing message to protect the customer from receiving too many promotions today.',
      nextStep:
        'CONVOZA automatically schedules a smart retry in 24 hours, or you can follow up with a TalkNex AI voice call.',
      actionType: 'RETRY_LATER',
    };
  }

  if (numCode === 131026 || lower.includes('message undeliverable')) {
    return {
      metaCode: 131026,
      title: 'Number Cannot Receive WhatsApp Messages',
      message:
        'This phone number is either not registered on WhatsApp, uses an outdated app, or blocked business messages.',
      nextStep: 'Verify the customer phone number or reach them via a normal phone call on TalkNex.',
      actionType: 'CALL_TALKNEX',
    };
  }

  if (numCode === 131031 || lower.includes('account locked') || lower.includes('restricted')) {
    return {
      metaCode: 131031,
      title: 'WhatsApp Account Temporarily Restricted',
      message: 'Meta has temporarily paused sending on this business account for policy review.',
      nextStep:
        'Open Meta Business Manager → Account Quality to review the notice and refresh status in CONVOZA.',
      actionType: 'VERIFY_BUSINESS',
    };
  }

  if (numCode === 131042 || lower.includes('payment issue') || lower.includes('eligibility')) {
    return {
      metaCode: 131042,
      title: 'Meta Billing Payment Method Needed',
      message: 'Meta could not charge the payment card linked to your WhatsApp Business Account.',
      nextStep:
        'Add or update your payment method in Meta Business Suite Billing (or top up your CONVOZA Prepaid Wallet).',
      actionType: 'TOPUP_WALLET',
    };
  }

  if (numCode === 132000 || numCode === 132001 || numCode === 132015 || lower.includes('template')) {
    return {
      metaCode: numCode || 132001,
      title: 'Template Not Ready or Variables Mismatched',
      message:
        'This template is either still pending Meta approval, paused, or missing one of its required variable values.',
      nextStep: 'Check the template status in Template Builder and ensure every {{1}}, {{2}} placeholder is filled.',
      actionType: 'EDIT_TEMPLATE',
    };
  }

  if (numCode === 190 || lower.includes('expired') || lower.includes('access token')) {
    return {
      metaCode: 190,
      title: 'WhatsApp Connection Needs Refresh',
      message: 'Meta expired the connection permission for this WhatsApp number.',
      nextStep: 'Open WhatsApp Numbers and reconnect this number via Meta Setup (takes under 1 minute).',
      actionType: 'RECONNECT_NUMBER',
    };
  }

  if (numCode === 3441067 || lower.includes("portfolio you don't manage")) {
    return {
      metaCode: 3441067,
      title: 'Number Already Linked to Another Meta Business Portfolio',
      message: 'Meta only allows one Business Portfolio to manage a phone number at a time.',
      nextStep:
        'Remove the number from your previous WhatsApp provider/Business Manager (or add yourself as Admin there), wait 5 minutes, and reconnect.',
      actionType: 'RECONNECT_NUMBER',
    };
  }

  if (numCode === 3441106 || lower.includes('auto lists')) {
    return {
      metaCode: 3441106,
      title: 'Turn Off "Auto Lists" in WhatsApp Business App',
      message: 'Meta blocks onboarding while Automatic Events / Auto-Created Lists are turned on in your phone app.',
      nextStep:
        'On your phone open WhatsApp Business → Business Tools → Lists → turn OFF Auto-created lists, wait 5 minutes, and retry.',
      actionType: 'RECONNECT_NUMBER',
    };
  }

  if (numCode === 80007 || lower.includes('rate limit') || lower.includes('too many')) {
    return {
      metaCode: 80007,
      title: 'Temporary Meta Sending Pace Limit',
      message: 'This number reached its temporary per-minute sending limit on Meta.',
      nextStep: 'Wait a minute and retry — your daily limit grows automatically as customers reply.',
      actionType: 'RETRY_LATER',
    };
  }

  return {
    metaCode: Number.isFinite(numCode as number) ? numCode : null,
    title: 'WhatsApp Delivery Issue',
    message: text || 'Meta could not complete this WhatsApp request right now.',
    nextStep: 'Check your WhatsApp number connection status or try again in a moment.',
    actionType: 'RETRY_LATER',
  };
}

export function formatGuidedMetaErrorForUser(
  rawCode?: number | string | null,
  rawMessage?: string | null
): string {
  const g = translateMetaError(rawCode, rawMessage);
  return `${g.title}: ${g.message} Next step: ${g.nextStep}`;
}
