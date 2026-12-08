import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import MosquesPage from '@/pages/mosques';
import MosqueDetailPage from '@/pages/mosque-detail';
import ProgramsPage from '@/pages/programs';
import SessionDetailPage from '@/pages/session-detail';
import SurplusPage from '@/pages/surplus';
import ImpactPage from '@/pages/impact';
import TakmirPage from '@/pages/takmir';
import { Layout } from '@/components/layout';
import { I18nProvider } from '@/lib/i18n';
import { AppStateProvider } from '@/lib/app-state';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

function Router() {
  return (
    <Layout>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={MosquesPage} />
          <Route path="/mosques/:id" component={MosqueDetailPage} />
          <Route path="/programs" component={ProgramsPage} />
          <Route path="/sessions/:id" component={SessionDetailPage} />
          <Route path="/surplus" component={SurplusPage} />
          <Route path="/impact" component={ImpactPage} />
          <Route path="/takmir" component={TakmirPage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </Layout>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AppStateProvider>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
              <Router />
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </AppStateProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}

export default App;
