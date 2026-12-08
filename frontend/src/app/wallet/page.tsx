"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CreditCard, ShieldAlert, Wallet } from "lucide-react";
import { Btn, Card, Notice, PageHead, Pill } from "@/components/ui";
import { inr, send } from "@/lib/api";
import { usePoll } from "@/lib/live";

type WalletRes = {
  card_id: string;
  holder: string;
  balance: number;
  status: string;
  active_pass: { id: string; name: string; valid_till: string } | null;
  txns: { ts: string; kind: string; amount: number }[];
  catalog: { id: string; name: string; price: number; days: number }[];
};

export default function WalletPage() {
  const cardId = "NCMC-4401";
  const [wallet, reloadWallet, loadError] = usePoll<WalletRes>(`/api/wallet/${cardId}`, 5000);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [err, setErr] = useState("");

  async function act(payload: Record<string, unknown>, okMessage: string) {
    setBusy(true);
    setErr("");
    setNotice("");
    try {
      await send(`/api/wallet/${cardId}/action`, payload);
      setNotice(okMessage);
      reloadWallet();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Action failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="MY TRAVEL"
        title="Travel card & passes."
        sub="Manage your NCMC smart card balance, instant UPI top-ups, and active travel passes."
        right={
          <Link href="/passenger" className="workspace-action secondary">
            Find a bus <ArrowRight size={16} />
          </Link>
        }
      />

      {(err || loadError) && (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 ring-1 ring-rose-200">
          {err || loadError}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 ring-1 ring-emerald-200">
          {notice}
        </p>
      )}

      {!wallet && !loadError && (
        <Card>
          <p role="status" className="py-6 text-sm text-slate-500">
            Loading NCMC card details…
          </p>
        </Card>
      )}

      {wallet && (
        <div className="personal-grid">
          <Card
            title={`NCMC Card & Passes (#20) · ${wallet.card_id}`}
            subtitle={`${wallet.holder} · Status: ${wallet.status}`}
            action={<Pill tone={wallet.status === "Active" ? "ok" : "bad"}>{wallet.status}</Pill>}
          >
            <div className="space-y-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Available balance</div>
                <div className="mt-1 text-[32px] font-bold tabular text-slate-900">{inr(wallet.balance, false)}</div>
              </div>

              {wallet.active_pass && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[12.5px] font-medium text-emerald-700 ring-1 ring-emerald-200/70">
                  <CreditCard size={15} className="shrink-0" />
                  <span>
                    Active pass: {wallet.active_pass.name} (valid till {wallet.active_pass.valid_till})
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Btn
                  tone="primary"
                  disabled={busy || wallet.status !== "Active"}
                  onClick={() => act({ action: "topup", amount: 250 }, "₹250 UPI top-up added to card.")}
                >
                  <Wallet size={14} /> + ₹250 UPI Top-up
                </Btn>
                {wallet.catalog?.length ? (
                  wallet.catalog.map((pass) => (
                    <Btn
                      key={pass.id}
                      disabled={busy || wallet.status !== "Active"}
                      onClick={() => act({ action: "buy_pass", pass_id: pass.id }, `${pass.name} activated on card.`)}
                    >
                      Buy {pass.name} ({inr(pass.price, false)})
                    </Btn>
                  ))
                ) : (
                  <Btn
                    disabled={busy || wallet.status !== "Active"}
                    onClick={() => act({ action: "buy_pass", pass_id: "PASS-DAY" }, "Day Pass activated on card.")}
                  >
                    Buy Day Pass (₹70)
                  </Btn>
                )}
                <Btn
                  tone="danger"
                  disabled={busy || wallet.status === "Hotlisted"}
                  onClick={() => act({ action: "hotlist" }, "Card hot-listed immediately.")}
                >
                  <ShieldAlert size={14} /> Hot-list card
                </Btn>
              </div>
            </div>
          </Card>

          <Card title="Recent card activity" subtitle="Latest top-ups, pass purchases, and ticket debits">
            {wallet.txns.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">No card transactions recorded yet.</p>
            ) : (
              <ul className="divide-y divide-slate-900/[0.06] text-[13px]">
                {wallet.txns.slice(0, 8).map((t, i) => (
                  <li key={`${t.ts}-${i}`} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0 text-slate-700">{t.kind}</span>
                    <strong className={t.amount >= 0 ? "shrink-0 text-emerald-600 tabular" : "shrink-0 text-slate-900 tabular"}>
                      {t.amount >= 0 ? `+₹${t.amount}` : `-₹${Math.abs(t.amount)}`}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <Notice icon={<Wallet size={15} className="shrink-0 text-blue-600" />}>
        Demo NCMC wallet simulator. Balances, passes, and hot-listing sync with conductor QR/NCMC validation without real banking transactions.
      </Notice>
    </div>
  );
}
