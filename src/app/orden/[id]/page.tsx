'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';

import { button, EmptyState } from '@/components/ui';
import { Gate } from '@/components/vrote/kit';
import { OrderScreen } from '@/components/vrote/order-screen';

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Gate roles={['salon', 'encargado']} title="Orden">
      {(s) => {
        const order = s.orders.find((o) => o.id === id);
        return (
          <main className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
            {order ? (
              <OrderScreen key={order.id} order={order} s={s} />
            ) : (
              <EmptyState action={<Link className={button.primary} href="/salon">Volver al salón</Link>} title="Esta orden no existe" />
            )}
          </main>
        );
      }}
    </Gate>
  );
}
