const express = require('express');
const {
    DOKU_BASE_URL,
    CLIENT_ID,
    generateTimestamp,
    generateRequestId,
    generateSignature,
    verifyNotificationSignature
} = require('../config/doku');
const { Order, OrderItem, Photo, User, Event } = require('../models');
const { sequelize } = require('../config/db');

const router = express.Router();

// @route   GET /api/payment
// @desc    Get payment API info
router.get('/', (req, res) => {
    res.json({
        message: 'Payment API (DOKU)',
        endpoints: [
            { method: 'POST', path: '/create-payment', description: 'Create DOKU payment URL' },
            { method: 'POST', path: '/notification', description: 'Handle DOKU webhook' }
        ]
    });
});

// @route   GET /api/payment/create-payment
// @desc    Info for create-payment endpoint
router.get('/create-payment', (req, res) => {
    res.json({
        message: 'This endpoint requires POST method',
        method: 'POST',
        body: {
            orderId: 'number (required) - Order ID to create payment for'
        },
        response: {
            payment_url: 'string - DOKU Checkout payment URL'
        }
    });
});

// Keep backward compatibility with old endpoint name
router.get('/create-token', (req, res) => {
    res.json({
        message: 'This endpoint has been migrated to /create-payment',
        method: 'POST',
        new_endpoint: '/api/payment/create-payment'
    });
});

// @route   POST /api/payment/create-payment
// @desc    Create DOKU Checkout payment URL
router.post('/create-payment', async (req, res) => {
    try {
        const { orderId } = req.body;

        const order = await Order.findByPk(orderId, {
            include: [{ model: OrderItem, as: 'items' }]
        });

        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        const invoiceNumber = `RACEPHOTO-${order.id}-${Date.now()}`;

        // Build DOKU Checkout request body
        const requestBody = {
            order: {
                amount: parseInt(order.total_price),
                invoice_number: invoiceNumber,
                currency: 'IDR',
                callback_url: process.env.DOKU_CALLBACK_URL || 'https://gp.geezplay.site/success',
                callback_url_cancel: process.env.DOKU_CANCEL_URL || 'https://gp.geezplay.site/cart',
                auto_redirect: true,
                line_items: order.items.map(item => ({
                    name: `Foto #${item.snap_photo_start_no || 'N/A'}`,
                    price: parseInt(item.price),
                    quantity: 1
                }))
            },
            payment: {
                payment_due_date: 60, // 60 minutes
                payment_method_types: ['VIRTUAL_ACCOUNT', 'ONLINE_TO_OFFLINE', 'CREDIT_CARD', 'DIRECT_DEBIT', 'E_WALLET', 'QRIS']
            },
            customer: {
                email: order.email,
                phone: order.whatsapp || '',
                name: order.email.split('@')[0] // Use email prefix as name
            }
        };

        // Generate DOKU request headers
        const requestId = generateRequestId();
        const timestamp = generateTimestamp();
        const requestTarget = '/checkout/v1/payment';
        const signature = generateSignature(requestBody, requestId, timestamp, requestTarget);

        // Call DOKU Checkout API
        const dokuResponse = await fetch(`${DOKU_BASE_URL}${requestTarget}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Client-Id': CLIENT_ID,
                'Request-Id': requestId,
                'Request-Timestamp': timestamp,
                'Signature': signature
            },
            body: JSON.stringify(requestBody)
        });

        const dokuData = await dokuResponse.json();

        if (!dokuResponse.ok) {
            console.error('DOKU API error:', dokuData);
            return res.status(dokuResponse.status).json({
                message: 'Failed to create payment',
                error: dokuData
            });
        }

        // Save payment URL and invoice number to order
        order.payment_url = dokuData.response?.payment?.url || dokuData.payment?.url || null;
        order.invoice_number = invoiceNumber;
        await order.save();

        res.json({
            payment_url: order.payment_url,
            invoice_number: invoiceNumber,
            order_id: order.id
        });
    } catch (error) {
        console.error('Create payment error:', error);
        res.status(500).json({ message: 'Failed to create payment' });
    }
});

// Keep backward compatibility: POST /create-token redirects to create-payment
router.post('/create-token', async (req, res) => {
    // Forward to the new endpoint
    req.url = '/create-payment';
    router.handle(req, res);
});

// @route   POST /api/payment/notification
// @desc    Handle DOKU webhook notification
router.post('/notification', async (req, res) => {
    const t = await sequelize.transaction();

    try {
        const notification = req.body;

        // Verify signature from DOKU (optional in sandbox, required in production)
        if (process.env.DOKU_IS_PRODUCTION === 'true') {
            const isValid = verifyNotificationSignature(req.headers, notification);
            if (!isValid) {
                await t.rollback();
                console.error('Invalid DOKU notification signature');
                return res.status(401).json({ message: 'Invalid signature' });
            }
        }

        // Extract transaction info from DOKU notification
        const invoiceNumber = notification.order?.invoice_number
            || notification.invoice_number
            || '';
        const transactionStatus = notification.transaction?.status
            || notification.transaction_status
            || notification.service?.status
            || '';

        // Extract original order ID from pattern RACEPHOTO-{id}-{timestamp}
        const orderIdMatch = invoiceNumber.match(/RACEPHOTO-(\d+)-/);
        if (!orderIdMatch) {
            await t.rollback();
            console.error('Invalid invoice_number format:', invoiceNumber);
            return res.status(400).json({ message: 'Invalid invoice number format' });
        }
        const realOrderId = orderIdMatch[1];

        const order = await Order.findByPk(realOrderId, {
            include: [{
                model: OrderItem,
                as: 'items',
                include: [{
                    model: Photo,
                    as: 'photo',
                    include: [{ model: Event, as: 'event' }]
                }]
            }],
            transaction: t
        });

        if (!order) {
            await t.rollback();
            return res.status(404).json({ message: 'Order not found' });
        }

        let newStatus = order.status;

        // Map DOKU transaction status to order status
        const upperStatus = transactionStatus.toUpperCase();
        if (upperStatus === 'SUCCESS' || upperStatus === 'PAID' || upperStatus === 'SETTLED') {
            newStatus = 'success';

            // Add to admin balance for each photo
            for (const item of order.items) {
                if (item.photo?.event?.created_by) {
                    await User.increment('balance', {
                        by: parseFloat(item.price),
                        where: { id: item.photo.event.created_by },
                        transaction: t
                    });
                }
            }
        } else if (upperStatus === 'FAILED' || upperStatus === 'DENIED' || upperStatus === 'VOIDED' || upperStatus === 'EXPIRED') {
            newStatus = 'failed';
        } else if (upperStatus === 'PENDING' || upperStatus === 'PROCESS') {
            newStatus = 'pending';
        }

        order.status = newStatus;
        await order.save({ transaction: t });
        await t.commit();

        // DOKU expects HTTP 200 OK response
        res.json({ message: 'OK' });
    } catch (error) {
        await t.rollback();
        console.error('Notification error:', error);
        res.status(500).json({ message: 'Failed to process notification' });
    }
});

module.exports = router;
