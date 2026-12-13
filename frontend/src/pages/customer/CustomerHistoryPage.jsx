import React, { useMemo } from "react";
import { Receipt } from "lucide-react";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, StateBox } from "../../components/ui/primitives";
import { fmtDateTime, fmtIDR } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function CustomerHistoryPage() {
  const { currentMember, transactions } = useLoyalty();

  const myTx = useMemo(
    () => transactions.filter((t) => t.memberId === currentMember?.id),
    [transactions, currentMember]
  );

  if (!currentMember) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-jakarta font-extrabold text-2xl text-espresso tracking-tight">
          Riwayat Transaksi &amp; Perolehan Poin
        </h1>
        <p className="text-xs sm:text-sm text-mutedslate mt-0.5">
          Catatan transaksi kasir untuk akun {currentMember.name} ({currentMember.id}).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="w-4 h-4 text-primary" aria-hidden="true" />
            Daftar Transaksi ({myTx.length})
          </CardTitle>
          <CardDescription>Setiap transaksi baru di kasir otomatis tercatat di halaman ini.</CardDescription>
        </CardHeader>
        <CardContent>
          {myTx.length === 0 ? (
            <StateBox
              state="empty"
              title="Belum ada riwayat transaksi"
              description="Tunjukkan QR Member Anda saat memesan di kasir Ilmora Cafe untuk mulai mengumpulkan Poin dan XP."
            />
          ) : (
            <div className="space-y-3">
              {myTx.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-2xl border border-primary/15 bg-canvas p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-jakarta font-bold text-xs text-primary-dark">{tx.receiptNo}</span>
                      <span className="text-xs text-mutedslate">{fmtDateTime(tx.createdAt)}</span>
                    </div>
                    <p className="font-jakarta font-bold text-sm text-espresso">{tx.itemsSummary}</p>
                    <p className="text-xs text-mutedslate">Dilayani oleh {tx.cashierName}</p>
                  </div>
                  <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between gap-2">
                    <span className="font-jakarta font-extrabold text-base text-espresso tabular-nums">
                      {fmtIDR(tx.amount)}
                    </span>
                    <Badge variant="primary" className="tabular-nums">
                      +{tx.pointsEarned} Poin · +{tx.xpEarned} XP
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
