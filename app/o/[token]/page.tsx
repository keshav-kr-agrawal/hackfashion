import type { Metadata } from "next";
import { OrderSheet } from "@/components/order-sheet";
import { PrintButton } from "@/components/ui";
import { findSheet } from "@/lib/orders";

export const metadata: Metadata = { title: "Group order" };
export const dynamic = "force-dynamic";

export default async function ShopSheet({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const sheet = await findSheet(token);
  return (
    <main className="page py-6">
      {sheet ? (
        <>
          <div className="no-print mx-auto mb-4 flex max-w-3xl justify-end"><PrintButton /></div>
          <OrderSheet sheet={sheet} token={token} />
        </>
      ) : (
        <>
          <h1>This order link no longer works</h1>
          <p className="mt-3">There may be a newer version. Ask the customer to send it again.</p>
        </>
      )}
    </main>
  );
}
