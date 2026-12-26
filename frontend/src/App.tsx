import { Navigate, Route, Routes } from 'react-router-dom'
import AdminRoute from './components/AdminRoute'
import GuestRoute from './components/GuestRoute'
import ProtectedRoute from './components/ProtectedRoute'
import { Leaderboard } from './components/predictions/Leaderboard'
import MyPredictions from './pages/MyPredictions'
import MainLayout from './layouts/MainLayout'
import HomePage from './pages/HomePage'
import MatchDetailsPage from './pages/MatchDetailsPage'
import LiveMatchTestPage from './pages/LiveMatchTestPage'
import AdminPage from './pages/AdminPage'
import Login from './pages/Login'
import NotFoundPage from './pages/NotFoundPage'
import Register from './pages/Register'

function App() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<HomePage />} />
        <Route path="profile" element={<Navigate to="/" replace />} />
        <Route path="leaderboard" element={<main className="match-shell"><Leaderboard /></main>} />
        <Route path="matches" element={<HomePage />} />
        <Route path="matches/:matchId" element={<MatchDetailsPage />} />
        {import.meta.env.DEV && <Route path="dev/live-match" element={<LiveMatchTestPage />} />}
        <Route element={<GuestRoute />}>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route path="my-predictions" element={<MyPredictions />} />
          <Route element={<AdminRoute />}>
            <Route path="admin" element={<AdminPage />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default App
