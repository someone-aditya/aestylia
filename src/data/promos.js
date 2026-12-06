/**
 * AESTYLIA — Promo Code Registry (Zero-Fabrication Default: Empty)
 * No unannounced discounts are fabricated. To activate a campaign code,
 * add an entry to window.AESTYLIA_PROMOS below, for example:
 *   "DROP001": { type: "percent", value: 10, minSubtotal: 1500, label: "10% off Drop 001" }
 */
window.AESTYLIA_PROMOS = {};

window.AESTYLIA_VALIDATE_PROMO = function validatePromoCode(rawCode, subtotal) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code) {
        return { valid: false, code: "", discountAmount: 0, message: "Enter a promo code to apply." };
    }

    const promo = window.AESTYLIA_PROMOS && window.AESTYLIA_PROMOS[code];
    if (!promo) {
        return {
            valid: false,
            code,
            discountAmount: 0,
            message: "No active promotion matches \"" + code + "\"."
        };
    }

    const safeSubtotal = Math.max(0, Number(subtotal) || 0);
    if (promo.minSubtotal && safeSubtotal < promo.minSubtotal) {
        return {
            valid: false,
            code,
            discountAmount: 0,
            message: "Minimum bag subtotal of ₹" + promo.minSubtotal + " required for " + code + "."
        };
    }

    let discountAmount = 0;
    if (promo.type === "percent") {
        discountAmount = Math.round((safeSubtotal * Number(promo.value || 0)) / 100);
    } else if (promo.type === "flat") {
        discountAmount = Math.round(Number(promo.value || 0));
    }

    discountAmount = Math.max(0, Math.min(discountAmount, safeSubtotal - 1));
    return {
        valid: discountAmount > 0,
        code,
        discountAmount,
        message: promo.label ? promo.label + " applied (−₹" + discountAmount + ")." : code + " applied."
    };
};
