import mongoose from "mongoose";

const { Schema } = mongoose;

/**
 * WageSlipRequest — a worker asking their employer for the Form V slip.
 *
 * The wage-slip route is employer-issued by design: a worker cannot write the
 * employer's statutory document for them. But a worker *can* ask, and until now
 * there was no way to. One request per engagement: a declined request can be
 * raised again (it returns to `pending`), and issuing the slip fulfils it
 * automatically, so the request never outlives the thing it asked for.
 */
export const SLIP_REQUEST_STATUSES = ["pending", "fulfilled", "declined"];

const WageSlipRequestSchema = new Schema(
  {
    engagement_id: { type: Schema.Types.ObjectId, ref: "Engagement", required: true, unique: true },
    worker_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    employer_account_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: { type: String, enum: SLIP_REQUEST_STATUSES, default: "pending", index: true },
    note: { type: String, default: null, maxlength: 300 },
    response_note: { type: String, default: null, maxlength: 300 },
    requested_at: { type: Date, default: null },
    responded_at: { type: Date, default: null },
  },
  { timestamps: true, collection: "wage_slip_requests" }
);

WageSlipRequestSchema.methods.toJSON = function () {
  return {
    id: String(this._id),
    engagement_id: String(this.engagement_id),
    status: this.status,
    note: this.note ?? null,
    response_note: this.response_note ?? null,
    requested_at: this.requested_at,
    responded_at: this.responded_at ?? null,
  };
};

export const WageSlipRequest = mongoose.model("WageSlipRequest", WageSlipRequestSchema);
