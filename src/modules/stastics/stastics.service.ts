import { Injectable } from "@nestjs/common";
import { TransactionService } from "../transaction/transaction.service";
import { UserService } from "../user/user.service";
import { QrsService } from "../qrs/qrs.service";
import { ChargeService } from "../charge/charge.service";
import { CustomerService } from "../customer/customer.service";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { TRANSACTION_MODEL, TransactionDocument } from "../transaction/entity/transaction.entity";
import { FAILED_STATUSES, PAID_STATUSES } from "../transaction/enum/transaction.enum";
import { USER_MODEL, UserDocument } from "../user/entitiy/user.entity";
import { ORDER_MODEL, OrderDocument } from "../qrs/entity/order.entity";
import { QR_MODEL, QRDocument } from "../qrs/entity/qr.entity";
import { FINANCE_MODEL, FinanceDocument } from "../qrs/entity/finance.entity";
import { CHARGE_MODEL, ChargeDocument } from "../charge/entity/charge.entity";
import {
  aggregateScansByRegion,
  FOCUS_CITIES,
  INDIA,
  summarizeCities,
  UNKNOWN_LOCATION,
} from "./constants/indian-city-boundaries";

@Injectable()
export class StaticsService {
  constructor(
    private readonly transactionService: TransactionService,
    private readonly userService: UserService,
    private readonly qrService: QrsService,
    private readonly chargeService: ChargeService,
    private readonly customerService: CustomerService,
    @InjectModel(TRANSACTION_MODEL) private transactionModel: Model<TransactionDocument>,
    @InjectModel(USER_MODEL) private userModel: Model<UserDocument>,
    @InjectModel(ORDER_MODEL) private orderModel: Model<OrderDocument>,
    @InjectModel(QR_MODEL) private qrModel: Model<QRDocument>,
    @InjectModel(FINANCE_MODEL) private financeModel: Model<FinanceDocument>,
    @InjectModel(CHARGE_MODEL) private chargeModel: Model<ChargeDocument>,
  ) {}
  
  async getReportsData() {
    const transactionBreakdown =
      await this.transactionService.getTransactionBreakdown();
    const customers = await this.customerService.countCustomers();
    const users = await this.userService.getUserCount();
    const orders = await this.qrService.getOrdersCount();
    return {
      transactions: transactionBreakdown.total,
      transactionBreakdown,
      customers,
      users,
      orders,
    };
  }

  async getDashboardAnalytics() {
    const [
      totalTransactions,
      totalUsers,
      totalOrders,
      totalQRCodes,
      totalRevenue,
      activeUsers,
      recentTransactions,
      topUsers
    ] = await Promise.all([
      this.transactionModel.countDocuments(),
      this.userModel.countDocuments(),
      this.orderModel.countDocuments(),
      this.qrModel.countDocuments(),
      this.getTotalRevenue(),
      this.getActiveUsersCount(),
      this.getRecentTransactions(),
      this.getTopUsers()
    ]);

    return {
      overview: {
        totalTransactions,
        totalUsers,
        totalOrders,
        totalQRCodes,
        totalRevenue,
        activeUsers
      },
      recentActivity: {
        recentTransactions,
        topUsers
      }
    };
  }

  async getRevenueAnalytics(startDate?: string, endDate?: string) {
    const dateFilter = this.buildDateFilter(startDate, endDate);
    
    const [
      totalRevenue,
      revenueByMonth,
      revenueByStatus,
      averageTransactionValue
    ] = await Promise.all([
      this.getTotalRevenue(dateFilter),
      this.getRevenueByMonth(dateFilter),
      this.getRevenueByStatus(dateFilter),
      this.getAverageTransactionValue(dateFilter)
    ]);

    return {
      totalRevenue,
      revenueByMonth,
      revenueByStatus,
      averageTransactionValue
    };
  }

  async getUserAnalytics(startDate?: string, endDate?: string) {
    const dateFilter = this.buildDateFilter(startDate, endDate);
    
    const [
      totalUsers,
      newUsers,
      activeUsers,
      userGrowthByMonth,
      userEngagement
    ] = await Promise.all([
      this.userModel.countDocuments(),
      this.getNewUsersCount(dateFilter),
      this.getActiveUsersCount(dateFilter),
      this.getUserGrowthByMonth(dateFilter),
      this.getUserEngagement(dateFilter)
    ]);

    return {
      totalUsers,
      newUsers,
      activeUsers,
      userGrowthByMonth,
      userEngagement
    };
  }

  async getTransactionAnalytics(startDate?: string, endDate?: string) {
    const dateFilter = this.buildDateFilter(startDate, endDate);
    
    const [
      totalTransactions,
      successfulTransactions,
      failedTransactions,
      pendingTransactions,
      transactionVolume,
      transactionsByMonth,
      averageTransactionValue
    ] = await Promise.all([
      this.transactionModel.countDocuments(dateFilter),
      this.getSuccessfulTransactionsCount(dateFilter),
      this.getFailedTransactionsCount(dateFilter),
      this.getPendingTransactionsCount(dateFilter),
      this.getTransactionVolume(dateFilter),
      this.getTransactionsByMonth(dateFilter),
      this.getAverageTransactionValue(dateFilter)
    ]);

    return {
      totalTransactions,
      successfulTransactions,
      failedTransactions,
      pendingTransactions,
      transactionVolume,
      transactionsByMonth,
      averageTransactionValue
    };
  }

  /**
   * Every scan event, like the transaction and customer totals next to it.
   * Shared by the city and region figures so all cover the same records.
   */
  private async getScanWindow() {
    const [locationClusters, windowStart] = await Promise.all([
      this.getTransactionLocationClusters(),
      this.getEarliestTransactionDate(),
    ]);
    return {
      windowStart,
      windowEnd: new Date(),
      period: "All time",
      locationClusters,
    };
  }

  /**
   * Get scan counts grouped by city based on stored transaction latitude/longitude.
   */
  async getScanLocationStats() {
    const { windowStart, windowEnd, period, locationClusters } =
      await this.getScanWindow();
    const { allCities, cities, totalScans, ...summary } =
      summarizeCities(locationClusters);

    const [attempts, qrIds] = await Promise.all([
      this.transactionModel.countDocuments(),
      this.transactionModel.distinct("qrID"),
    ]);

    return {
      windowStart,
      windowEnd,
      period,
      allCities,
      cities,
      topCities: cities.slice(0, 6),
      otherCities: cities.slice(6),
      focusCities: FOCUS_CITIES.map((city) => ({
        city,
        scans: cities.find((row) => row.city === city)?.scans || 0,
      })),
      totalScans,
      ...summary,
      // Distinct GPS spots (~110 m apart), NOT cities: use totalCities for that
      totalUniqueLocations: locationClusters.length,
      // How scans relate to transactions and QR codes in the same period
      transactionsInPeriod: attempts,
      unlocatedTransactions: Math.max(attempts - totalScans, 0),
      distinctQRsInPeriod: qrIds.length,
    };
  }

  /**
   * Get scan mix distribution by region type (Metro, Tier 1, Tier 2/3)
   * Returns percentage share of scans by region type, all time.
   */
  async getScanMixByRegion() {
    const { windowStart, windowEnd, period, locationClusters } =
      await this.getScanWindow();

    const regionCounts = aggregateScansByRegion(locationClusters);
    const totalScans = locationClusters.reduce(
      (sum, cluster) => sum + (cluster.scans || 0),
      0,
    );

    const regionData = {
      Metro: { scans: regionCounts.get("Metro") || 0, percentage: 0 },
      "Tier 1": { scans: regionCounts.get("Tier 1") || 0, percentage: 0 },
      "Tier 2/3": { scans: regionCounts.get("Tier 2/3") || 0, percentage: 0 },
    };

    Object.keys(regionData).forEach((regionType) => {
      regionData[regionType].percentage =
        totalScans > 0
          ? Math.round((regionData[regionType].scans / totalScans) * 100 * 100) / 100
          : 0;
    });

    const distribution = [
      {
        regionType: "Metro",
        scans: regionData.Metro.scans,
        percentage: regionData.Metro.percentage,
        share: `${regionData.Metro.percentage}%`,
      },
      {
        regionType: "Tier 1",
        scans: regionData["Tier 1"].scans,
        percentage: regionData["Tier 1"].percentage,
        share: `${regionData["Tier 1"].percentage}%`,
      },
      {
        regionType: "Tier 2/3",
        scans: regionData["Tier 2/3"].scans,
        percentage: regionData["Tier 2/3"].percentage,
        share: `${regionData["Tier 2/3"].percentage}%`,
      },
    ];
    // Belongs to no region, so it is listed apart and the shares still add up
    const unknown = regionCounts.get(UNKNOWN_LOCATION) || 0;
    if (unknown > 0) {
      const percentage = Math.round((unknown / totalScans) * 10000) / 100;
      distribution.push({
        regionType: UNKNOWN_LOCATION,
        scans: unknown,
        percentage,
        share: `${percentage}%`,
      });
    }

    return {
      windowStart,
      windowEnd,
      period,
      totalScans,
      distribution,
      summary: {
        metro: {
          scans: regionData.Metro.scans,
          percentage: regionData.Metro.percentage,
        },
        tier1: {
          scans: regionData["Tier 1"].scans,
          percentage: regionData["Tier 1"].percentage,
        },
        tier2_3: {
          scans: regionData["Tier 2/3"].scans,
          percentage: regionData["Tier 2/3"].percentage,
        },
      },
    };
  }

  async getQRAnalytics(startDate?: string, endDate?: string) {
    const dateFilter = this.buildDateFilter(startDate, endDate);
    
    const [
      totalQRCodes,
      activeQRCodes,
      usedQRCodes,
      qrUsageRate,
      qrGenerationByMonth,
      topQRGenerators
    ] = await Promise.all([
      this.qrModel.countDocuments(dateFilter),
      this.getActiveQRCodesCount(dateFilter),
      this.getUsedQRCodesCount(dateFilter),
      this.getQRUsageRate(dateFilter),
      this.getQRGenerationByMonth(dateFilter),
      this.getTopQRGenerators(dateFilter)
    ]);

    return {
      totalQRCodes,
      activeQRCodes,
      usedQRCodes,
      qrUsageRate,
      qrGenerationByMonth,
      topQRGenerators
    };
  }

  // Helper methods
  private async getEarliestTransactionDate(): Promise<Date> {
    const [earliest] = await this.transactionModel.aggregate([
      {
        $match: {
          lattitude: { $exists: true, $nin: [null, "", "0", "0.0"] },
          longitude: { $exists: true, $nin: [null, "", "0", "0.0"] },
        },
      },
      { $sort: { createdAt: 1 } },
      { $limit: 1 },
      { $project: { createdAt: 1 } },
    ]);

    return earliest?.createdAt ? new Date(earliest.createdAt) : new Date(0);
  }

  private async getTransactionLocationClusters() {
    const matchStage: Record<string, unknown> = {
      lattitude: { $exists: true, $nin: [null, "", "0", "0.0"] },
      longitude: { $exists: true, $nin: [null, "", "0", "0.0"] },
    };

    const pipeline = [
      { $match: matchStage },
      {
        $addFields: {
          // Coordinates are stored as text: skip a malformed one, don't fail
          latNum: {
            $convert: { input: "$lattitude", to: "double", onError: null, onNull: null },
          },
          lonNum: {
            $convert: { input: "$longitude", to: "double", onError: null, onNull: null },
          },
        },
      },
      {
        $match: {
          latNum: { $gte: INDIA.minLat, $lte: INDIA.maxLat },
          lonNum: { $gte: INDIA.minLon, $lte: INDIA.maxLon },
        },
      },
      {
        $group: {
          _id: {
            lat: { $round: ["$latNum", 3] },
            lon: { $round: ["$lonNum", 3] },
          },
          scans: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          lat: "$_id.lat",
          lon: "$_id.lon",
          scans: 1,
        },
      },
    ];

    return this.transactionModel.aggregate(pipeline);
  }

  private buildDateFilter(startDate?: string, endDate?: string) {
    const filter: any = {};
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) {
        filter.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        filter.createdAt.$lte = new Date(endDate);
      }
    }
    return filter;
  }

  private async getTotalRevenue(dateFilter?: any) {
    const pipeline = [
      { $match: dateFilter || {} },
      { $group: { _id: null, total: { $sum: "$amount" } } }
    ];
    const result = await this.transactionModel.aggregate(pipeline);
    return result[0]?.total || 0;
  }

  private async getActiveUsersCount(dateFilter?: any) {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    return this.userModel.countDocuments({
      ...dateFilter,
      createdAt: { $gte: thirtyDaysAgo }
    });
  }

  private async getRecentTransactions() {
    return this.transactionModel
      .find()
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('user', 'fullName email')
      .select('amount name email createdAt payoutStatus');
  }

  private async getTopUsers() {
    const pipeline = [
      {
        $group: {
          _id: "$user",
          totalTransactions: { $sum: 1 },
          totalAmount: { $sum: "$amount" }
        }
      },
      { $sort: { totalAmount: -1 as const } },
      { $limit: 10 },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user"
        }
      },
      { $unwind: "$user" },
      {
        $project: {
          user: { fullName: 1, email: 1 },
          totalTransactions: 1,
          totalAmount: 1
        }
      }
    ];
    return this.transactionModel.aggregate(pipeline);
  }

  private async getRevenueByMonth(dateFilter?: any) {
    const pipeline = [
      { $match: dateFilter || {} },
      {
        $group: {
          _id: {
            year: { $year: "$createdAt" },
            month: { $month: "$createdAt" }
          },
          revenue: { $sum: "$amount" },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id.year": 1 as const, "_id.month": 1 as const } }
    ];
    return this.transactionModel.aggregate(pipeline);
  }

  private async getRevenueByStatus(dateFilter?: any) {
    const pipeline = [
      { $match: dateFilter || {} },
      {
        $group: {
          _id: "$payoutStatus",
          revenue: { $sum: "$amount" },
          count: { $sum: 1 }
        }
      }
    ];
    return this.transactionModel.aggregate(pipeline);
  }

  private async getAverageTransactionValue(dateFilter?: any) {
    const pipeline = [
      { $match: dateFilter || {} },
      { $group: { _id: null, average: { $avg: "$amount" } } }
    ];
    const result = await this.transactionModel.aggregate(pipeline);
    return result[0]?.average || 0;
  }

  private async getNewUsersCount(dateFilter?: any) {
    return this.userModel.countDocuments(dateFilter);
  }

  private async getUserGrowthByMonth(dateFilter?: any) {
    const pipeline = [
      { $match: dateFilter || {} },
      {
        $group: {
          _id: {
            year: { $year: "$createdAt" },
            month: { $month: "$createdAt" }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id.year": 1 as const, "_id.month": 1 as const } }
    ];
    return this.userModel.aggregate(pipeline);
  }

  private async getUserEngagement(dateFilter?: any) {
    // This would need to be implemented based on your business logic
    // For now, returning basic metrics
    return {
      averageTransactionsPerUser: 0,
      mostActiveUsers: []
    };
  }

  private async getSuccessfulTransactionsCount(dateFilter?: any) {
    return this.transactionModel.countDocuments({
      ...dateFilter,
      payoutStatus: { $in: PAID_STATUSES }
    });
  }

  private async getFailedTransactionsCount(dateFilter?: any) {
    return this.transactionModel.countDocuments({
      ...dateFilter,
      payoutStatus: { $in: FAILED_STATUSES }
    });
  }

  private async getPendingTransactionsCount(dateFilter?: any) {
    return this.transactionModel.countDocuments({
      ...dateFilter,
      payoutStatus: "PENDING"
    });
  }

  private async getTransactionVolume(dateFilter?: any) {
    const pipeline = [
      { $match: dateFilter || {} },
      { $group: { _id: null, total: { $sum: "$amount" } } }
    ];
    const result = await this.transactionModel.aggregate(pipeline);
    return result[0]?.total || 0;
  }

  private async getTransactionsByMonth(dateFilter?: any) {
    const pipeline = [
      { $match: dateFilter || {} },
      {
        $group: {
          _id: {
            year: { $year: "$createdAt" },
            month: { $month: "$createdAt" }
          },
          count: { $sum: 1 },
          volume: { $sum: "$amount" }
        }
      },
      { $sort: { "_id.year": 1 as const, "_id.month": 1 as const } }
    ];
    return this.transactionModel.aggregate(pipeline);
  }

  private async getActiveQRCodesCount(dateFilter?: any) {
    const activeOrders = await this.orderModel.distinct("_id", {
      isActive: { $ne: false },
    });
    return this.qrModel.countDocuments({
      ...dateFilter,
      isActive: { $ne: false },
      order: { $in: activeOrders },
    });
  }

  private async getUsedQRCodesCount(dateFilter?: any) {
    return this.qrModel.countDocuments({
      ...dateFilter,
      isUsed: true
    });
  }

  private async getQRUsageRate(dateFilter?: any) {
    const total = await this.qrModel.countDocuments(dateFilter);
    const used = await this.qrModel.countDocuments({
      ...dateFilter,
      isUsed: true
    });
    return total > 0 ? (used / total) * 100 : 0;
  }

  private async getQRGenerationByMonth(dateFilter?: any) {
    const pipeline = [
      { $match: dateFilter || {} },
      {
        $group: {
          _id: {
            year: { $year: "$createdAt" },
            month: { $month: "$createdAt" }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id.year": 1 as const, "_id.month": 1 as const } }
    ];
    return this.qrModel.aggregate(pipeline);
  }

  private async getTopQRGenerators(dateFilter?: any) {
    const pipeline = [
      { $match: dateFilter || {} },
      {
        $group: {
          _id: "$user",
          totalQRCodes: { $sum: 1 }
        }
      },
      { $sort: { totalQRCodes: -1 as const } },
      { $limit: 10 },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user"
        }
      },
      { $unwind: "$user" },
      {
        $project: {
          user: { fullName: 1, email: 1 },
          totalQRCodes: 1
        }
      }
    ];
    return this.qrModel.aggregate(pipeline);
  }

  /**
   * Get comprehensive charge statistics including total charges and future charges
   */
  async getChargeStatistics() {
    try {
      // Get current charge configuration
      const currentCharges = await this.chargeModel.findOne({ status: true });
      
      // Read from the QR records themselves. The Finance counters are adjusted
      // step by step during payouts and can drift from the real records.
      const qrStats = await this.qrService.getQRStatistics();
      const data = {
        totalQrs: qrStats.totalQRs,
        totalQrsAmount: qrStats.totalAmount,
        totalScannedQrs: qrStats.scannedQRs,
        totalScannedQrsAmount: qrStats.scannedAmount,
        totalUnScannedQrs: qrStats.unscannedQRs,
        totalUnScannedQrsAmount: qrStats.unscannedAmount,
      };
      const payouts = await this.transactionService.getTransactionBreakdown();

      // Calculate current charges (already deducted)
      const currentQRCharges = data.totalQrs * (currentCharges?.qrCharge || 1);
      const currentGSTCharges = currentQRCharges * ((currentCharges?.gst || 18) / 100);
      const currentTotalCharges = currentQRCharges + currentGSTCharges;

      // Calculate future charges (for unscanned QRs)
      const futureQRCharges = data.totalUnScannedQrs * (currentCharges?.qrCharge || 1);
      const futureGSTCharges = futureQRCharges * ((currentCharges?.gst || 18) / 100);
      const futureTotalCharges = futureQRCharges + futureGSTCharges;

      // Calculate transaction charges for scanned QRs
      const scannedTransactionCharges = data.totalScannedQrsAmount * ((currentCharges?.transactionChargeFlatIMPS || 2.5) / 100);
      
      // Calculate future transaction charges for unscanned QRs
      const futureTransactionCharges = data.totalUnScannedQrsAmount * ((currentCharges?.transactionChargeFlatIMPS || 2.5) / 100);

      // Get monthly transaction amount to determine charge type
      const monthlyTransactionAmount = await this.transactionService.getMonthlyTransactions();
      const isHighVolume = monthlyTransactionAmount?.totalAmount >= 250000;

      return {
        // Current charge configuration
        chargeConfiguration: {
          qrCharge: currentCharges?.qrCharge || 1,
          gst: currentCharges?.gst || 18,
          transactionChargeFlat: currentCharges?.transactionChargeFlatUPI || 2,
          transactionChargePercentage: currentCharges?.transactionChargePercentageUPI || 2.5,
          isHighVolumeTransaction: isHighVolume,
        },

        // Current charges (already deducted)
        currentCharges: {
          qrCharges: currentQRCharges,
          gstCharges: currentGSTCharges,
          totalQRCharges: currentTotalCharges,
          transactionCharges: scannedTransactionCharges,
          totalCurrentCharges: currentTotalCharges + scannedTransactionCharges,
        },

        // Future charges (will be deducted when all QRs are scanned)
        futureCharges: {
          qrCharges: futureQRCharges,
          gstCharges: futureGSTCharges,
          totalQRCharges: futureTotalCharges,
          transactionCharges: futureTransactionCharges,
          totalFutureCharges: futureTotalCharges + futureTransactionCharges,
        },

        // Summary data
        summary: {
          totalQrs: data.totalQrs,
          scannedQrs: data.totalScannedQrs,
          unscannedQrs: data.totalUnScannedQrs,
          scannedAmount: data.totalScannedQrsAmount,
          unscannedAmount: data.totalUnScannedQrsAmount,
          totalAmount: data.totalQrsAmount,
          // The unscanned amount in two parts
          payableAmount: qrStats.payableAmount,
          disabledAmount: qrStats.disabledAmount,
          // What customers actually received, and what is still on its way
          paidAmount: payouts.paid.amount,
          pendingAmount: payouts.pending.amount,
        },

        // Projected totals
        projectedTotals: {
          totalChargesWhenAllScanned: currentTotalCharges + futureTotalCharges + scannedTransactionCharges + futureTransactionCharges,
          remainingChargesToBeDeducted: futureTotalCharges + futureTransactionCharges,
          totalRevenue: data.totalScannedQrsAmount,
          pendingRevenue: data.totalUnScannedQrsAmount,
        },

        // Charge breakdown
        chargeBreakdown: {
          qrGenerationCharges: {
            current: currentQRCharges,
            future: futureQRCharges,
            total: currentQRCharges + futureQRCharges,
          },
          gstCharges: {
            current: currentGSTCharges,
            future: futureGSTCharges,
            total: currentGSTCharges + futureGSTCharges,
          },
          transactionCharges: {
            current: scannedTransactionCharges,
            future: futureTransactionCharges,
            total: scannedTransactionCharges + futureTransactionCharges,
          },
        },
      };
    } catch (error) {
      throw new Error(`Failed to get charge statistics: ${error.message}`);
    }
  }
}