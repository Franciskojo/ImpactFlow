import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { TodoWorkspace } from '@/components/TodoWorkspace';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }
  return <TodoWorkspace initialUser={user} />;
}
