// EmailJS Integration for LokaLink
const EMAILJS_SERVICE_ID = "service_38eawjk";
const EMAILJS_PUBLIC_KEY = "omWtXBZRZK0vPK1r7";
const TEMPLATE_READY_FOR_PICKUP = "template_0b9owsh";
const TEMPLATE_DISAPPROVED = "template_n64i4rn";

function initEmailJS() {
    emailjs.init(EMAILJS_PUBLIC_KEY);
}

export async function sendReadyForPickup({ toEmail, toName, refNumber, service }) {
    try {
        await emailjs.send(EMAILJS_SERVICE_ID, TEMPLATE_READY_FOR_PICKUP, {
            to_email: toEmail,
            to_name: toName,
            ref_number: refNumber,
            service: service
        });
        console.log('Ready for pickup email sent to', toEmail);
    } catch (e) {
        console.error('Ready for pickup email failed:', e);
    }
}

export async function sendDisapproved({ toEmail, toName, refNumber, service, reason }) {
    try {
        await emailjs.send(EMAILJS_SERVICE_ID, TEMPLATE_DISAPPROVED, {
            to_email: toEmail,
            to_name: toName,
            ref_number: refNumber,
            service: service,
            reason: reason || 'No reason provided.'
        });
        console.log('Disapproval email sent to', toEmail);
    } catch (e) {
        console.error('Disapproval email failed:', e);
    }
}

export { initEmailJS };
