# Statistics API Documentation

## Overview
This document describes the comprehensive statistics and analytics APIs available for the frontend dashboard.

## Base URL
All endpoints are prefixed with `/statics`

## Authentication
All endpoints require JWT authentication via the `AuthanticationGuard`.

## Available Endpoints

### 1. Basic Reports
**GET** `/statics/reports`

Returns basic count data for dashboard overview.

**Response:**
```json
{
  "message": "Reports data retrieved successfully",
  "data": {
    "transactions": 150,
    "users": 45,
    "orders": 23
  }
}
```

### 2. Dashboard Analytics
**GET** `/statics/dashboard`

Returns comprehensive dashboard analytics including overview metrics and recent activity.

**Response:**
```json
{
  "message": "Dashboard analytics retrieved successfully",
  "data": {
    "overview": {
      "totalTransactions": 150,
      "totalUsers": 45,
      "totalOrders": 23,
      "totalQRCodes": 500,
      "totalRevenue": 25000,
      "activeUsers": 30
    },
    "recentActivity": {
      "recentTransactions": [...],
      "topUsers": [...]
    }
  }
}
```

### 3. Revenue Analytics
**GET** `/statics/revenue?startDate=2024-01-01&endDate=2024-12-31`

Returns detailed revenue analytics with optional date filtering.

**Query Parameters:**
- `startDate` (optional): Start date in YYYY-MM-DD format
- `endDate` (optional): End date in YYYY-MM-DD format

**Response:**
```json
{
  "message": "Revenue analytics retrieved successfully",
  "data": {
    "totalRevenue": 25000,
    "revenueByMonth": [
      {
        "_id": { "year": 2024, "month": 1 },
        "revenue": 5000,
        "count": 25
      }
    ],
    "revenueByStatus": [
      {
        "_id": "SUCCESS",
        "revenue": 20000,
        "count": 100
      }
    ],
    "averageTransactionValue": 250
  }
}
```

### 4. User Analytics
**GET** `/statics/users?startDate=2024-01-01&endDate=2024-12-31`

Returns user growth and engagement analytics.

**Query Parameters:**
- `startDate` (optional): Start date in YYYY-MM-DD format
- `endDate` (optional): End date in YYYY-MM-DD format

**Response:**
```json
{
  "message": "User analytics retrieved successfully",
  "data": {
    "totalUsers": 45,
    "newUsers": 10,
    "activeUsers": 30,
    "userGrowthByMonth": [
      {
        "_id": { "year": 2024, "month": 1 },
        "count": 5
      }
    ],
    "userEngagement": {
      "averageTransactionsPerUser": 3.3,
      "mostActiveUsers": []
    }
  }
}
```

### 5. Transaction Analytics
**GET** `/statics/transactions?startDate=2024-01-01&endDate=2024-12-31`

Returns transaction metrics and analytics.

**Query Parameters:**
- `startDate` (optional): Start date in YYYY-MM-DD format
- `endDate` (optional): End date in YYYY-MM-DD format

**Response:**
```json
{
  "message": "Transaction analytics retrieved successfully",
  "data": {
    "totalTransactions": 150,
    "successfulTransactions": 120,
    "failedTransactions": 20,
    "pendingTransactions": 10,
    "transactionVolume": 25000,
    "transactionsByMonth": [
      {
        "_id": { "year": 2024, "month": 1 },
        "count": 25,
        "volume": 5000
      }
    ],
    "averageTransactionValue": 250
  }
}
```

### 6. QR Code Analytics
**GET** `/statics/qr-codes?startDate=2024-01-01&endDate=2024-12-31`

Returns QR code usage and performance analytics.

**Query Parameters:**
- `startDate` (optional): Start date in YYYY-MM-DD format
- `endDate` (optional): End date in YYYY-MM-DD format

**Response:**
```json
{
  "message": "QR code analytics retrieved successfully",
  "data": {
    "totalQRCodes": 500,
    "activeQRCodes": 450,
    "usedQRCodes": 200,
    "qrUsageRate": 40.0,
    "qrGenerationByMonth": [
      {
        "_id": { "year": 2024, "month": 1 },
        "count": 50
      }
    ],
    "topQRGenerators": [
      {
        "user": { "fullName": "John Doe", "email": "john@example.com" },
        "totalQRCodes": 25
      }
    ]
  }
}
```

## Error Handling

All endpoints return appropriate HTTP status codes and error messages:

```json
{
  "message": "Error description",
  "statusCode": 400
}
```

## Usage Examples

### Frontend Dashboard Implementation

```javascript
// Get dashboard overview
const dashboardData = await fetch('/statics/dashboard', {
  headers: { 'Authorization': `Bearer ${token}` }
});

// Get revenue analytics for current year
const revenueData = await fetch('/statics/revenue?startDate=2024-01-01&endDate=2024-12-31', {
  headers: { 'Authorization': `Bearer ${token}` }
});

// Get user analytics for last 30 days
const thirtyDaysAgo = new Date();
thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
const userData = await fetch(`/statics/users?startDate=${thirtyDaysAgo.toISOString().split('T')[0]}`, {
  headers: { 'Authorization': `Bearer ${token}` }
});
```

## Notes

1. All date parameters should be in YYYY-MM-DD format
2. Date filtering is optional - if not provided, all data is returned
3. All monetary values are in the base currency unit
4. Percentages are returned as decimal values (e.g., 40.0 for 40%)
5. The APIs are optimized for performance with parallel data fetching
6. All endpoints include proper error handling and validation
