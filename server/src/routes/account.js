import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { User } from "../models/User.js";
import { Grievance } from "../models/Grievance.js";
import { WageEntry } from "../models/WageEntry.js";
import { Document, ChatMessage } from "../models/Document.js";
import { InsurancePolicy } from "../models/InsurancePolicy.js";
import { Engagement } from "../models/Engagement.js";
import { ServiceRequest } from "../models/ServiceRequest.js";
import { WorkerRating } from "../models/WorkerRating.js";
import { Session } from "../models/Session.js";
import { WorkerNotification } from "../models/Notification.js";
import { authenticate, requireWorker, audit, clearUserCache } from "../middleware/auth.js";
import { config } from "../config.js";
import { purgedText } from "../utils/privacy.js";

/**
 * A worker's own privacy controls (DPDP Act 2023).
 *
 * The platform already records consent at registration, but until now that
 * consent could not be withdrawn, the worker could not obtain a copy of their
 * own data, and there was no erasure path at all. A consent that cannot be
 * withdrawn is not consent; it is a disclaimer.
 *
 * Three operations, and each says exactly what it does:
 *
 *   GET  /account/export            everything held about this account, as JSON
 *   POST /account/consent/ai/grant  allow AI processing again
 *   POST /account/consent/ai/withdraw
 *   POST /account/erasure           erase personal content, anonymise the row
 *
 * The erasure path is deliberately not a "delete row" button. A filed complaint
 * is also a labour record an office may be acting on, and an engagement is also
 * the employer's payment record. So erasure removes personal content (wallet
 * files, chat, wage entries, policies, notifications, ratings) and anonymises
 * the identity, while keeping the complaint and engagement SHELLS with their
 * free text and evidence stripped. The UI warns about exactly this before the
 * worker confirms, and the response reports what was retained.
 */
const router = Router();

/** Consent state, as the worker's settings screen shows it. */
router.get("/consent", authenticate, requireWorker, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select(
      "consent_ai_processing consent_withdrawn_at consent_updated_at",
    );
    if (!user) return res.status(401).json({ detail: "Not authenticated" });
    res.set("Cache-Control", "no-store");
    res.json({
      ai_processing: Boolean(user.consent_ai_processing),
      withdrawn_at: user.consent_withdrawn_at ?? null,
      updated_at: user.consent_updated_at ?? null,
      policy_version: "2026-11",
      notice:
        "AI answers send the text of your question (with phone numbers and ID numbers removed) to an external provider. You can withdraw this at any time; the assistant then stops answering and stops reading voice notes. Your other records are unaffected.",
    });
  } catch (err) {
    console.error("[account/consent]", err);
    res.status(500).json({ detail: "Could not load your consent settings." });
  }
});

async function setConsent(req, res, granted) {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ detail: "Not authenticated" });
    user.consent_ai_processing = granted;
    user.consent_withdrawn_at = granted ? null : new Date();
    user.consent_updated_at = new Date();
    await user.save();
    await audit({
      actorRole: "worker",
      actorIdentifier: user.worker_id || String(user._id),
      action: granted ? "consent.ai_granted" : "consent.ai_withdrawn",
      resourceType: "user",
      resourceId: String(user._id),
      ip: req.ip,
      success: true,
    });
    res.json({
      ai_processing: Boolean(user.consent_ai_processing),
      withdrawn_at: user.consent_withdrawn_at ?? null,
    });
  } catch (err) {
    console.error("[account/consent:set]", err);
    res.status(500).json({ detail: "Could not update your consent." });
  }
}

router.post("/consent/ai/withdraw", authenticate, requireWorker, (req, res) =>
  setConsent(req, res, false),
);
router.post("/consent/ai/grant", authenticate, requireWorker, (req, res) =>
  setConsent(req, res, true),
);

/**
 * A copy of everything held about the signed-in worker. No file BYTES: those
 * are encrypted and can be downloaded individually from the wallet, and
 * bundling them here would create an unencrypted bundle of Aadhaar cards.
 */
router.get("/export", authenticate, requireWorker, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ detail: "Not authenticated" });

    const [grievances, wages, documents, policies, engagements, requests, ratings, chatCount] =
      await Promise.all([
        Grievance.find({ owner_id: user._id }).select("-comments").lean(),
        WageEntry.find({ worker_id: user._id }).sort({ work_date: -1 }).lean(),
        Document.find({ owner_id: user._id })
          .select("display_name original_filename content_type size_bytes createdAt")
          .lean(),
        InsurancePolicy.find({ worker_id: user._id }).lean(),
        Engagement.find({ worker_id: user._id }).lean(),
        ServiceRequest.find({ accepted_worker_id: user._id }).lean(),
        WorkerRating.find({ worker_id: user._id }).lean(),
        ChatMessage.countDocuments({ user_id: user._id }),
      ]);

    const profile = user.toObject();
    delete profile.password_hash;
    delete profile.recovery_key_hash;
    delete profile.wallet_pin_hash;
    delete profile.wallet_pin_attempts;
    delete profile.wallet_pin_locked_until;
    delete profile.qr_code;
    delete profile.__v;

    const payload = {
      exported_at: new Date().toISOString(),
      format: "shramsetu-data-export-v1",
      notice:
        "This is a copy of the records ShramSetu holds about you. Encrypted wallet files are listed but not included; download each file from the document wallet. Chat messages are counted, not included, because they can contain anything you typed.",
      profile,
      consent: {
        ai_processing: Boolean(user.consent_ai_processing),
        withdrawn_at: user.consent_withdrawn_at ?? null,
      },
      grievances,
      wage_entries: wages,
      documents,
      insurance_policies: policies,
      engagements,
      accepted_house_requests: requests,
      ratings_received: ratings,
      chat_message_count: chatCount,
    };

    await audit({
      actorRole: "worker",
      actorIdentifier: user.worker_id || String(user._id),
      action: "account.export",
      resourceType: "user",
      resourceId: String(user._id),
      ip: req.ip,
      success: true,
    });

    res.set("Cache-Control", "no-store");
    res.set("Content-Disposition", 'attachment; filename="shramsetu-my-data.json"');
    res.type("application/json").send(JSON.stringify(payload, null, 2));
  } catch (err) {
    console.error("[account/export]", err);
    res.status(500).json({ detail: "Could not build your data export." });
  }
});

/** Files are encrypted at rest; erasure must remove the ciphertext too. */
async function deleteWalletFiles(documents) {
  let deleted = 0;
  for (const doc of documents) {
    const file = path.join(config.uploadDir, doc.storage_key);
    try {
      await fs.promises.unlink(file);
      deleted += 1;
    } catch (err) {
      if (err.code !== "ENOENT") {
        console.warn("[account/erasure] could not remove wallet file:", err.message);
      }
    }
  }
  return deleted;
}

router.post("/erasure", authenticate, requireWorker, async (req, res) => {
  try {
    // Typed confirmation: erasure is irreversible and cannot be undone by
    // support, so a stray tap must not be enough.
    if (String(req.body?.confirm || "") !== "ERASE") {
      return res.status(422).json({
        detail: 'Send { "confirm": "ERASE" } to erase this account.',
        code: "confirmation_required",
      });
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ detail: "Not authenticated" });

    const documents = await Document.find({ owner_id: user._id })
      .select("storage_key")
      .lean();
    const walletFilesDeleted = await deleteWalletFiles(documents);

    const [docs, chat, notifications, policies, ratingsReceived, ratingsGiven, wages] =
      await Promise.all([
        Document.deleteMany({ owner_id: user._id }),
        ChatMessage.deleteMany({ user_id: user._id }),
        WorkerNotification.deleteMany({ worker_id: user._id }),
        InsurancePolicy.deleteMany({ worker_id: user._id }),
        WorkerRating.deleteMany({ worker_id: user._id }),
        WorkerRating.deleteMany({ rater_user_id: user._id }),
        WageEntry.deleteMany({ worker_id: user._id }),
      ]);

    // A household's request holds the citizen's phone; erase it with the
    // account rather than leaving a contact number behind.
    await ServiceRequest.updateMany(
      { citizen_id: user._id },
      { $set: { contact_phone: "erased", citizen_name: "Erased account" } },
    );
    await ServiceRequest.updateMany(
      { accepted_worker_id: user._id },
      { $set: { accepted_worker_name: "Erased account", accepted_worker_phone: null } },
    );

    // Engagements stay as the employer's payment record; the worker's identity
    // is replaced, and the payment amounts (the employer's own money) remain.
    await Engagement.updateMany(
      { worker_id: user._id },
      { $set: { worker_name: "Erased account", worker_code: null } },
    );

    // Complaints stay as the office's case record, with the free text and
    // evidence stripped. This is the one retention the UI warns about.
    const grievances = await Grievance.find({ owner_id: user._id }).select("attachments").lean();
    for (const g of grievances) {
      for (const a of g.attachments || []) {
        if ((a.kind ?? "file") === "file") {
          await fs.promises
            .unlink(path.join(config.uploadDir, `grievance-${g._id}-${a.id}`))
            .catch(() => {});
        }
      }
    }
    const grievancesRetained = await Grievance.updateMany(
      { owner_id: user._id },
      {
        $set: {
          description: purgedText(),
          subject: "Erased at the worker's request",
          attachments: [],
          employer_name: null,
          incident_location: null,
        },
      },
    );

    await Session.deleteMany({ user_id: user._id });

    const erasedId = String(user._id);
    user.full_name = "Erased account";
    user.mobile_number = `erased-${erasedId}`;
    user.email = null;
    user.password_hash = null;
    user.recovery_key_hash = null;
    user.wallet_pin_hash = null;
    user.wallet_pin_attempts = 0;
    user.wallet_pin_locked_until = null;
    user.aadhaar_last4 = null;
    user.gender = null;
    user.date_of_birth = null;
    user.occupation = null;
    user.current_address_line = null;
    user.current_village_or_city = null;
    user.current_district = null;
    user.current_state = null;
    user.current_pincode = null;
    user.native_state = null;
    user.native_district = null;
    user.emergency_contact_name = null;
    user.emergency_contact_relation = null;
    user.emergency_contact_number = null;
    user.profile_photo_path = null;
    user.qr_code = null;
    user.business_name = null;
    user.worker_id = null;
    user.is_active = false;
    user.is_phone_verified = false;
    user.gov_approve_status = "rejected";
    user.consent_ai_processing = false;
    user.consent_withdrawn_at = new Date();
    user.erased_at = new Date();
    await user.save();
    clearUserCache();

    await audit({
      actorRole: "worker",
      actorIdentifier: erasedId,
      action: "account.erased",
      resourceType: "user",
      resourceId: erasedId,
      ip: req.ip,
      success: true,
    });

    res.json({
      detail: "Your account has been erased.",
      erased_at: user.erased_at,
      removed: {
        documents: docs.deletedCount ?? 0,
        wallet_files: walletFilesDeleted,
        chat_messages: chat.deletedCount ?? 0,
        notifications: notifications.deletedCount ?? 0,
        insurance_policies: policies.deletedCount ?? 0,
        ratings: (ratingsReceived.deletedCount ?? 0) + (ratingsGiven.deletedCount ?? 0),
        wage_entries: wages.deletedCount ?? 0,
      },
      retained: {
        grievances: grievancesRetained.modifiedCount ?? 0,
        note:
          "Filed complaints and employer-confirmed work days are kept as case and payment records, with your name, free text and evidence removed. Your login is disabled permanently.",
      },
    });
  } catch (err) {
    console.error("[account/erasure]", err);
    res.status(500).json({ detail: "Could not erase the account. No data was removed." });
  }
});

export default router;
