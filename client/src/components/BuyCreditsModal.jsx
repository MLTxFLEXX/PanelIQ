import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  CreditCard,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.getElementById('razorpay-checkout-js');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.id = 'razorpay-checkout-js';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function BuyCreditsModal({ open, user, onClose, onCreditsUpdated }) {
  const [packages, setPackages] = useState([]);
  const [config, setConfig] = useState({ configured: false, testMode: false, keyId: null });
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    setSuccess('');

    api
      .getPaymentPackages()
      .then((data) => {
        if (!active) return;
        setPackages(data.packages || []);
        setConfig({
          configured: Boolean(data.configured),
          testMode: Boolean(data.testMode),
          keyId: data.keyId || null,
        });
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load credit packages.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  async function handleCheckout(pkg) {
    setError('');
    setSuccess('');
    setProcessingId(pkg.id);

    try {
      const orderResp = await api.createPaymentOrder(pkg.id);

      if (orderResp.mode === 'local_test') {
        const verified = await api.verifyPayment({
          razorpay_order_id: orderResp.order.id,
          razorpay_payment_id: `pay_test_${Date.now()}`,
          razorpay_signature: 'local_test_mode',
        });
        onCreditsUpdated?.(verified.credits);
        setSuccess(`${verified.message} (Local Test Mode)`);
        setProcessingId('');
        return;
      }

      const sdkLoaded = await loadRazorpayScript();
      if (!sdkLoaded) {
        throw new Error('Could not load Razorpay Checkout SDK. Check your internet connection.');
      }

      const key =
        orderResp.keyId ||
        config.keyId ||
        import.meta.env.VITE_RAZORPAY_KEY_ID;

      const options = {
        key,
        amount: orderResp.order.amount,
        currency: orderResp.order.currency,
        name: 'PanelIQ',
        description: `${orderResp.order.packageName} (${orderResp.order.credits} Mock Credits)`,
        order_id: orderResp.order.id,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: { color: '#6366f1' },
        handler: async (response) => {
          try {
            const verified = await api.verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            onCreditsUpdated?.(verified.credits);
            setSuccess(verified.message);
          } catch (err) {
            setError(err.message || 'Payment verification failed. Contact support if charged.');
          } finally {
            setProcessingId('');
          }
        },
        modal: {
          ondismiss: () => setProcessingId(''),
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (failure) => {
        setError(failure?.error?.description || 'Payment failed or was cancelled.');
        setProcessingId('');
      });
      rzp.open();
    } catch (err) {
      setError(err.message || 'Could not initiate checkout.');
      setProcessingId('');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm dark:bg-black/75">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl transition-colors duration-200 dark:border-slate-700/80 dark:bg-surface-900 dark:shadow-black/60">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <Coins className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Buy Interview Credits
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Instant automated UPI, Card & NetBanking via Razorpay — zero UTR waiting.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {config.testMode && !config.configured && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <strong>Local Test Mode active:</strong> Razorpay API keys are not set in{' '}
            <code className="font-mono">server/.env</code>. Purchases simulate verified test orders
            and add credits directly in PostgreSQL.
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{success}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-slate-600 dark:text-slate-400">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
            Loading packs...
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {packages.map((pkg) => {
              const isBusy = processingId === pkg.id;
              return (
                <div
                  key={pkg.id}
                  className={`relative flex flex-col rounded-2xl border p-4 transition ${
                    pkg.badge === 'Most Popular'
                      ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-500/60 dark:bg-indigo-500/[0.08]'
                      : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-surface-950/70'
                  }`}
                >
                  {pkg.badge && (
                    <span className="mb-2 inline-flex w-fit items-center gap-1 rounded-full border border-indigo-200 bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:border-indigo-400/40 dark:bg-indigo-500/15 dark:text-indigo-200">
                      <Sparkles className="h-2.5 w-2.5" />
                      {pkg.badge}
                    </span>
                  )}
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{pkg.name}</h3>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                    ₹{pkg.amountInr}
                  </p>
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-300">
                    {pkg.credits} Mock Credit{pkg.credits > 1 ? 's' : ''}
                  </p>
                  <p className="mt-2 flex-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                    {pkg.description}
                  </p>
                  <button
                    type="button"
                    disabled={Boolean(processingId)}
                    onClick={() => handleCheckout(pkg)}
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <CreditCard className="h-3.5 w-3.5" />
                        Pay ₹{pkg.amountInr}
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-[11px] text-slate-500 dark:border-slate-800">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            HMAC SHA256 signature & webhook verified
          </span>
          <span>Current balance: {user?.credits ?? 0} credits</span>
        </div>
      </div>
    </div>
  );
}
