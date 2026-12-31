import { Model } from 'mongoose';
import { OrderDocument } from './entity/order.entity';
import { QRDocument } from './entity/qr.entity';

/** Which campaign a QR code belongs to. */
export interface CampaignLink {
  serialID: string | null;
  campaignId: string | null;
  /** Campaign code, like BTPL-000080 */
  code: string | null;
  product: string | null;
}

/** Follows the QR → campaign references, which are never rewritten. */
export async function linkCampaigns(
  qrModel: Model<QRDocument>,
  orderModel: Model<OrderDocument>,
  qrIDs: string[],
): Promise<(qrID: string) => CampaignLink> {
  const [qrs, orders]: any[][] = await Promise.all([
    qrModel.aggregate([
      { $match: { qrID: { $in: [...new Set(qrIDs)] } } },
      { $project: { qrID: 1, serialID: 1, order: 1 } },
    ]),
    orderModel.aggregate([{ $project: { orderId: 1, productName: 1 } }]),
  ]);
  const orderById = new Map(orders.map((order) => [String(order._id), order]));
  const links = new Map<string, CampaignLink>(
    qrs.map((qr) => {
      const order = orderById.get(String(qr.order));
      return [
        qr.qrID,
        {
          serialID: qr.serialID ?? null,
          campaignId: order ? String(order._id) : null,
          code: order?.orderId ?? null,
          product: order?.productName ?? null,
        },
      ];
    }),
  );
  return (qrID) =>
    links.get(qrID) ?? {
      serialID: null,
      campaignId: null,
      code: null,
      product: null,
    };
}

/** Campaigns for a filter, by code. */
export function campaignOptions(links: CampaignLink[]) {
  return [
    ...new Map(
      links
        .filter((link) => link.campaignId)
        .map(({ campaignId, code, product }) => [
          campaignId,
          { id: campaignId, code, name: campaignName({ code, product }) },
        ]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));
}

export const campaignName = ({
  code,
  product,
}: Pick<CampaignLink, 'code' | 'product'>) =>
  [code, product].filter(Boolean).join(' · ') || null;
