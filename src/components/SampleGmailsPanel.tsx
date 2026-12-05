import { Shuffle, Trash2 } from 'lucide-react';
import { CurrencyCode, formatMoney } from '../models/DeliveryTask';
import { PartnerSampleRecord } from '../services/deliveryService';

interface SampleGmailsPanelProps {
  samples: PartnerSampleRecord[];
  currency: CurrencyCode;
  isSignedIn: boolean;
  isBusy: boolean;
  onGenerateAndStore: () => Promise<void>;
  onDeleteSample: (sampleId: string) => Promise<void>;
}

export function SampleGmailsPanel({
  samples,
  currency,
  isSignedIn,
  isBusy,
  onGenerateAndStore,
  onDeleteSample,
}: SampleGmailsPanelProps) {
  return (
    <section
      id="sample-partners"
      aria-labelledby="sample-partners-heading"
      className="bg-white border border-slate-200 border-t-[3px] border-t-violet-600 rounded-xl overflow-hidden"
    >
      <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 id="sample-partners-heading" className="text-lg font-semibold text-slate-900">
            Sample Gmail Partner Records
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {isSignedIn
              ? 'Stored in Cloud Firestore with randomized ride distances and calculated INR earnings'
              : 'Generate randomized Gmail partner records and sign in to store them in Cloud Firestore'}
          </p>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => void onGenerateAndStore()}
          className="h-9 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Shuffle className="w-3.5 h-3.5" />
          {isBusy
            ? 'Storing in Cloud...'
            : isSignedIn
              ? 'Store 5 Sample Gmails in Cloud'
              : 'Generate 5 Sample Gmails'}
        </button>
      </div>

      {samples.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm font-medium text-slate-900">
            No sample Gmail partner records stored yet
          </p>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            Click the button above to create 5 sample partner Gmail accounts with randomized ride
            distances and earnings saved to your Firebase database.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th scope="col" className="py-3 pl-6 pr-3 whitespace-nowrap">Partner Gmail</th>
                <th scope="col" className="py-3 px-3 text-right whitespace-nowrap">Completed Rides</th>
                <th scope="col" className="py-3 px-3 text-right whitespace-nowrap">Ride Distance</th>
                <th scope="col" className="py-3 px-3 text-right whitespace-nowrap">Total Earnings</th>
                <th scope="col" className="py-3 px-3 whitespace-nowrap">Shift Date</th>
                <th scope="col" className="py-3 pl-3 pr-6 text-right whitespace-nowrap">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {samples.map((sample) => (
                <tr key={sample.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 pl-6 pr-3 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                    {sample.partnerEmail}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {sample.completedRides}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-blue-700 font-medium whitespace-nowrap">
                    {sample.totalDistanceKm.toFixed(1)} km
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold whitespace-nowrap">
                    {formatMoney(sample.totalEarnings, currency)}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {sample.shiftDate}
                  </td>
                  <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onDeleteSample(sample.id)}
                      aria-label={`Delete ${sample.partnerEmail}`}
                      className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
