import { createRoot } from 'react-dom/client';
import './theme';
import App from './App';
import './styles.css';
import './night.css';
import { installSheets } from './swipe';

installSheets();
// 아이폰은 이 줄이 있어야 누르는 순간 :active 반응(눌림)이 바로 시작된다
document.addEventListener('touchstart', () => {}, { passive: true });

createRoot(document.getElementById('root')!).render(<App />);
