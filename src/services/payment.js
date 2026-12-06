/**
 * AESTYLIA — Modular Checkout & Payment Integration Service
 * Ready for Razorpay Checkout when RAZORPAY_KEY_ID + server order endpoint are configured.
 * Operates cleanly at ₹0 infrastructure cost via direct Studio WhatsApp / Email inquiry links.
 */
window.AESTYLIA_PAYMENT = (function () {
    "use strict";

    // Set your public Razorpay Key ID (safe public key) and backend order endpoint when ready:
    const RAZORPAY_CONFIG = {
        keyId: "",
        createOrderEndpoint: ""
    };

    function generateOrderNumber() {
        const year = new Date().getFullYear();
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        let suffix = "";
        for (let i = 0; i < 6; i += 1) {
            suffix += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return "AE-" + year + "-" + suffix;
    }

    function isRazorpayConfigured() {
        return Boolean(
            RAZORPAY_CONFIG.keyId &&
            RAZORPAY_CONFIG.createOrderEndpoint &&
            typeof window.Razorpay === "function"
        );
    }

    async function launchRazorpayCheckout(orderPayload) {
        if (!isRazorpayConfigured()) {
            return {
                ok: false,
                reason: "unconfigured",
                message: "Online Razorpay gateway is not configured yet. Use Studio WhatsApp or Email confirmation below."
            };
        }

        const resp = await fetch(RAZORPAY_CONFIG.createOrderEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                amountPaise: Math.round(orderPayload.total * 100),
                orderNumber: orderPayload.order_number,
                currency: "INR"
            })
        });
        if (!resp.ok) {
            throw new Error("Could not initialize Razorpay order on server.");
        }
        const serverOrder = await resp.json();

        return new Promise((resolve, reject) => {
            const rzp = new window.Razorpay({
                key: RAZORPAY_CONFIG.keyId,
                amount: serverOrder.amount,
                currency: "INR",
                name: "AESTYLIA",
                description: "AESTYLIA Order " + orderPayload.order_number,
                order_id: serverOrder.id,
                prefill: {
                    name: orderPayload.shipping_name,
                    email: orderPayload.shipping_email,
                    contact: orderPayload.shipping_phone
                },
                theme: { color: "#0D0D0D" },
                handler: function (response) {
                    resolve({ ok: true, paymentId: response.razorpay_payment_id });
                },
                modal: {
                    ondismiss: function () {
                        reject(new Error("Payment window closed before completion."));
                    }
                }
            });
            rzp.open();
        });
    }

    function formatOrderText(order) {
        const lines = [
            "AESTYLIA — ORDER SUMMARY",
            "STYLE BEYOND THE ORDINARY.",
            "----------------------------------------",
            "Order ID: " + order.order_number,
            "Date: " + (order.created_at_display || new Date().toLocaleDateString("en-IN")),
            "Status: " + String(order.status || "pending").toUpperCase(),
            "Method: " + String(order.payment_method || "whatsapp_inquiry").replace(/_/g, " ").toUpperCase(),
            "",
            "ITEMS:",
            order.items_summary,
            "",
            "Subtotal: ₹" + order.subtotal,
            order.discount_amount > 0 ? "Discount (" + order.promo_code + "): -₹" + order.discount_amount : null,
            "Total: ₹" + order.total + " (Inclusive of all taxes)",
            "",
            "DELIVERY DETAILS:",
            order.shipping_name,
            order.shipping_phone + " · " + order.shipping_email,
            order.shipping_address
        ].filter(Boolean);
        return lines.join("\n");
    }

    function buildWhatsAppOrderUrl(order) {
        const text = encodeURIComponent(formatOrderText(order));
        return "https://wa.me/?text=" + text;
    }

    function buildEmailOrderUrl(order) {
        const subject = encodeURIComponent("AESTYLIA Order Confirmation — " + order.order_number);
        const body = encodeURIComponent(formatOrderText(order));
        return "mailto:care@aestylia.com?subject=" + subject + "&body=" + body;
    }

    function downloadOrderSummaryText(order) {
        const content = formatOrderText(order);
        const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = (order.order_number || "aestylia-order") + ".txt";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    return {
        generateOrderNumber,
        isRazorpayConfigured,
        launchRazorpayCheckout,
        formatOrderText,
        buildWhatsAppOrderUrl,
        buildEmailOrderUrl,
        downloadOrderSummaryText
    };
})();
