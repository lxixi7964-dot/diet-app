/* 全部为合成记录。固定日期、标记文本和示例金额仅供回归测试。 */
const date = '2026-12-28';
const key = 'dietTrainApp.v2';

function legacy() {
  return {
    version: 1, stockModel: 3, onboarded: true, startDate: date, totalDays: 30,
    weightUnit: 'jin', targetWeight: '', thresholds: { egg: 3 }, initialStock: {}, manualDelta: {},
    stockAnchor: { egg: { date, qty: 12 }, milk: { date, qty: 4 }, bread: { date, qty: 6 } },
    checkins: {
      [date]: { meal_breakfast: true, train: 10, sup_morning: 12 },
      '2026-12-27': { meal_lunch: true }
    },
    checkinPlan: { [date]: { meal_breakfast: 'low' } },
    dayOverrides: { [date]: 'high', '2026-12-27': 'high' },
    riceChoices: { [date]: 3 },
    purchases: [
      { id: 'sample-eggs', date, itemId: 'egg', totalQty: 10, totalPrice: 8.2, unitPrice: 0.82,
        baseQty: 10, factor: 1, place: '测试地点', note: 'TEST_ONLY', createdAt: 5 },
      { id: 'sample-veg', date, itemId: 'veg', totalQty: 2, totalPrice: null, unitPrice: null,
        baseQty: 2, factor: 1, place: '', note: '', createdAt: 6 }
    ],
    journals: { [date]: 'SYNTHETIC_PRIVATE_TEXT' },
    shoppingNotes: { egg: 'SYNTHETIC_SHOP_NOTE' },
    weights: { [date]: { jin: 100, waist: 60 } },
    futureField: { retained: true }
  };
}
module.exports = { legacy, date, key };
