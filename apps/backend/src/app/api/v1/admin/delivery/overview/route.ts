import { USER_ROLES } from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryAssignmentDocument,
  DeliveryPartnerDocument,
  ensureDeliveryIndexes,
  IncentiveCampaignDocument,
  PartnerAuditLogDocument,
  PayoutRequestDocument,
  SupportTicketDocument,
  WalletTransactionDocument,
} from "@/database/deliveryCollections";
import { ensurePhase3Indexes, OrderDocument, PHASE3_COLLECTIONS } from "@/database/phase3Collections";
import { apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import { getDispatchSettings, toDeliveryPartnerDTO, toDispatchSettingsDTO } from "@/modules/delivery/partnerService";
import { toSupportTicketDTO } from "@/modules/delivery/supportService";
import { toPayoutRequestDTO, toWalletTransactionDTO } from "@/modules/delivery/walletService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const db = await getDatabase();
    await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);

    const partnersCol = db.collection<DeliveryPartnerDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
    );
    const assignmentsCol = db.collection<DeliveryAssignmentDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
    );
    const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
    const txCol = db.collection<WalletTransactionDocument>(DELIVERY_COLLECTIONS.WALLET_TRANSACTIONS);
    const payoutsCol = db.collection<PayoutRequestDocument>(DELIVERY_COLLECTIONS.PAYOUT_REQUESTS);
    const campaignsCol = db.collection<IncentiveCampaignDocument>(
      DELIVERY_COLLECTIONS.INCENTIVE_CAMPAIGNS
    );
    const ticketsCol = db.collection<SupportTicketDocument>(DELIVERY_COLLECTIONS.SUPPORT_TICKETS);
    const auditCol = db.collection<PartnerAuditLogDocument>(
      DELIVERY_COLLECTIONS.PARTNER_AUDIT_LOGS
    );

    const [
      partners,
      activeAssignments,
      failedOrReturnedOrders,
      recentTransactions,
      payoutRequests,
      incentives,
      supportTickets,
      auditLogs,
      settings,
    ] = await Promise.all([
      partnersCol.find({}).sort({ isOnline: -1, updatedAt: -1 }).limit(100).toArray(),
      assignmentsCol
        .find({
          status: {
            $in: [
              "ASSIGNED_TO_PARTNER",
              "PARTNER_ACCEPTED",
              "ARRIVED_AT_STORE",
              "PICKED_UP",
              "OUT_FOR_DELIVERY",
              "ARRIVED_AT_CUSTOMER",
              "RETURN_REQUIRED",
            ],
          },
        })
        .sort({ assignedAt: -1 })
        .limit(100)
        .toArray(),
      ordersCol
        .find({
          status: { $in: ["FAILED_DELIVERY", "RETURN_REQUIRED", "RETURNED", "READY_FOR_PICKUP"] },
        })
        .sort({ updatedAt: -1 })
        .limit(50)
        .toArray(),
      txCol.find({}).sort({ createdAt: -1 }).limit(50).toArray(),
      payoutsCol.find({}).sort({ requestedAt: -1 }).limit(50).toArray(),
      campaignsCol.find({}).sort({ createdAt: -1 }).limit(30).toArray(),
      ticketsCol.find({}).sort({ priority: -1, createdAt: -1 }).limit(50).toArray(),
      auditCol.find({}).sort({ createdAt: -1 }).limit(50).toArray(),
      getDispatchSettings(),
    ]);

    const partnerDtos = partners.map(toDeliveryPartnerDTO);

    return applyCorsHeaders(
      request,
      apiSuccess({
        summary: {
          totalPartners: partnerDtos.length,
          onlinePartnersCount: partnerDtos.filter((p) => p.isOnline).length,
          offlinePartnersCount: partnerDtos.filter((p) => !p.isOnline).length,
          activeDeliveriesCount: activeAssignments.length,
          openTicketsCount: supportTickets.filter(
            (t) => t.status === "OPEN" || t.status === "ESCALATED"
          ).length,
        },
        partners: partnerDtos,
        activeAssignments: activeAssignments.map((a) => ({
          id: a._id!.toHexString(),
          orderId: a.orderId.toHexString(),
          orderNumber: a.orderNumber,
          partnerId: a.partnerId.toHexString(),
          storeId: a.storeId.toHexString(),
          status: a.status,
          estimatedEarnings: a.estimatedEarnings,
          codCollected: a.codCollected,
          assignedAt: a.assignedAt.toISOString(),
          updatedAt: a.updatedAt.toISOString(),
        })),
        attentionOrders: failedOrReturnedOrders.map((o) => ({
          id: o._id!.toHexString(),
          orderNumber: o.orderNumber,
          storeName: o.storeName,
          status: o.status,
          deliveryDispatchStatus: o.deliveryDispatchStatus,
          partnerId: o.partnerId?.toHexString(),
          partnerName: o.partnerName,
          failedDeliveryReason: o.failedDeliveryReason,
          updatedAt: o.updatedAt.toISOString(),
        })),
        transactions: recentTransactions.map(toWalletTransactionDTO),
        payouts: payoutRequests.map(toPayoutRequestDTO),
        incentives: incentives.map((c) => ({
          id: c._id!.toHexString(),
          title: c.title,
          description: c.description,
          period: c.period,
          targetDeliveries: c.targetDeliveries,
          rewardAmount: c.rewardAmount,
          minAcceptanceRatePct: c.minAcceptanceRatePct,
          isActive: c.isActive,
          startAt: c.startAt.toISOString(),
          endAt: c.endAt.toISOString(),
        })),
        supportTickets: supportTickets.map(toSupportTicketDTO),
        auditLogs: auditLogs.map((l) => ({
          id: l._id!.toHexString(),
          actorId: l.actorId?.toHexString(),
          actorRole: l.actorRole,
          action: l.action,
          entityType: l.entityType,
          entityId: l.entityId,
          metadata: l.metadata,
          createdAt: l.createdAt.toISOString(),
        })),
        dispatchSettings: toDispatchSettingsDTO(settings),
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
