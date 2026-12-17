import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { verifyTvDisplayKey } from '@/lib/authSession';
import { TvMonitorBoard } from '@/components/TvMonitorBoard';

export const metadata: Metadata = {
  title: 'Monitor TV RUDIS Perpustakaan',
  robots: { index: false, follow: false },
};

export default async function TvMonitorPage({
  params,
}: {
  params: Promise<{ secret: string }>;
}) {
  const { secret } = await params;
  if (!verifyTvDisplayKey(secret)) {
    notFound();
  }
  return <TvMonitorBoard tvKey={secret} />;
}
