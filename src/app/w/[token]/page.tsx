import type { Metadata } from 'next';
import { WalkInExperience } from '@/components/WalkInExperience';

export const metadata: Metadata = {
  title: 'Walk-in RUDIS Perpustakaan',
  robots: { index: false, follow: false },
};

export default async function ObfuscatedWalkInPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <WalkInExperience initialToken={token} />;
}
