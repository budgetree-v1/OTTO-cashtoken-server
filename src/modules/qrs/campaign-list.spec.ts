import { QrsService } from './qrs.service';

/** Runs only the stages that decide how many campaigns come back. */
const run = (rows: any[], pipeline: any[]): any[] =>
  pipeline.reduce((docs: any[], stage) => {
    if (stage.$match) {
      return docs.filter((doc) =>
        Object.entries(stage.$match).every(([key, value]) => doc[key] === value),
      );
    }
    if (stage.$skip !== undefined) return docs.slice(stage.$skip);
    if (stage.$limit !== undefined) return docs.slice(0, stage.$limit);
    if (stage.$count) return [{ [stage.$count]: docs.length }];
    if (stage.$group) return [{ count: docs.length }];
    if (stage.$facet) {
      return [
        Object.fromEntries(
          Object.entries<any[]>(stage.$facet).map(([key, stages]) => [
            key,
            run(docs, stages),
          ]),
        ),
      ];
    }
    return docs; // $project, $sort and $addFields keep every row
  }, rows);

const campaigns = Array.from({ length: 80 }, (_, i) => ({
  orderId: `C${i}`,
  isActive: i < 75,
}));
const service: QrsService = Object.assign(Object.create(QrsService.prototype), {
  orderModel: {
    aggregate: async (pipeline: any[]) => run(campaigns, pipeline),
    countDocuments: async () => campaigns.length,
  },
});
const query = { page: 1, limit: 10, sortBy: 'createdAt', sortDir: 'desc' };

describe('80 campaigns, ten per page', () => {
  it('counts all of them, like the Dashboard', async () => {
    const [list] = await service.getOrdersBySuperAdmin(query as any);
    expect(list.data).toHaveLength(10);
    expect(list.summary[0].count).toBe(80);
    expect(list.metadata[0].total).toBe(await service.getOrdersCount());
  });

  it('exports every match, whatever the page', async () => {
    expect(await service.exportOrders(query as any)).toHaveLength(80);
    expect(
      await service.exportOrders({ ...query, page: 3, status: 'active' } as any),
    ).toHaveLength(75);
  });
});
