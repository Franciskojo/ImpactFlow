import { getCurrentUser } from '@/lib/auth';
import { LandingPage } from '@/components/LandingPage';
import { TodoWorkspace } from '@/components/TodoWorkspace';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    return <LandingPage />;
  }
  return <TodoWorkspace initialUser={user} />;
}
