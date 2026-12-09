import crypto from "node:crypto";
import { ObjectId } from "mongodb";
import {
  USER_ROLES,
  type IncentiveCampaignDTO,
  type PartnerIncentiveProgressDTO,
  type PartnerWalletDTO,
  type PayoutRequestDTO,
  type WalletTransactionDTO,
} from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryAssignmentDocument,
  DeliveryPartnerDocument,
  ensureDeliveryIndexes,
  IncentiveCampaignDocument,
  PartnerIncentiveProgressDocument,
  PartnerWalletDocument,
  PayoutRequestDocument,
  WalletTransactionDocument,
} from "@/database/deliveryCollections";
import type { OrderDocument } from "@/database/phase3Collections";
import { ApiError } from "@/lib/apiResponse";
import { writePartnerAuditLog } from "@/modules/audit/logger";
import { createNotification } from "@/modules/notifications/service";
import { getIstDateKey, getIstStartOfTodayUtc } from "./partnerMetrics";
import { getDispatchSettings } from "./partnerService";

export function toPartnerWalletDTO(
  partnerId: ObjectId,
  doc?: PartnerWalletDocument | null
): PartnerWalletDTO {
  return {
    partnerId: partnerId.toHexString(),
    availableBalance: doc?.availableBalance ?? 0,
    pendingBalance: doc?.pendingBalance ?? 0,
    lifetimeEarnings: doc?.lifetimeEarnings ?? 0,
    codCashInHand: doc?.codCashInHand ?? 0,
    updatedAt: (doc?.updatedAt ?? new Date()).toISOString(),
  };
}

export function toWalletTransactionDTO(doc: WalletTransactionDocument): WalletTransactionDTO {
  return {
    id: doc._id!.toHexString(),
    partnerId: doc.partnerId.toHexString(),
    assignmentId: doc.assignmentId?.toHexString(),
    orderNumber: doc.orderNumber,
    type: doc.type,
    amount: doc.amount,
    balanceAfter: doc.balanceAfter,
    description: doc.description,
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function toPayoutRequestDTO(doc: PayoutRequestDocument): PayoutRequestDTO {
  return {
    id: doc._id!.toHexString(),
    partnerId: doc.partnerId.toHexString(),
    amount: doc.amount,
    status: doc.status,
    destinationMasked: `${doc.destinationSnapshot.bankName} ${doc.destinationSnapshot.maskedAccountNumber}`,
    providerReference: doc.providerReference,
    failureReason: doc.failureReason,
    requestedAt: doc.requestedAt.toISOString(),
    processedAt: doc.processedAt?.toISOString(),
  };
}

async function ensurePartnerWallet(partnerId: ObjectId): Promise<PartnerWalletDocument> {
  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const walletsCol = db.collection<PartnerWalletDocument>(DELIVERY_COLLECTIONS.PARTNER_WALLETS);
  const now = new Date();
  const wallet = await walletsCol.findOneAndUpdate(
    { partnerId },
    {
      $setOnInsert: {
        partnerId,
        availableBalance: 0,
        pendingBalance: 0,
        lifetimeEarnings: 0,
        codCashInHand: 0,
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true, returnDocument: "after" }
  );
  return wallet!;
}

/**
 * Idempotently credits partner wallet when a delivery completes.
 * Guaranteed not to double-credit via unique idempotencyKey index on wallet_transactions.
 */
export async function creditPartnerForDelivery(input: {
  assignment: DeliveryAssignmentDocument;
  order: OrderDocument;
  partner: DeliveryPartnerDocument;
}): Promise<{ credited: boolean; amount: number }> {
  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const walletsCol = db.collection<PartnerWalletDocument>(DELIVERY_COLLECTIONS.PARTNER_WALLETS);
  const txCol = db.collection<WalletTransactionDocument>(DELIVERY_COLLECTIONS.WALLET_TRANSACTIONS);

  const idempotencyKey = `delivery_earning:${input.assignment._id!.toHexString()}`;
  const existingTx = await txCol.findOne({ idempotencyKey });
  if (existingTx) {
    return { credited: false, amount: existingTx.amount };
  }

  const amount = Math.max(0, Math.round(input.assignment.estimatedEarnings));
  const codAmount =
    input.order.paymentMethod === "COD" ? Math.max(0, Math.round(input.order.totalAmount)) : 0;

  const wallet = await ensurePartnerWallet(input.partner._id!);
  const now = new Date();

  const updatedWallet = await walletsCol.findOneAndUpdate(
    { _id: wallet._id! },
    {
      $inc: {
        availableBalance: amount,
        lifetimeEarnings: amount,
        ...(codAmount > 0 ? { codCashInHand: codAmount } : {}),
      },
      $set: { updatedAt: now },
    },
    { returnDocument: "after" }
  );

  const balanceAfter = updatedWallet?.availableBalance ?? wallet.availableBalance + amount;

  try {
    await txCol.insertOne({
      partnerId: input.partner._id!,
      walletId: wallet._id!,
      idempotencyKey,
      assignmentId: input.assignment._id!,
      orderId: input.order._id!,
      orderNumber: input.order.orderNumber,
      type: "DELIVERY_EARNING",
      amount,
      balanceAfter,
      description: `Express delivery ${input.order.orderNumber} (${(
        input.assignment.pickupDistanceKm + input.assignment.dropDistanceKm
      ).toFixed(1)} km)`,
      status: "POSTED",
      metadata: {
        pickupDistanceKm: input.assignment.pickupDistanceKm,
        dropDistanceKm: input.assignment.dropDistanceKm,
        codCollectedAmount: codAmount,
      },
      createdAt: now,
    });
  } catch (err: unknown) {
    const isDuplicate =
      typeof err === "object" && err !== null && "code" in err && (err as { code?: number }).code === 11000;
    if (isDuplicate) {
      // Roll back speculative increment if duplicate key raced concurrently
      await walletsCol.updateOne(
        { _id: wallet._id! },
        {
          $inc: {
            availableBalance: -amount,
            lifetimeEarnings: -amount,
            ...(codAmount > 0 ? { codCashInHand: -codAmount } : {}),
          },
        }
      );
      return { credited: false, amount };
    }
    throw err;
  }

  await createNotification({
    recipientId: input.partner.userId,
    recipientRole: USER_ROLES.DELIVERY_PARTNER,
    type: "EARNINGS_CREDITED",
    title: `+₹${amount} Credited`,
    message: `Delivery earnings for order ${input.order.orderNumber} added to your wallet.`,
    orderId: input.order._id!,
  });

  await evaluatePartnerIncentivesOnDelivery(input.partner, now);

  return { credited: true, amount };
}

export async function evaluatePartnerIncentivesOnDelivery(
  partner: DeliveryPartnerDocument,
  now = new Date()
): Promise<void> {
  const db = await getDatabase();
  await ensureDeliveryIndexes(db);

  const campaignsCol = db.collection<IncentiveCampaignDocument>(
    DELIVERY_COLLECTIONS.INCENTIVE_CAMPAIGNS
  );
  const progressCol = db.collection<PartnerIncentiveProgressDocument>(
    DELIVERY_COLLECTIONS.PARTNER_INCENTIVE_PROGRESS
  );
  const walletsCol = db.collection<PartnerWalletDocument>(DELIVERY_COLLECTIONS.PARTNER_WALLETS);
  const txCol = db.collection<WalletTransactionDocument>(DELIVERY_COLLECTIONS.WALLET_TRANSACTIONS);

  const activeCampaigns = await campaignsCol
    .find({ isActive: true, startAt: { $lte: now }, endAt: { $gte: now } })
    .toArray();

  if (activeCampaigns.length === 0) return;

  const todayKey = getIstDateKey(now);

  for (const camp of activeCampaigns) {
    const periodKey =
      camp.period === "DAILY" ? todayKey : `${camp.period}:${camp._id!.toHexString()}`;

    const prog = await progressCol.findOneAndUpdate(
      { partnerId: partner._id!, campaignId: camp._id!, periodKey },
      {
        $inc: { completedDeliveries: 1 },
        $setOnInsert: {
          partnerId: partner._id!,
          campaignId: camp._id!,
          periodKey,
          isCompleted: false,
          rewardCredited: false,
        },
        $set: { updatedAt: now },
      },
      { upsert: true, returnDocument: "after" }
    );

    if (!prog || prog.rewardCredited || prog.completedDeliveries < camp.targetDeliveries) {
      continue;
    }

    const claimed = await progressCol.findOneAndUpdate(
      { _id: prog._id!, rewardCredited: false },
      { $set: { isCompleted: true, rewardCredited: true, creditedAt: now, updatedAt: now } },
      { returnDocument: "after" }
    );
    if (!claimed) continue;

    const wallet = await ensurePartnerWallet(partner._id!);
    const bonusAmount = Math.max(0, Math.round(camp.rewardAmount));
    const idempotencyKey = `incentive:${partner._id!.toHexString()}:${camp._id!.toHexString()}:${periodKey}`;

    const updatedWallet = await walletsCol.findOneAndUpdate(
      { _id: wallet._id! },
      {
        $inc: { availableBalance: bonusAmount, lifetimeEarnings: bonusAmount },
        $set: { updatedAt: now },
      },
      { returnDocument: "after" }
    );

    try {
      await txCol.insertOne({
        partnerId: partner._id!,
        walletId: wallet._id!,
        idempotencyKey,
        type: "INCENTIVE_PAYOUT",
        amount: bonusAmount,
        balanceAfter: updatedWallet?.availableBalance ?? wallet.availableBalance + bonusAmount,
        description: `Incentive achieved: ${camp.title}`,
        status: "POSTED",
        metadata: { campaignId: camp._id!.toHexString(), periodKey },
        createdAt: now,
      });

      await createNotification({
        recipientId: partner.userId,
        recipientRole: USER_ROLES.DELIVERY_PARTNER,
        type: "INCENTIVE_UNLOCKED",
        title: `Bonus Unlocked: +₹${bonusAmount}`,
        message: `You completed "${camp.title}" (${camp.targetDeliveries} deliveries)!`,
      });
    } catch (err: unknown) {
      const isDuplicate =
        typeof err === "object" && err !== null && "code" in err && (err as { code?: number }).code === 11000;
      if (isDuplicate) {
        await walletsCol.updateOne(
          { _id: wallet._id! },
          { $inc: { availableBalance: -bonusAmount, lifetimeEarnings: -bonusAmount } }
        );
      }
    }
  }
}

export async function getPartnerWalletAndLedger(
  partnerId: ObjectId,
  page = 1,
  limit = 20
): Promise<{
  wallet: PartnerWalletDTO;
  summary: {
    todayEarnings: number;
    weeklyEarnings: number;
    monthlyEarnings: number;
  };
  transactions: WalletTransactionDTO[];
  payouts: PayoutRequestDTO[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const db = await getDatabase();
  await ensureDeliveryIndexes(db);

  const walletsCol = db.collection<PartnerWalletDocument>(DELIVERY_COLLECTIONS.PARTNER_WALLETS);
  const txCol = db.collection<WalletTransactionDocument>(DELIVERY_COLLECTIONS.WALLET_TRANSACTIONS);
  const payoutCol = db.collection<PayoutRequestDocument>(DELIVERY_COLLECTIONS.PAYOUT_REQUESTS);

  const now = new Date();
  const todayStart = getIstStartOfTodayUtc(now);
  const weekStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);
  const monthStart = new Date(todayStart.getTime() - 29 * 24 * 60 * 60 * 1000);
  const earningTypes = ["DELIVERY_EARNING", "DISTANCE_BONUS", "INCENTIVE_PAYOUT", "TIP_CREDIT"];
  const skip = (page - 1) * limit;

  const [walletDoc, agg, txDocs, totalTx, payoutDocs] = await Promise.all([
    walletsCol.findOne({ partnerId }),
    txCol
      .aggregate<{
        _id: null;
        todayEarnings: number;
        weeklyEarnings: number;
        monthlyEarnings: number;
      }>([
        {
          $match: {
            partnerId,
            status: "POSTED",
            type: { $in: earningTypes },
            createdAt: { $gte: monthStart },
          },
        },
        {
          $group: {
            _id: null,
            todayEarnings: {
              $sum: { $cond: [{ $gte: ["$createdAt", todayStart] }, "$amount", 0] },
            },
            weeklyEarnings: {
              $sum: { $cond: [{ $gte: ["$createdAt", weekStart] }, "$amount", 0] },
            },
            monthlyEarnings: { $sum: "$amount" },
          },
        },
      ])
      .toArray(),
    txCol.find({ partnerId }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    txCol.countDocuments({ partnerId }),
    payoutCol.find({ partnerId }).sort({ requestedAt: -1 }).limit(20).toArray(),
  ]);

  const sums = agg[0];
  return {
    wallet: toPartnerWalletDTO(partnerId, walletDoc),
    summary: {
      todayEarnings: sums?.todayEarnings ?? 0,
      weeklyEarnings: sums?.weeklyEarnings ?? 0,
      monthlyEarnings: sums?.monthlyEarnings ?? 0,
    },
    transactions: txDocs.map(toWalletTransactionDTO),
    payouts: payoutDocs.map(toPayoutRequestDTO),
    pagination: {
      page,
      limit,
      total: totalTx,
      totalPages: Math.max(1, Math.ceil(totalTx / limit)),
    },
  };
}

export async function requestPartnerPayout(input: {
  partner: DeliveryPartnerDocument;
  amount: number;
  rawIdempotencyKey: string;
  meta: { ip?: string; userAgent?: string };
}): Promise<{ payout: PayoutRequestDTO; wallet: PartnerWalletDTO; deduplicated: boolean }> {
  if (!input.partner.bankAccount) {
    throw new ApiError(
      "BAD_REQUEST",
      "A linked bank account is required before requesting payouts.",
      400
    );
  }

  const settings = await getDispatchSettings();
  const amount = Math.round(input.amount);
  if (amount < settings.minPayoutAmount) {
    throw new ApiError(
      "BAD_REQUEST",
      `Minimum payout request amount is ₹${settings.minPayoutAmount}.`,
      400
    );
  }

  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const walletsCol = db.collection<PartnerWalletDocument>(DELIVERY_COLLECTIONS.PARTNER_WALLETS);
  const payoutCol = db.collection<PayoutRequestDocument>(DELIVERY_COLLECTIONS.PAYOUT_REQUESTS);
  const txCol = db.collection<WalletTransactionDocument>(DELIVERY_COLLECTIONS.WALLET_TRANSACTIONS);

  const idempotencyKey = `payout:${input.partner._id!.toHexString()}:${input.rawIdempotencyKey}`;
  const existingPayout = await payoutCol.findOne({ idempotencyKey });
  if (existingPayout) {
    const currentWallet = await walletsCol.findOne({ partnerId: input.partner._id! });
    return {
      payout: toPayoutRequestDTO(existingPayout),
      wallet: toPartnerWalletDTO(input.partner._id!, currentWallet),
      deduplicated: true,
    };
  }

  const wallet = await ensurePartnerWallet(input.partner._id!);
  const now = new Date();

  const updatedWallet = await walletsCol.findOneAndUpdate(
    { _id: wallet._id!, availableBalance: { $gte: amount } },
    {
      $inc: { availableBalance: -amount, pendingBalance: amount },
      $set: { updatedAt: now },
    },
    { returnDocument: "after" }
  );

  if (!updatedWallet) {
    throw new ApiError("CONFLICT", "Insufficient available wallet balance for this payout.", 409);
  }

  const payoutId = new ObjectId();
  const payoutDoc: PayoutRequestDocument = {
    _id: payoutId,
    partnerId: input.partner._id!,
    walletId: wallet._id!,
    idempotencyKey,
    amount,
    status: "REQUESTED",
    destinationSnapshot: {
      bankName: input.partner.bankAccount.bankName,
      maskedAccountNumber: input.partner.bankAccount.maskedAccountNumber,
      ifscCode: input.partner.bankAccount.ifscCode,
      upiId: input.partner.bankAccount.upiId,
    },
    requestedAt: now,
    updatedAt: now,
  };

  try {
    await payoutCol.insertOne(payoutDoc);
  } catch (err: unknown) {
    const isDuplicate =
      typeof err === "object" && err !== null && "code" in err && (err as { code?: number }).code === 11000;
    if (isDuplicate) {
      await walletsCol.updateOne(
        { _id: wallet._id! },
        { $inc: { availableBalance: amount, pendingBalance: -amount } }
      );
      const dup = await payoutCol.findOne({ idempotencyKey });
      if (dup) {
        const currentWallet = await walletsCol.findOne({ partnerId: input.partner._id! });
        return {
          payout: toPayoutRequestDTO(dup),
          wallet: toPartnerWalletDTO(input.partner._id!, currentWallet),
          deduplicated: true,
        };
      }
    }
    throw err;
  }

  await Promise.all([
    txCol.insertOne({
      partnerId: input.partner._id!,
      walletId: wallet._id!,
      idempotencyKey: `tx:${idempotencyKey}`,
      payoutRequestId: payoutId,
      type: "PAYOUT_DEBIT",
      amount: -amount,
      balanceAfter: updatedWallet.availableBalance,
      description: `Payout requested to ${input.partner.bankAccount.bankName} ${input.partner.bankAccount.maskedAccountNumber}`,
      status: "PENDING",
      createdAt: now,
    }),
    writePartnerAuditLog({
      actorId: input.partner.userId,
      actorRole: USER_ROLES.DELIVERY_PARTNER,
      action: "PAYOUT_REQUESTED",
      entityType: "payout_request",
      entityId: payoutId.toHexString(),
      ip: input.meta.ip,
      userAgent: input.meta.userAgent,
      metadata: { amount, requestId: crypto.randomUUID() },
    }),
  ]);

  return {
    payout: toPayoutRequestDTO(payoutDoc),
    wallet: toPartnerWalletDTO(input.partner._id!, updatedWallet),
    deduplicated: false,
  };
}

export async function getPartnerIncentivesList(
  partner: DeliveryPartnerDocument
): Promise<PartnerIncentiveProgressDTO[]> {
  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const campaignsCol = db.collection<IncentiveCampaignDocument>(
    DELIVERY_COLLECTIONS.INCENTIVE_CAMPAIGNS
  );
  const progressCol = db.collection<PartnerIncentiveProgressDocument>(
    DELIVERY_COLLECTIONS.PARTNER_INCENTIVE_PROGRESS
  );

  const now = new Date();
  const [campaigns, progressDocs] = await Promise.all([
    campaignsCol.find({ isActive: true, endAt: { $gte: now } }).sort({ endAt: 1 }).toArray(),
    progressCol.find({ partnerId: partner._id! }).toArray(),
  ]);

  const todayKey = getIstDateKey(now);
  const progMap = new Map<string, PartnerIncentiveProgressDocument>();
  for (const prog of progressDocs) {
    const key = `${prog.campaignId.toHexString()}:${prog.periodKey}`;
    progMap.set(key, prog);
  }

  return campaigns.map((camp) => {
    const periodKey =
      camp.period === "DAILY" ? todayKey : `${camp.period}:${camp._id!.toHexString()}`;
    const prog = progMap.get(`${camp._id!.toHexString()}:${periodKey}`);
    const campDto: IncentiveCampaignDTO = {
      id: camp._id!.toHexString(),
      title: camp.title,
      description: camp.description,
      period: camp.period,
      targetDeliveries: camp.targetDeliveries,
      rewardAmount: camp.rewardAmount,
      minAcceptanceRatePct: camp.minAcceptanceRatePct,
      isActive: camp.isActive,
      startAt: camp.startAt.toISOString(),
      endAt: camp.endAt.toISOString(),
    };

    return {
      id: prog?._id?.toHexString() ?? `pending:${campDto.id}`,
      partnerId: partner._id!.toHexString(),
      campaign: campDto,
      completedDeliveries: prog?.completedDeliveries ?? 0,
      isCompleted: prog?.isCompleted ?? false,
      rewardCredited: prog?.rewardCredited ?? false,
      updatedAt: (prog?.updatedAt ?? camp.updatedAt).toISOString(),
    };
  });
}
