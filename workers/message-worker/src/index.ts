import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import { decryptSecret, META_CONFIG, buildMetaMessagePayload } from '@convoza/configuration';

const prisma = new PrismaClient();
let isRunning = true;

if (
  process.env.NODE_ENV === 'production' &&
  (!process.env.CREDENTIALS_ENCRYPTION_KEY || process.env.CREDENTIALS_ENCRYPTION_KEY.length < 24)
) {
  throw new Error('FATAL: CREDENTIALS_ENCRYPTION_KEY must be >=24 chars in production message-worker.');
}

async function processMessageJob(job: any) {
  const payload = job.payload as any;
  const messageId = payload.messageId;
  const phoneNumberId = payload.phoneNumberId;
  let recipientPhone = payload.recipientPhone;

  const phone = await prisma.phoneNumber.findUnique({
    where: { phoneNumberId },
    include: {
      organization: { select: { isSuspended: true } },
      whatsappAccount: {
        include: { credentials: true },
      },
    },
  });

  if (!phone || !phone.whatsappAccount) {
    throw new Error(`Phone number ${phoneNumberId} not found`);
  }

  if (phone.organization.isSuspended) {
    throw new Error('Organization is suspended');
  }

  if (!recipientPhone && messageId) {
    const existingMsg = await prisma.message.findUnique({
      where: { id: messageId },
      include: { contact: true },
    });
    recipientPhone = existingMsg?.contact?.phone || '';
  }

  const token = phone.whatsappAccount.credentials?.encryptedToken
    ? decryptSecret(phone.whatsappAccount.credentials.encryptedToken)
    : '';

  if (!token || token.includes('placeholder') || token.includes('MetaPermanentToken')) {
    throw new Error('Live Meta System User token is not configured for this WABA');
  }

  const metaPayload = buildMetaMessagePayload({
    recipientPhone,
    type: payload.type,
    body: payload.body,
    mediaUrl: payload.mediaUrl,
    templateName: payload.templateName,
    templateLanguage: payload.templateLanguage,
    templateCategory: payload.templateCategory,
    templateComponents: payload.templateComponents || [],
    templateParameters: payload.templateParameters || null,
  });

  let wamid: string | undefined;
  try {
    const response = await axios.post(
      `${META_CONFIG.GRAPH_API_BASE}/${phoneNumberId}/messages`,
      metaPayload,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        timeout: 12000,
      }
    );
    wamid = response.data?.messages?.[0]?.id;
  } catch (err: any) {
    const errMsg = err.response?.data?.error?.error_user_msg || err.response?.data?.error?.message || err.message;
    throw new Error(`Meta API error: ${errMsg}`);
  }

  await prisma.message.update({
    where: { id: messageId },
    data: {
      status: 'SENT',
      wamid,
      sentAt: new Date(),
    },
  });

  await prisma.messageStatusEvent.create({
    data: {
      messageId,
      status: 'SENT',
      timestamp: new Date(),
    },
  });
}

async function runWorkerLoop() {
  console.log('CONVOZA Message Worker started (PostgreSQL transactional queue)...');

  while (isRunning) {
    try {
      const jobsToProcess = await prisma.$transaction(async (tx) => {
        const rows: any[] = await tx.$queryRaw`
          SELECT id, "organizationId", type, payload, attempts, "maxAttempts"
          FROM outbox_events
          WHERE status = 'PENDING'
            AND type = 'SEND_INDIVIDUAL_MESSAGE'
            AND "scheduledFor" <= NOW()
          ORDER BY "scheduledFor" ASC
          LIMIT 10
          FOR UPDATE SKIP LOCKED
        `;

        if (rows.length === 0) return [];

        const ids = rows.map((r) => r.id);
        await tx.$executeRaw`
          UPDATE outbox_events
          SET status = 'PROCESSING', "lockedAt" = NOW(), "lockedBy" = 'message-worker'
          WHERE id = ANY(${ids}::text[])
        `;

        return rows;
      });

      if (jobsToProcess.length > 0) {
        for (const job of jobsToProcess) {
          try {
            await processMessageJob(job);
            await prisma.outboxEvent.update({
              where: { id: job.id },
              data: { status: 'COMPLETED' },
            });
          } catch (err: any) {
            const nextAttempt = job.attempts + 1;
            const isDeadLetter = nextAttempt >= job.maxAttempts;
            const backoffSeconds = Math.pow(2, nextAttempt) * 2;
            const nextScheduled = new Date(Date.now() + backoffSeconds * 1000);

            await prisma.outboxEvent.update({
              where: { id: job.id },
              data: {
                attempts: nextAttempt,
                lastError: err.message,
                status: isDeadLetter ? 'DEAD_LETTER' : 'PENDING',
                scheduledFor: nextScheduled,
              },
            });

            if (isDeadLetter && job.payload?.messageId) {
              await prisma.message
                .update({
                  where: { id: job.payload.messageId },
                  data: { status: 'FAILED', errorMessage: err.message },
                })
                .catch(() => {});
            }
          }
        }
      } else {
        await new Promise((res) => setTimeout(res, 6000));
      }
    } catch (loopErr) {
      console.error('Message worker loop error:', loopErr);
      await new Promise((res) => setTimeout(res, 5000));
    }
  }

  await prisma.$disconnect();
  console.log('Message Worker stopped gracefully.');
}

process.on('SIGTERM', () => { isRunning = false; });
process.on('SIGINT', () => { isRunning = false; });

runWorkerLoop();
