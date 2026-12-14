import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Top10 from './pages/Top10.jsx';
import Song from './pages/Song.jsx';
import Artists from './pages/Artists.jsx';
import ArtistDetail from './pages/ArtistDetail.jsx';
import NewMusic from './pages/NewMusic.jsx';
import Charts from './pages/Charts.jsx';
import Search from './pages/Search.jsx';
import Admin from './pages/Admin.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="top-10" element={<Top10 />} />
        <Route path="songs/:id" element={<Song />} />
        <Route path="artists" element={<Artists />} />
        <Route path="artists/:id" element={<ArtistDetail />} />
        <Route path="new-music" element={<NewMusic />} />
        <Route path="charts" element={<Charts />} />
        <Route path="search" element={<Search />} />
        <Route path="admin" element={<Admin />} />
        <Route path="*" element={<div className="wrap"><h1>Page not found</h1></div>} />
      </Route>
    </Routes>
  );
}
