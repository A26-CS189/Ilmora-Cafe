import React, { useEffect, useState } from "react";
import { fmtDateTime, formatBaseQuantity, formatIngredientEquivalent } from "../../lib/utils";
import { getRestockHistory } from "../../services/loyaltyStore";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, StateBox } from "../ui/primitives";

export function RestockHistory() {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState(null);

  useEffect(() => {
    let active = true;
    getRestockHistory(page).then((data) => {
      if (active) setResponse({ page, attempt, ...data });
    }).catch((error) => {
      if (active) setResponse({ page, attempt, error: error.message });
    });
    return () => { active = false; };
  }, [page, attempt]);

  const current = response?.page === page && response.attempt === attempt ? response : null;
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Riwayat Restok Bahan Baku</CardTitle>
            <CardDescription>Pembelian dan penambahan stok yang dicatat kasir atau admin.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>
            Muat ulang restok
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {!current && <StateBox state="loading" title="Memuat riwayat restok" />}
        {current?.error && (
          <StateBox state="error" title="Riwayat restok gagal dimuat" description={current.error} />
        )}
        {current?.items?.length === 0 && <StateBox title="Belum ada restok di halaman ini" />}
        {current?.items?.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-primary/15 text-mutedslate">
                <tr>
                  <th scope="col" className="py-2 pr-4">Bahan</th>
                  <th scope="col" className="py-2 pr-4">Jumlah Masuk</th>
                  <th scope="col" className="py-2 pr-4">Catatan</th>
                  <th scope="col" className="py-2 pr-4">Dicatat Oleh</th>
                  <th scope="col" className="py-2">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-primary/10">
                {current.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 pr-4 font-semibold text-espresso">{item.name}</td>
                    <td className="py-3 pr-4 whitespace-nowrap tabular-nums text-emerald-800">
                      +{formatBaseQuantity(item.qty, item.baseUnit)}
                      {item.conversionFactor > 1 && (
                        <span className="block text-xs text-mutedslate">{formatIngredientEquivalent(item.qty, item)}</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-mutedslate">{item.note || item.reference || "—"}</td>
                    <td className="py-3 pr-4 text-espresso">{item.by_user || "Staf"}</td>
                    <td className="py-3 whitespace-nowrap text-mutedslate">{fmtDateTime(item.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(page > 1 || current?.hasMore) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-mutedslate">
            <span>Halaman {page}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                Sebelumnya
              </Button>
              <Button variant="outline" size="sm" disabled={!current?.hasMore} onClick={() => setPage((value) => value + 1)}>
                Berikutnya
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
