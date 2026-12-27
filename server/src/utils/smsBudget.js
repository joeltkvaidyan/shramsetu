/**
 * SMS send budget — a spend guard, not a rate limiter.
 *
 * Once a real gateway is configured, every OTP and every event notification
 * costs money. The per-number resend cooldown and the per-IP request limiter
 * stop a single attacker from hammering one endpoint, but neither stops a
 * distributed script from turning the OTP form into a bill, and neither stops a
 * bug in a notification loop from texting the same worker all night.
 *
 * So two independent ceilings, per provider, per UTC day:
 *   - a platform-wide daily budget (SMS_DAILY_BUDGET),
 *   - a per-recipient daily cap (SMS_MAX_PER_RECIPIENT_DAY).
 *
 * Exhausting either throws SmsBudgetError, which the OTP path already surfaces
 * as a 502 "could not send" — the worker is never told a code is on its way when
 * the budget refused to pay for it.
 *
 * Honest limitation: the counters are in-process, like the rate limiters. A
 * multi-instance deployment needs a shared counter (Redis) for the budget to be
 * a real cap; today each instance enforces its own share.
 */
import { config } from "../config.js";

const state = {
  day: null,
  perProvider: new Map(),
  perRecipient: new Map(),
};

export class SmsBudgetError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = "SmsBudgetError";
    this.code = "sms_budget_exhausted";
    Object.assign(this, details);
  }
}

function utcDay(now) {
  return new Date(now).toISOString().slice(0, 10);
}

function rollover(now) {
  const day = utcDay(now);
  if (state.day !== day) {
    state.day = day;
    state.perProvider.clear();
    state.perRecipient.clear();
    return day;
  }
  return state.day;
}

/**
 * Reserve one message against both ceilings.
 *
 * @param {string} mobile E.164-without-+91 recipient (as stored on the user)
 * @param {{now?: Date, dailyBudget?: number, perRecipientDaily?: number}} [opts]
 * @returns {{used: number, remaining: number|null}}
 * @throws {SmsBudgetError}
 */
export function consumeSms(
  mobile,
  {
    now = new Date(),
    dailyBudget = config.sms.dailyBudget,
    perRecipientDaily = config.sms.perRecipientDaily,
  } = {},
) {
  rollover(now);
  const provider = config.sms.provider;
  const used = state.perProvider.get(provider) ?? 0;

  if (dailyBudget > 0 && used >= dailyBudget) {
    throw new SmsBudgetError(
      `Daily SMS budget of ${dailyBudget} messages is exhausted for provider '${provider}'.`,
      { used, limit: dailyBudget },
    );
  }

  const recipientUsed = state.perRecipient.get(String(mobile)) ?? 0;
  if (perRecipientDaily > 0 && recipientUsed >= perRecipientDaily) {
    throw new SmsBudgetError(
      `This number has already received ${perRecipientDaily} messages today.`,
      { used: recipientUsed, limit: perRecipientDaily },
    );
  }

  state.perProvider.set(provider, used + 1);
  state.perRecipient.set(String(mobile), recipientUsed + 1);
  return {
    used: used + 1,
    remaining: dailyBudget > 0 ? Math.max(0, dailyBudget - used - 1) : null,
  };
}

/** Read-only view for the ops/admin surface (and for tests). */
export function smsBudgetSnapshot(now = new Date()) {
  const day = utcDay(now);
  return {
    day,
    provider: config.sms.provider,
    sent_today: state.day === day ? state.perProvider.get(config.sms.provider) ?? 0 : 0,
    daily_budget: config.sms.dailyBudget,
    per_recipient_cap: config.sms.perRecipientDaily,
  };
}

/** Test hook: forget every counter. */
export function resetSmsBudget() {
  state.day = null;
  state.perProvider.clear();
  state.perRecipient.clear();
}
