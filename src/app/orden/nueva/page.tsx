'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { Gate } from '@/components/vrote/kit';
import { OrderScreen } from '@/components/vrote/order-screen';

function NewOrder() {
  const q = useSearchParams();
  const mesa = q.get('mesa') ?? undefined;
  return (
    <Gate roles={['salon', 'encargado']} title="Nueva orden">
      {(s) => (
        <main className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
          <OrderScreen s={s} tableId={mesa} takeaway={!mesa} />
        </main>
      )}
    </Gate>
  );
}

export default function Page() {
  return (
    <Suspense>
      <NewOrder />
    </Suspense>
  );
}
