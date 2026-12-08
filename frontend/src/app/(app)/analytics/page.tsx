'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';

export default function AnalyticsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/dashboard#progress-analytics');
  }, [router]);

  return (
    <div className="flex h-64 items-center justify-center gap-2 text-sm text-[#907B67]">
      <Loader2 className="h-5 w-5 animate-spin text-[#244B3C]" />
      <span>Opening Overview &amp; Progress Analytics...</span>
    </div>
  );
}
