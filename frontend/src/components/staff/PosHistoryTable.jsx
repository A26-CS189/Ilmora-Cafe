import React from "react";
import { Badge } from "../ui/primitives";
import { fmtDateTime, fmtIDR } from "../../lib/utils";

export function PosHistoryTable({ transactions }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs sm:text-sm">
        <thead>
          <tr className="border-b border-primary/15 text-[11px] font-jakarta font-bold uppercase text-mutedslate">
            <th className="py-2.5 pr-4">No. Struk</th>
            <th className="py-2.5 pr-4">Pelanggan</th>
            <th className="py-2.5 pr-4">Item</th>
            <th className="py-2.5 pr-4 text-right">Nominal</th>
            <th className="py-2.5 pr-4 text-right">Reward</th>
            <th className="py-2.5">Waktu &amp; Kasir</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-primary/10">
          {transactions.map((tx) => (
            <tr key={tx.id} className="hover:bg-canvas/70">
              <td className="py-3 pr-4 font-jakarta font-bold text-primary-dark whitespace-nowrap">
                {tx.receiptNo}
              </td>
              <td className="py-3 pr-4">
                <p className="font-semibold text-espresso">{tx.memberName}</p>
                {tx.memberId && <p className="text-[11px] text-mutedslate">{tx.memberId}</p>}
              </td>
              <td className="py-3 pr-4 text-mutedslate max-w-xs truncate">{tx.itemsSummary}</td>
              <td className="py-3 pr-4 text-right font-jakarta font-bold tabular-nums whitespace-nowrap">
                {fmtIDR(tx.amount)}
              </td>
              <td className="py-3 pr-4 text-right whitespace-nowrap tabular-nums">
                {tx.isGuest ? (
                  <Badge variant="outline">Guest</Badge>
                ) : (
                  <Badge variant="primary">+{tx.pointsEarned} Poin · +{tx.xpEarned} XP</Badge>
                )}
                {tx.promoCodes.length > 0 && (
                  <p className="text-[11px] text-mutedslate mt-1">{tx.promoCodes.join(", ")}</p>
                )}
              </td>
              <td className="py-3 text-xs text-mutedslate whitespace-nowrap">
                {fmtDateTime(tx.createdAt)} · {tx.cashierName}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
