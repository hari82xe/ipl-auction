import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AdminPage } from './pages/AdminPage';
import { AuctionPage } from './pages/AuctionPage';
import { DashboardPage } from './pages/DashboardPage';
import { MatchCenterPage } from './pages/MatchCenterPage';
import { MatchLivePage } from './pages/MatchLivePage';
import { OrangeCapPage } from './pages/OrangeCapPage';
import { PurpleCapPage } from './pages/PurpleCapPage';
import { StatsPage } from './pages/StatsPage';
import { TeamDetailPage } from './pages/TeamDetailPage';
import { TeamsPage } from './pages/TeamsPage';
import { TournamentPage } from './pages/TournamentPage';

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/auction" element={<AuctionPage />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/teams/:teamId" element={<TeamDetailPage />} />
          <Route path="/match" element={<MatchCenterPage />} />
          <Route path="/match/:matchId" element={<MatchLivePage />} />
          <Route path="/tournament" element={<TournamentPage />} />
          <Route path="/orange-cap" element={<OrangeCapPage />} />
          <Route path="/purple-cap" element={<PurpleCapPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
