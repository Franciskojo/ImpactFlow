import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { AuthForm } from '@/components/AuthForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    redirect('/');
  }
  const params = await searchParams;
  const initialMode = params.mode === 'signup' ? 'signup' : 'login';
  return <AuthForm initialMode={initialMode} />;
}
