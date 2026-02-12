const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Order = sequelize.define('Order', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    email: {
        type: DataTypes.STRING,
        allowNull: false
    },
    whatsapp: {
        type: DataTypes.STRING,
        allowNull: false
    },
    total_price: {
        type: DataTypes.INTEGER,
        allowNull: false
    },
    status: {
        type: DataTypes.STRING,
        defaultValue: 'pending'
    },
    snap_token: {
        type: DataTypes.STRING,
        allowNull: true
    },
    payment_url: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    invoice_number: {
        type: DataTypes.STRING,
        allowNull: true
    }
}, {
    tableName: 'orders'
});

module.exports = Order;
