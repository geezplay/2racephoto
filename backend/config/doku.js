const crypto = require('crypto');

// DOKU API Base URLs
const DOKU_BASE_URL = process.env.DOKU_IS_PRODUCTION === 'true'
    ? 'https://api.doku.com'
    : 'https://api-sandbox.doku.com';

const CLIENT_ID = process.env.DOKU_CLIENT_ID;
const SECRET_KEY = process.env.DOKU_SECRET_KEY;

/**
 * Generate ISO8601 UTC timestamp for DOKU Request-Timestamp header
 * Format: 2020-08-11T08:45:42Z
 */
function generateTimestamp() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Generate a unique Request-Id (UUID v4)
 */
function generateRequestId() {
    return crypto.randomUUID();
}

/**
 * Generate component signature for DOKU API
 * Digest = SHA256(body) encoded in Base64
 * Signature = HMAC-SHA256("Client-Id:" + clientId + "\n" + "Request-Id:" + requestId + "\n" + "Request-Timestamp:" + timestamp + "\n" + "Request-Target:" + target + "\n" + "Digest:" + digest, secretKey)
 */
function generateSignature(body, requestId, timestamp, requestTarget) {
    // Step 1: Create digest of request body
    const digest = crypto
        .createHash('sha256')
        .update(JSON.stringify(body))
        .digest('base64');

    // Step 2: Create component signature string
    const componentSignature = [
        `Client-Id:${CLIENT_ID}`,
        `Request-Id:${requestId}`,
        `Request-Timestamp:${timestamp}`,
        `Request-Target:${requestTarget}`,
        `Digest:${digest}`
    ].join('\n');

    // Step 3: Generate HMAC-SHA256 signature
    const signature = crypto
        .createHmac('sha256', SECRET_KEY)
        .update(componentSignature)
        .digest('base64');

    return `HMACSHA256=${signature}`;
}

/**
 * Verify notification signature from DOKU webhook
 */
function verifyNotificationSignature(headers, body) {
    try {
        const clientId = headers['client-id'];
        const requestId = headers['request-id'];
        const requestTimestamp = headers['request-timestamp'];
        const signatureHeader = headers['signature'];
        const requestTarget = headers['request-target'] || '/notification';

        if (!clientId || !requestId || !requestTimestamp || !signatureHeader) {
            return false;
        }

        // Generate expected signature
        const digest = crypto
            .createHash('sha256')
            .update(JSON.stringify(body))
            .digest('base64');

        const componentSignature = [
            `Client-Id:${clientId}`,
            `Request-Id:${requestId}`,
            `Request-Timestamp:${requestTimestamp}`,
            `Request-Target:${requestTarget}`,
            `Digest:${digest}`
        ].join('\n');

        const expectedSignature = crypto
            .createHmac('sha256', SECRET_KEY)
            .update(componentSignature)
            .digest('base64');

        const receivedSignature = signatureHeader.replace('HMACSHA256=', '');

        return crypto.timingSafeEqual(
            Buffer.from(expectedSignature),
            Buffer.from(receivedSignature)
        );
    } catch (error) {
        console.error('Signature verification error:', error);
        return false;
    }
}

module.exports = {
    DOKU_BASE_URL,
    CLIENT_ID,
    generateTimestamp,
    generateRequestId,
    generateSignature,
    verifyNotificationSignature
};
