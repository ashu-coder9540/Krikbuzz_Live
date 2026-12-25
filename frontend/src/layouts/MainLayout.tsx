import { Outlet } from 'react-router-dom'
import { FanProvider } from '../context/FanProvider'
import Footer from '../components/Footer'
import Navbar from '../components/Navbar'

function MainLayout() {
  return (
    <FanProvider>
      <div className="flex min-h-screen flex-col">
        <Navbar />
        <Outlet />
        <Footer />
      </div>
    </FanProvider>
  )
}

export default MainLayout
