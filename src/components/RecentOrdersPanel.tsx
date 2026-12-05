import { useMemo, useState } from 'react';
import { Package, Plus, Shuffle, Utensils } from 'lucide-react';
import { DeliveryStatus, formatMoney, PayRateConfig } from '../models/DeliveryTask';

export type OrderCategory = 'food' | 'parcel';

export interface RecentOrderItem {
  id: string;
  orderCode: string;
  category: OrderCategory;
  title: string;
  itemSummary: string;
  dropZone: string;
  distanceKm: number;
  extraCost: number;
  timeAgo: string;
}

interface RecentOrdersPanelProps {
  payRate: PayRateConfig;
  isSubmitting: boolean;
  onLogOrderToLedger: (input: {
    taskId: string;
    distance: number;
    extraCost: number;
    status: DeliveryStatus;
    notes: string;
  }) => Promise<void>;
}

const FOOD_TEMPLATES: Array<{ title: string; itemSummary: string; dropZone: string }> = [
  {
    title: 'Meghana Foods',
    itemSummary: 'Hyderabadi Chicken Biryani & Raita',
    dropZone: 'Koramangala 4th Block',
  },
  {
    title: 'Truffles Ice & Spice',
    itemSummary: 'All-American Cheese Burger Combo',
    dropZone: 'Indiranagar 100ft Rd',
  },
  {
    title: 'A2B Veg Express',
    itemSummary: 'Ghee Roast Masala Dosa & Filter Coffee',
    dropZone: 'Jayanagar 3rd Block',
  },
  {
    title: 'Biryani Blues',
    itemSummary: 'Paneer Subz Biryani Family Pack',
    dropZone: 'HSR Layout Sector 1',
  },
  {
    title: 'Third Wave Coffee',
    itemSummary: 'Iced Pour Over & Butter Croissant Box',
    dropZone: 'Domlur Layout',
  },
  {
    title: 'Empire Restaurant',
    itemSummary: 'Ghee Rice, Kebab & Parotta Meal',
    dropZone: 'Church Street',
  },
  {
    title: 'Udupi Upahar',
    itemSummary: 'South Indian Mini Tiffin & Vada',
    dropZone: 'Whitefield Main Rd',
  },
  {
    title: 'Corner House',
    itemSummary: 'Hot Chocolate Fudge & Sundae Pack',
    dropZone: 'Malleswaram 8th Cross',
  },
];

const PARCEL_TEMPLATES: Array<{ title: string; itemSummary: string; dropZone: string }> = [
  {
    title: 'MedPlus Pharmacy',
    itemSummary: 'Sealed Prescription Care Box',
    dropZone: 'BTM 2nd Stage',
  },
  {
    title: 'BlueDart Express Hub',
    itemSummary: 'Priority Legal Document Envelope',
    dropZone: 'MG Road',
  },
  {
    title: 'Croma Tech Pickup',
    itemSummary: 'USB-C Adapter & Earbuds Parcel',
    dropZone: 'Bellandur Gate',
  },
  {
    title: 'Decathlon Sports',
    itemSummary: 'Running Shoes & Gym Bag Parcel',
    dropZone: 'Sarjapur Outer Ring',
  },
  {
    title: 'FreshBasket Pantry',
    itemSummary: 'Fragile Glassware Kitchen Pack',
    dropZone: 'JP Nagar 6th Phase',
  },
  {
    title: 'Lenskart Studio',
    itemSummary: 'Eyewear Protective Hardcase Box',
    dropZone: 'Marathahalli Bridge',
  },
  {
    title: 'BookMyPrint Center',
    itemSummary: 'Bound Blueprint & Portfolio Tube',
    dropZone: 'Ulsoor Lake Rd',
  },
  {
    title: 'Urban Pet Care',
    itemSummary: 'Pet Nutrition & Accessories Parcel',
    dropZone: 'Yelahanka New Town',
  },
];

const TIME_LABELS = ['6 mins ago', '14 mins ago', '22 mins ago', '35 mins ago', '48 mins ago', '1 hr ago'];

function pickRandomOrders(count = 6): RecentOrderItem[] {
  const shuffledFood = [...FOOD_TEMPLATES].sort(() => Math.random() - 0.5).slice(0, 3);
  const shuffledParcel = [...PARCEL_TEMPLATES].sort(() => Math.random() - 0.5).slice(0, 3);

  const combined: Array<{ category: OrderCategory; title: string; itemSummary: string; dropZone: string }> = [
    ...shuffledFood.map((f) => ({ category: 'food' as const, ...f })),
    ...shuffledParcel.map((p) => ({ category: 'parcel' as const, ...p })),
  ].sort(() => Math.random() - 0.5);

  return combined.slice(0, count).map((entry, idx) => {
    const codePrefix = entry.category === 'food' ? 'FD' : 'PR';
    const randomDigits = Math.floor(210 + Math.random() * 780);
    const distanceKm = Number((Math.random() * 8.5 + 1.8).toFixed(1));
    const extraCost = Math.random() > 0.6 ? Math.floor(Math.random() * 3 + 1) * 10 : 0;

    return {
      id: `recent_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      orderCode: `${codePrefix}-${randomDigits}`,
      category: entry.category,
      title: entry.title,
      itemSummary: entry.itemSummary,
      dropZone: entry.dropZone,
      distanceKm,
      extraCost,
      timeAgo: TIME_LABELS[idx % TIME_LABELS.length],
    };
  });
}

export function RecentOrdersPanel({
  payRate,
  isSubmitting,
  onLogOrderToLedger,
}: RecentOrdersPanelProps) {
  const [orders, setOrders] = useState<RecentOrderItem[]>(() => pickRandomOrders(6));
  const [categoryFilter, setCategoryFilter] = useState<'all' | OrderCategory>('all');
  const [loggedIds, setLoggedIds] = useState<Record<string, boolean>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    if (categoryFilter === 'all') return orders;
    return orders.filter((item) => item.category === categoryFilter);
  }, [orders, categoryFilter]);

  const calculateOrderPayout = (order: RecentOrderItem): number => {
    const extraKm = Math.max(0, order.distanceKm - payRate.baseDistanceKm);
    return Number((payRate.basePay + extraKm * payRate.perKmRate + order.extraCost).toFixed(2));
  };

  const handleShuffle = () => {
    setOrders(pickRandomOrders(6));
    setLoggedIds({});
  };

  const handleLogOrder = async (order: RecentOrderItem) => {
    setBusyOrderId(order.id);
    try {
      const categoryLabel = order.category === 'food' ? 'Food' : 'Parcel';
      await onLogOrderToLedger({
        taskId: order.orderCode,
        distance: order.distanceKm,
        extraCost: order.extraCost,
        status: 'completed',
        notes: `${categoryLabel} · ${order.title} -> ${order.dropZone}`.slice(0, 120),
      });
      setLoggedIds((prev) => ({ ...prev, [order.id]: true }));
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <section
      id="recent-orders"
      aria-labelledby="recent-orders-heading"
      className="bg-white border border-slate-200 border-t-[3px] border-t-emerald-600 rounded-xl overflow-hidden"
    >
      <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 id="recent-orders-heading" className="text-lg font-semibold text-slate-900">
            Recent Orders (Food &amp; Parcel)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Randomized nearby food and parcel dispatches with live payout calculation in{' '}
            {payRate.currency}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="Filter recent orders by category"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {(['all', 'food', 'parcel'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={categoryFilter === tab}
                onClick={() => setCategoryFilter(tab)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  categoryFilter === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'all' ? 'All' : tab === 'food' ? 'Food' : 'Parcel'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleShuffle}
            className="h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5" />
            New Random Orders
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th scope="col" className="py-3 pl-6 pr-3 whitespace-nowrap">
                Order
              </th>
              <th scope="col" className="py-3 px-3 whitespace-nowrap">
                Type
              </th>
              <th scope="col" className="py-3 px-3 whitespace-nowrap">
                Merchant &amp; Item
              </th>
              <th scope="col" className="py-3 px-3 text-right whitespace-nowrap">
                Distance
              </th>
              <th scope="col" className="py-3 px-3 text-right whitespace-nowrap">
                Est. Payout
              </th>
              <th scope="col" className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                Store
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filteredOrders.map((order) => {
              const estPayout = calculateOrderPayout(order);
              const isLogged = Boolean(loggedIds[order.id]);
              const isRowBusy = busyOrderId === order.id;

              return (
                <tr key={order.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 pl-6 pr-3 whitespace-nowrap">
                    <div className="font-mono text-xs font-semibold text-slate-900">
                      {order.orderCode}
                    </div>
                    <div className="text-[11px] text-slate-400">{order.timeAgo}</div>
                  </td>

                  <td className="py-3.5 px-3 whitespace-nowrap">
                    {order.category === 'food' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-700">
                        <Utensils className="w-3.5 h-3.5" />
                        Food
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                        <Package className="w-3.5 h-3.5" />
                        Parcel
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-3 min-w-[210px]">
                    <div className="text-xs font-semibold text-slate-900">{order.title}</div>
                    <div className="text-xs text-slate-500">
                      {order.itemSummary} · {order.dropZone}
                    </div>
                  </td>

                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-blue-700 font-medium whitespace-nowrap">
                    {order.distanceKm.toFixed(1)} km
                  </td>

                  <td className="py-3.5 px-3 text-right whitespace-nowrap">
                    <div className="font-mono tabular-nums font-semibold text-emerald-700">
                      {formatMoney(estPayout, payRate.currency)}
                    </div>
                    {order.extraCost > 0 && (
                      <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                        +{formatMoney(order.extraCost, payRate.currency)} extra
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={isLogged || isSubmitting || isRowBusy}
                      onClick={() => void handleLogOrder(order)}
                      className={`h-8 px-3 inline-flex items-center gap-1 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                        isLogged
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 cursor-default'
                          : 'bg-white text-slate-900 border-slate-300 hover:bg-slate-50 cursor-pointer disabled:opacity-50'
                      }`}
                    >
                      {isLogged ? (
                        'Added'
                      ) : isRowBusy ? (
                        'Saving...'
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Log Order
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
