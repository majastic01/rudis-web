import type { Metadata } from 'next';
import { WalkInExperience } from '@/components/WalkInExperience';

export const metadata: Metadata = {
  title: 'Walk-in RUDIS Perpustakaan',
  robots: { index: false, follow: false },
};

export default function WalkInPage() {
  return <WalkInExperience />;
}
