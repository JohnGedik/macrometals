const treasuryDebtUrl =
  "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page%5Bsize%5D=2";

type TreasuryDebtRecord = {
  record_date?: string;
  tot_pub_debt_out_amt?: string;
};

type TreasuryDebtResponse = {
  data?: TreasuryDebtRecord[];
};

export type UsDebtSnapshot = {
  amount: number;
  dailyChange: number;
  recordDate: string;
  capturedAt: string;
  sourceUrl: string;
};

export async function getUsDebtSnapshot(): Promise<UsDebtSnapshot | null> {
  try {
    const response = await fetch(treasuryDebtUrl, {
      next: { revalidate: 21_600 },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error("U.S. Treasury debt request failed", response.status);
      return null;
    }

    const payload = (await response.json()) as TreasuryDebtResponse;
    const records = (payload.data ?? []).flatMap((record) => {
      const amount = Number(record.tot_pub_debt_out_amt);
      return record.record_date && Number.isFinite(amount)
        ? [{ amount, recordDate: record.record_date }]
        : [];
    });
    const [latest, previous] = records;
    if (!latest || !previous) {
      console.error("U.S. Treasury debt response did not contain two usable records");
      return null;
    }

    const elapsedDays =
      (Date.parse(`${latest.recordDate}T00:00:00Z`) - Date.parse(`${previous.recordDate}T00:00:00Z`))
      / 86_400_000;
    if (!Number.isFinite(elapsedDays) || elapsedDays <= 0) {
      console.error("U.S. Treasury debt response contained invalid record dates");
      return null;
    }

    return {
      amount: latest.amount,
      dailyChange: (latest.amount - previous.amount) / elapsedDays,
      recordDate: latest.recordDate,
      capturedAt: new Date().toISOString(),
      sourceUrl: treasuryDebtUrl,
    };
  } catch (error) {
    console.error("Could not load U.S. Treasury debt data", error);
    return null;
  }
}
