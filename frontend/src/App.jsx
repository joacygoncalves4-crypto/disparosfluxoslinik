import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Instances from './pages/Instances';
import Campaigns from './pages/Campaigns';
import CampaignDetail from './pages/CampaignDetail';
import NewCampaign from './pages/NewCampaign';
import Settings from './pages/Settings';
import Bots from './pages/Bots';
import NewBot from './pages/NewBot';
import BotDetail from './pages/BotDetail';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Navigate to="/campaigns" replace />} />
        <Route path="instances" element={<Instances />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route path="campaigns/new" element={<NewCampaign />} />
        <Route path="campaigns/:id" element={<CampaignDetail />} />
        <Route path="settings" element={<Settings />} />
        <Route path="bots" element={<Bots />} />
        <Route path="bots/new" element={<NewBot />} />
        <Route path="bots/:id" element={<BotDetail />} />
      </Route>
    </Routes>
  );
}
