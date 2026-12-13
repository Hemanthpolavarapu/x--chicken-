import dns from "node:dns";
import { MongoClient } from "mongodb";

try {
  process.loadEnvFile(".env.local");
} catch {
  // Ignore if env vars are supplied by environment
}

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME || "x_chicken";
const isRollback = process.argv.includes("--rollback");

if (!uri) {
  console.error("Missing required env var: MONGODB_URI");
  process.exit(1);
}

if (uri.startsWith("mongodb+srv://") && process.env.NODE_ENV !== "production") {
  const servers = dns.getServers();
  if (servers.length === 0 || servers.every((s) => s === "127.0.0.1" || s === "::1")) {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }
}

const DELIVERY_COLLECTION_NAMES = [
  "delivery_partners",
  "partner_locations",
  "delivery_offers",
  "delivery_assignments",
  "partner_wallets",
  "wallet_transactions",
  "incentive_campaigns",
  "partner_incentive_progress",
  "delivery_ratings",
  "support_tickets",
  "partner_documents",
  "partner_audit_logs",
  "otp_challenges",
  "dispatch_settings",
  "payout_requests",
  "h3_cells",
  "delivery_dispatch_attempts",
];

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
await client.connect();
const db = client.db(dbName);

try {
  if (isRollback) {
    console.log(`Rolling back delivery partner schema in database "${dbName}"...`);
    const existingCollections = await db.listCollections().toArray();
    const existingNames = new Set(existingCollections.map((c) => c.name));

    for (const colName of DELIVERY_COLLECTION_NAMES) {
      if (existingNames.has(colName)) {
        const count = await db.collection(colName).countDocuments();
        if (count > 0 && !process.argv.includes("--force")) {
          console.warn(
            `Skipping non-empty collection "${colName}" (${count} docs). Pass --force to drop.`
          );
          continue;
        }
        await db.collection(colName).drop();
        console.log(`Dropped collection: ${colName}`);
      }
    }

    // Remove partner-specific fields and indexes from orders if empty/safe
    const ordersCol = db.collection("orders");
    for (const idxName of ["partnerId_1_status_1_createdAt_-1", "status_1_deliveryDispatchStatus_1_createdAt_-1"]) {
      await ordersCol.dropIndex(idxName).catch(() => { });
    }
    const usersCol = db.collection("users");
    await usersCol.dropIndex("uniq_partner_phone").catch(() => { });

    console.log("Rollback completed.");
  } else {
    console.log(`Running delivery partner migration in database "${dbName}"...`);

    const users = db.collection("users");
    await users.createIndex(
      { phone: 1 },
      {
        unique: true,
        partialFilterExpression: { role: "DELIVERY_PARTNER", phone: { $type: "string" } },
        name: "uniq_partner_phone",
      }
    );

    const orders = db.collection("orders");
    await orders.createIndexes([
      { key: { partnerId: 1, status: 1, createdAt: -1 } },
      { key: { status: 1, deliveryDispatchStatus: 1, createdAt: -1 } },
    ]);

    await Promise.all([
      db.collection("delivery_partners").createIndexes([
        { key: { userId: 1 }, unique: true, name: "uniq_dp_user" },
        { key: { phone: 1 }, unique: true, name: "uniq_dp_phone" },
        {
          key: { email: 1 },
          unique: true,
          partialFilterExpression: { email: { $type: "string" } },
          name: "uniq_dp_email_sparse",
        },
        { key: { currentLocation: "2dsphere" }, name: "geo_dp_location" },
        {
          key: { approvalStatus: 1, isOnline: 1, activeDeliveryCount: 1 },
          name: "idx_dp_dispatch_eligibility",
        },
        {
          key: { approvalStatus: 1, isOnline: 1, h3CellId: 1, activeDeliveryCount: 1 },
          name: "idx_dp_h3_dispatch",
        },
        { key: { h3AnalyticsCellId: 1 }, name: "idx_dp_h3_analytics" },
      ]),
      db.collection("partner_locations").createIndexes([
        { key: { partnerId: 1, recordedAt: -1 }, name: "idx_pl_partner_time" },
        { key: { h3CellId: 1, recordedAt: -1 }, name: "idx_pl_h3_time" },
        { key: { location: "2dsphere" }, name: "geo_pl_location" },
        { key: { expiresAt: 1 }, expireAfterSeconds: 0, name: "ttl_pl_retention" },
      ]),
      db.collection("stores").createIndexes([
        { key: { h3CellId: 1, isOnline: 1 }, name: "idx_stores_h3_online" },
      ]),
      db.collection("h3_cells").createIndexes([
        { key: { h3CellId: 1 }, unique: true, name: "uniq_h3_cell" },
        { key: { analyticsParentCellId: 1, isServiceable: 1 }, name: "idx_h3_parent_serviceable" },
        { key: { center: "2dsphere" }, name: "geo_h3_center" },
      ]),
      db.collection("delivery_dispatch_attempts").createIndexes([
        { key: { orderId: 1, createdAt: -1 }, name: "idx_dda_order_time" },
        { key: { storeH3CellId: 1, createdAt: -1 }, name: "idx_dda_cell_time" },
      ]),
      db.collection("delivery_offers").createIndexes([
        {
          key: { orderId: 1, partnerId: 1, attemptNumber: 1 },
          unique: true,
          name: "uniq_do_order_partner_attempt",
        },
        { key: { partnerId: 1, status: 1, expiresAt: 1 }, name: "idx_do_partner_active" },
        { key: { status: 1, expiresAt: 1 }, name: "idx_do_expiry_sweep" },
      ]),
      db.collection("delivery_assignments").createIndexes([
        { key: { orderId: 1 }, unique: true, name: "uniq_da_order" },
        { key: { partnerId: 1, status: 1, assignedAt: -1 }, name: "idx_da_partner_status" },
        { key: { status: 1, updatedAt: -1 }, name: "idx_da_status_updated" },
      ]),
      db.collection("partner_wallets").createIndexes([
        { key: { partnerId: 1 }, unique: true, name: "uniq_pw_partner" },
      ]),
      db.collection("wallet_transactions").createIndexes([
        { key: { idempotencyKey: 1 }, unique: true, name: "uniq_wt_idempotency" },
        { key: { partnerId: 1, createdAt: -1 }, name: "idx_wt_partner_time" },
        { key: { assignmentId: 1, type: 1 }, name: "idx_wt_assignment_type" },
      ]),
      db.collection("payout_requests").createIndexes([
        { key: { idempotencyKey: 1 }, unique: true, name: "uniq_pr_idempotency" },
        { key: { partnerId: 1, requestedAt: -1 }, name: "idx_pr_partner_time" },
        { key: { status: 1, requestedAt: -1 }, name: "idx_pr_status" },
      ]),
      db.collection("incentive_campaigns").createIndexes([
        { key: { isActive: 1, period: 1, endAt: 1 }, name: "idx_ic_active_period" },
      ]),
      db.collection("partner_incentive_progress").createIndexes([
        {
          key: { partnerId: 1, campaignId: 1, periodKey: 1 },
          unique: true,
          name: "uniq_pip_partner_campaign_period",
        },
        { key: { partnerId: 1, updatedAt: -1 }, name: "idx_pip_partner_updated" },
      ]),
      db.collection("delivery_ratings").createIndexes([
        { key: { orderId: 1 }, unique: true, name: "uniq_dr_order" },
        { key: { partnerId: 1, createdAt: -1 }, name: "idx_dr_partner_time" },
      ]),
      db.collection("support_tickets").createIndexes([
        { key: { partnerId: 1, status: 1, createdAt: -1 }, name: "idx_st_partner_status" },
        { key: { priority: 1, status: 1, createdAt: -1 }, name: "idx_st_priority_status" },
        { key: { orderId: 1 }, name: "idx_st_order" },
      ]),
      db.collection("partner_documents").createIndexes([
        { key: { partnerId: 1, docType: 1 }, unique: true, name: "uniq_pdoc_partner_type" },
        { key: { verificationStatus: 1, updatedAt: -1 }, name: "idx_pdoc_status" },
        { key: { expiresAt: 1 }, name: "idx_pdoc_expiry" },
      ]),
      db.collection("partner_audit_logs").createIndexes([
        { key: { entityType: 1, entityId: 1, createdAt: -1 }, name: "idx_pal_entity_time" },
        { key: { actorId: 1, createdAt: -1 }, name: "idx_pal_actor_time" },
        { key: { action: 1, createdAt: -1 }, name: "idx_pal_action_time" },
      ]),
      db.collection("otp_challenges").createIndexes([
        { key: { phone: 1, purpose: 1, createdAt: -1 }, name: "idx_otp_phone_purpose" },
        { key: { expiresAt: 1 }, expireAfterSeconds: 0, name: "ttl_otp_expiry" },
      ]),
      db.collection("dispatch_settings").createIndexes([
        { key: { key: 1 }, unique: true, name: "uniq_ds_key" },
      ]),
    ]);

    const now = new Date();
    await db.collection("dispatch_settings").updateOne(
      { key: "GLOBAL" },
      {
        $setOnInsert: {
          key: "GLOBAL",
          h3Resolution: 8,
          analyticsH3Resolution: 7,
          maxH3Rings: 5,
          offerBatchSize: 3,
          riderSearchRadiusKm: 5,
          offerExpirySec: 75,
          maxOfferAttempts: 5,
          basePayAmount: 30,
          perKmRate: 10,
          baseDistanceKm: 3,
          minPayoutAmount: 100,
          locationRetentionDays: 7,
          updatedAt: now,
        },
      },
      { upsert: true }
    );

    console.log("Delivery partner migration and default settings seed completed.");
  }
} finally {
  await client.close();
}
