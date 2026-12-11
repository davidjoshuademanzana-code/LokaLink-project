// EmailJS Integration for LokaLink
const EMAILJS_SERVICE_ID = "service_38eawjk";
const EMAILJS_PUBLIC_KEY = "omWtXBZRZK0vPK1r7";
const TEMPLATE_READY_FOR_PICKUP = "template_0b9owsh";
const TEMPLATE_DISAPPROVED = "template_n64i4rn";

function initEmailJS() {
    emailjs.init(EMAILJS_PUBLIC_KEY);
}

export async function sendReadyForPickup({ toEmail, toName, refNumber, service }) {
    console.log('sendReadyForPickup called with:', { toEmail, toName, refNumber, service });
    try {
        var result = await emailjs.send(EMAILJS_SERVICE_ID, TEMPLATE_READY_FOR_PICKUP, {
            to_email: toEmail,
            to_name: toName,
            ref_number: refNumber,
            service: service
        });
        console.log('Ready for pickup email sent successfully:', result);
        return { success: true, result };
    } catch (e) {
        console.error('Ready for pickup email FAILED:', e);
        console.error('Error details:', e.message, e.text, e.status);
        return { success: false, error: e.message };
    }
}

export async function sendDisapproved({ toEmail, toName, refNumber, service, reason }) {
    console.log('sendDisapproved called with:', { toEmail, toName, refNumber, service, reason });
    try {
        var result = await emailjs.send(EMAILJS_SERVICE_ID, TEMPLATE_DISAPPROVED, {
            to_email: toEmail,
            to_name: toName,
            ref_number: refNumber,
            service: service,
            reason: reason || 'No reason provided.'
        });
        console.log('Disapproval email sent successfully:', result);
        return { success: true, result };
    } catch (e) {
        console.error('Disapproval email FAILED:', e);
        console.error('Error details:', e.message, e.text, e.status);
        return { success: false, error: e.message };
    }
}

export { initEmailJS };


